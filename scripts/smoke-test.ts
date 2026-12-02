/**
 * End-to-end check of the Phase 2 backend (no UI needed).
 *   1) npm run seed:reset      2) npm run dev (keep running)      3) npm run smoke   (in a second terminal)
 * Needs in .env: PAYMENT_MODE=mock, NEXTAUTH_SECRET, LIVEKIT_API_KEY/SECRET (any dummy values work for this test).
 */
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const PASSWORD = process.env.SEED_PASSWORD || 'ChangeMe!123';

class Client {
  cookies = new Map<string, string>();
  constructor(public label: string) {}

  async raw(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(BASE + path, { ...init, headers, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0];
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  }
  async call(method: string, path: string, data?: unknown) {
    const res = await this.raw(path, {
      method, headers: data ? { 'content-type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined,
    });
    let json: any = null;
    try { json = await res.json(); } catch { /* no body */ }
    return { status: res.status, json };
  }
  async login(email: string) {
    const csrf = await (await this.raw('/api/auth/csrf')).json();
    await this.raw('/api/auth/callback/credentials', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password: PASSWORD, json: 'true' }),
    });
    const session = await (await this.raw('/api/auth/session')).json();
    if (!session?.user) throw new Error(`Login failed for ${email}. Did you run "npm run seed:reset"?`);
    return session.user as { id: string; role: string };
  }
}

let failed = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + JSON.stringify(extra)}`);
  if (!ok) failed++;
}

async function main() {
  const patient = new Client('patient'), doctor = new Client('doctor'), stranger = new Client('stranger');
  await patient.login('patient.b@medicare.test');
  const doc = await doctor.login('dr.rahman@medicare.test');
  await stranger.login('patient.a@medicare.test');
  check('logins work', true);

  // access control
  let r = await new Client('anon').call('GET', '/api/appointments');
  check('anonymous is rejected (401)', r.status === 401, r);
  r = await patient.call('POST', '/api/admin/doctors/' + doc.id + '/verify', { status: 'verified' });
  check('patient cannot use admin route (403)', r.status === 403, r);

  // triage gate
  r = await patient.call('POST', '/api/triage/check', { acknowledged: true, redFlags: ['chest_pain'] });
  check('red flag -> emergency redirect, no token', r.json?.emergency === true && !r.json?.triageToken, r);
  r = await patient.call('POST', '/api/consultations/on-demand', { doctorId: doc.id, reason: 'Cough', triageToken: 'fake.token' });
  check('on-demand without a valid triage token is blocked (403)', r.status === 403, r);
  r = await patient.call('POST', '/api/triage/check', { acknowledged: true, redFlags: [] });
  const triageToken = r.json?.triageToken;
  check('no red flags + acknowledged -> triage token', !!triageToken, r);

  // search + scheduled booking
  r = await patient.call('GET', '/api/doctors?telemedicine=true');
  check('doctor search returns verified doctors', (r.json?.doctors?.length ?? 0) >= 2, r);
  let booked: any = null;
  for (let i = 1; i <= 10 && !booked; i++) {
    const d = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
    const s = await patient.call('GET', `/api/doctors/${doc.id}/slots?date=${d}&mode=video`);
    const slot = s.json?.slots?.[0];
    if (slot) booked = await patient.call('POST', '/api/appointments', { doctorId: doc.id, type: 'video_scheduled', startAt: slot.startAt, reason: 'Smoke test visit', triageToken });
  }
  check('book a scheduled video slot', booked?.status === 201, booked);
  const dup = booked && await stranger.call('POST', '/api/appointments', { doctorId: doc.id, type: 'video_scheduled', startAt: booked.json.appointment.startAt, reason: 'Same slot', triageToken: 'x' });
  check('second patient cannot take the same slot', dup && [403, 409].includes(dup.status), dup);
  if (booked?.status === 201) await doctor.call('PATCH', `/api/appointments/${booked.json.appointment._id}`, { action: 'cancel', reason: 'smoke test cleanup' });

  // on-demand consultation lifecycle
  r = await patient.call('POST', '/api/consultations/on-demand', { doctorId: doc.id, reason: 'Mild sore throat for 2 days', triageToken });
  check('request on-demand consult', r.status === 201, r);
  const cid = r.json?.consultationId, apptId = r.json?.appointmentId;
  if (!cid) throw new Error('Cannot continue without a consultation');

  r = await patient.call('PUT', `/api/consultations/${cid}/intake`, {
    symptoms: ['Sore throat'], severity: 3, durationText: '2 days', vitals: { temperatureC: 37.4, pulse: 80 }, deviceCheck: { camera: true, mic: true },
  });
  check('patient submits intake -> waiting', r.json?.state === 'waiting', r);

  r = await doctor.call('POST', `/api/consultations/${cid}/admit`);
  check('doctor cannot admit before payment (409)', r.status === 409 && r.json?.details?.code === 'PAYMENT_REQUIRED', r);
  r = await patient.call('POST', `/api/appointments/${apptId}/pay`);
  check('mock payment succeeds', r.json?.paymentStatus === 'paid', r);

  r = await patient.call('POST', `/api/consultations/${cid}/token`);
  check('patient cannot get a video token before admission (403)', r.status === 403, r);
  r = await stranger.call('GET', `/api/consultations/${cid}`);
  check('unrelated user cannot see the consultation (404)', r.status === 404, r);

  r = await doctor.call('POST', `/api/consultations/${cid}/admit`);
  check('doctor admits patient', r.json?.state === 'admitted', r);
  r = await doctor.call('POST', `/api/consultations/${cid}/token`);
  check('doctor gets a video token', typeof r.json?.token === 'string' && r.json.token.split('.').length === 3, r);
  r = await patient.call('POST', `/api/consultations/${cid}/token`);
  check('patient gets a video token after admission', typeof r.json?.token === 'string', r);
  r = await patient.call('GET', `/api/consultations/${cid}`);
  check('state is in_progress once patient joins', r.json?.state === 'in_progress', r);

  r = await patient.call('PUT', `/api/consultations/${cid}/notes`, { plan: 'hack' });
  check('patient cannot write clinical notes (403)', r.status === 403, r);
  r = await doctor.call('PUT', `/api/consultations/${cid}/notes`, { subjective: 'Sore throat 2 days', assessment: 'Viral pharyngitis', plan: 'Fluids, rest, paracetamol' });
  check('doctor saves clinical notes', r.status === 200, r);
  r = await doctor.call('POST', `/api/consultations/${cid}/prescription`, { items: [{ drug: 'Paracetamol 500mg', dose: '1 tablet', frequency: 'Every 8 hours', duration: '3 days' }] });
  check('doctor issues prescription', r.json?.itemCount === 1, r);
  r = await doctor.call('POST', `/api/consultations/${cid}/end`, { summary: 'Likely viral sore throat. Rest, fluids, paracetamol. Review if not better in 3 days.' });
  check('doctor ends call', r.json?.state === 'ended', r);

  r = await patient.call('GET', `/api/consultations/${cid}/summary`);
  check('patient sees summary + prescription, but NOT private notes', !!r.json?.summary?.text && r.json?.prescription?.items?.length === 1 && r.json?.clinicalNotes === undefined, r);
  r = await doctor.call('GET', `/api/consultations/${cid}/summary`);
  check('doctor sees private notes (decrypted)', r.json?.clinicalNotes?.assessment === 'Viral pharyngitis', r);
  r = await patient.call('GET', '/api/records');
  check('medical record was filed for the patient', (r.json?.records ?? []).some((x: any) => x.title === 'Video consultation' && x.diagnosis === 'Viral pharyngitis'), r);

  console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed.');
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
