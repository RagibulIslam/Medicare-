'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { api, fmt, useApi } from '../../../lib/client';
import { Badge, ErrorBox, Loading } from '../../../components/ui';
import TriageGate from '../../../components/TriageGate';

type Slot = { startAt: string; endAt: string; mode: string };
type Done = { appointmentId: string; consultationId?: string; startAt: string; type: string; fee: number; paid: boolean };

const todayLocal = () => new Date().toLocaleDateString('en-CA');

export default function DoctorProfile({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { data: session } = useSession();
  const isPatient = session?.user?.role === 'patient';
  const doc = useApi<{ doctor: any }>(`/api/doctors/${params.id}`);
  const d = doc.data?.doctor;

  const [type, setType] = useState<'video_scheduled' | 'in_person'>('in_person');
  const [date, setDate] = useState(todayLocal());
  const [slot, setSlot] = useState<Slot | null>(null);
  const [reason, setReason] = useState('');
  const [instant, setInstant] = useState(false);
  const [triageToken, setTriageToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => { if (d?.telemedicineEnabled) setType('video_scheduled'); }, [d?.telemedicineEnabled]);
  useEffect(() => { setSlot(null); }, [date, type]);

  const slots = useApi<{ slots: Slot[] }>(`/api/doctors/${params.id}/slots?date=${date}&mode=${type === 'video_scheduled' ? 'video' : 'in_person'}`);
  const needsTriage = (type === 'video_scheduled' && !!slot) || instant;
  const reasonOk = reason.trim().length >= 3;

  async function book() {
    if (!slot) return;
    setBusy(true); setError(undefined);
    try {
      const r = await api('/api/appointments', { body: { doctorId: params.id, type, startAt: slot.startAt, reason, triageToken: triageToken || undefined } });
      setDone({ appointmentId: r.appointment._id, consultationId: r.consultationId, startAt: r.appointment.startAt, type, fee: r.appointment.fee, paid: false });
    } catch (e) { setError(e); slots.reload(); } finally { setBusy(false); }
  }

  async function requestInstant() {
    setBusy(true); setError(undefined);
    try {
      const r = await api('/api/consultations/on-demand', { body: { doctorId: params.id, reason, triageToken } });
      router.push(`/consultation/${r.consultationId}`);
    } catch (e) { setError(e); setBusy(false); }
  }

  async function pay() {
    if (!done) return;
    try { await api(`/api/appointments/${done.appointmentId}/pay`, { method: 'POST', body: {} }); setDone({ ...done, paid: true }); }
    catch (e) { setError(e); }
  }

  if (doc.loading) return <Loading />;
  if (doc.error || !d) return <ErrorBox error={doc.error ?? new Error('Doctor not found')} />;

  if (done) {
    return (
      <div className="stack">
        <h1>Booking confirmed</h1>
        <div className="card stack">
          <p><strong>{d.name}</strong> · {d.specialization}</p>
          <p>{fmt(done.startAt)} · {done.type === 'video_scheduled' ? 'Video consultation' : 'In-person visit'}</p>
          <p>Fee: BDT {done.fee} · {done.paid ? <Badge solid>Paid</Badge> : <Badge>Payment pending</Badge>}</p>
          <ErrorBox error={error} />
          <div className="row">
            {!done.paid && <button onClick={pay}>Pay now (test mode)</button>}
            {done.consultationId && <Link className="btn secondary" href={`/consultation/${done.consultationId}`}>Open waiting room</Link>}
            <Link className="btn secondary" href="/patient/appointments">My appointments</Link>
          </div>
          {done.type === 'video_scheduled' && <p className="small muted">The waiting room opens 15 minutes before your time. Payment must be completed before the doctor can admit you.</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <h1>{d.name}</h1>
      <p>{d.specialization}{d.experienceYears ? ` · ${d.experienceYears} years of experience` : ''}</p>
      <div>{d.telemedicineEnabled && <Badge>Video</Badge>}{d.isOnline && <Badge solid>Online now</Badge>}</div>
      {d.qualifications?.length > 0 && <p className="muted">{d.qualifications.join(', ')}</p>}
      {d.bio && <p>{d.bio}</p>}
      <p>Consultation fee: <strong>BDT {d.consultationFee}</strong></p>

      {!isPatient && (
        <div className="alert">To book, please <Link href="/login">log in</Link> or <Link href="/register">create a patient account</Link>.</div>
      )}

      <section className="card stack" aria-labelledby="book-h">
        <h2 id="book-h" style={{ marginTop: 0 }}>Book an appointment</h2>
        <div className="row" role="group" aria-label="Visit type">
          <button className="slot" aria-pressed={type === 'in_person'} onClick={() => { setType('in_person'); setInstant(false); }}>In-person</button>
          {d.telemedicineEnabled && <button className="slot" aria-pressed={type === 'video_scheduled'} onClick={() => setType('video_scheduled')}>Video consultation</button>}
        </div>
        <div className="field"><label htmlFor="date">Date</label><input id="date" type="date" min={todayLocal()} value={date} onChange={(e) => { setDate(e.target.value); setInstant(false); }} style={{ maxWidth: 220 }} /></div>
        <div>
          <p style={{ margin: '0 0 6px' }}><strong>Available times</strong> <span className="small muted">(Bangladesh time)</span></p>
          {slots.loading ? <Loading /> : slots.data?.slots.length ? (
            <div className="row">
              {slots.data.slots.map((s) => (
                <button key={s.startAt} className="slot" aria-pressed={slot?.startAt === s.startAt} onClick={() => { setSlot(s); setInstant(false); }}>
                  {new Date(s.startAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' })}
                </button>
              ))}
            </div>
          ) : <p className="muted">No slots available on this date. Try another day.</p>}
          <ErrorBox error={slots.error} />
        </div>
        <div className="field"><label htmlFor="reason">Reason for the visit</label>
          <textarea id="reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></div>

        {needsTriage && !triageToken && isPatient && <TriageGate onPassed={setTriageToken} />}
        {triageToken && needsTriage && <p><Badge solid>Safety check complete</Badge></p>}

        <ErrorBox error={error} />
        {isPatient && !instant && (
          <button onClick={book} disabled={busy || !slot || !reasonOk || (type === 'video_scheduled' && !triageToken)}>
            {busy ? 'Booking…' : 'Confirm booking'}
          </button>
        )}
      </section>

      {d.telemedicineEnabled && d.isOnline && isPatient && (
        <section className="card stack" aria-labelledby="od-h">
          <h2 id="od-h" style={{ marginTop: 0 }}>Need to talk now?</h2>
          <p className="muted">This doctor is online for non-emergency video consultations. Write the reason above, then request a consult.</p>
          {!instant ? (
            <button className="secondary" disabled={!reasonOk} onClick={() => { setInstant(true); setSlot(null); }}>Request instant video consult</button>
          ) : !triageToken ? (
            <TriageGate onPassed={setTriageToken} />
          ) : (
            <button onClick={requestInstant} disabled={busy || !reasonOk}>{busy ? 'Requesting…' : 'Start waiting room'}</button>
          )}
        </section>
      )}
    </div>
  );
}
