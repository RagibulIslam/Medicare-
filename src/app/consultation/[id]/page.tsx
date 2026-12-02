'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { api, fmt, useApi } from '../../../lib/client';
import { Badge, ErrorBox, Loading } from '../../../components/ui';
import WaitingRoom from '../../../components/WaitingRoom';

// LiveKit only runs in the browser
const VideoRoom = dynamic(() => import('../../../components/VideoRoom'), { ssr: false, loading: () => <Loading label="Loading video…" /> });

export default function ConsultationPage({ params }: { params: { id: string } }) {
  const id = params.id;
  const router = useRouter();
  const { data, error, loading, reload } = useApi<any>(`/api/consultations/${id}`, { interval: 3000 });
  const [creds, setCreds] = useState<{ token: string; url: string } | null>(null);
  const [left, setLeft] = useState(false);
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState<unknown>();

  const state: string | undefined = data?.state;
  const role: 'doctor' | 'patient' | undefined = data?.role;
  const appt = data?.appointment;

  const join = useCallback(async () => {
    setJoining(true); setActionError(undefined);
    try {
      const r = await api(`/api/consultations/${id}/token`, { method: 'POST', body: {} });
      setCreds({ token: r.token, url: r.url }); setLeft(false);
    } catch (e) { setActionError(e); } finally { setJoining(false); }
  }, [id]);

  // Auto-join once the doctor has admitted the patient (and again if the page reloads mid-call)
  useEffect(() => {
    if (!creds && !left && !joining && (state === 'admitted' || state === 'in_progress')) join();
  }, [state, creds, left, joining, join]);

  // Patient is taken to the summary when the doctor ends the call
  useEffect(() => {
    if (state === 'ended' && role === 'patient') router.replace(`/consultation/${id}/summary`);
  }, [state, role, id, router]);

  async function admit() {
    setActionError(undefined);
    try { await api(`/api/consultations/${id}/admit`, { method: 'POST', body: {} }); await reload(); }
    catch (e) { setActionError(e); }
  }
  async function pay() {
    setActionError(undefined);
    try { await api(`/api/appointments/${appt.id}/pay`, { method: 'POST', body: {} }); await reload(); }
    catch (e) { setActionError(e); }
  }
  async function endMissed() {
    if (!window.confirm('Mark this patient as not attended?')) return;
    try { await api(`/api/consultations/${id}/end`, { body: {} }); await reload(); } catch (e) { setActionError(e); }
  }

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error ?? new Error('Not found')} />;

  const unpaid = appt.fee > 0 && appt.paymentStatus !== 'paid';

  // ---- In the video room ----
  if (creds && (state === 'admitted' || state === 'in_progress' || role === 'doctor')) {
    return (
      <>
        <ErrorBox error={actionError} />
        <VideoRoom
          token={creds.token} url={creds.url} role={role!} consultationId={id} intake={data.intake}
          onDisconnected={() => { setCreds(null); setLeft(true); }}
          onEnded={() => router.push(`/consultation/${id}/summary`)}
        />
      </>
    );
  }

  // ---- Finished / missed ----
  if (state === 'ended') return (<div className="stack"><h1>Consultation finished</h1><Link className="btn" href={`/consultation/${id}/summary`}>View summary</Link></div>);
  if (state === 'missed') return (<div className="stack"><h1>This consultation did not take place</h1><p className="muted">It was cancelled or missed. You can book another time.</p><Link className="btn" href={role === 'doctor' ? '/doctor' : '/patient/appointments'}>Back</Link></div>);

  // ---- Patient ----
  if (role === 'patient') {
    if (state === 'scheduled') return (
      <div className="stack">
        {unpaid && <div className="alert row between"><span>Payment is required before the doctor can admit you.</span><button onClick={pay}>Pay now (test mode)</button></div>}
        <ErrorBox error={actionError} />
        <WaitingRoom consultationId={id} startAt={appt.startAt} onSubmitted={reload} />
      </div>
    );
    return (
      <div className="stack">
        <h1>You are in the waiting room</h1>
        <p>Dr. {data.counterpartName} will admit you shortly. Please keep this page open. Your video will start automatically.</p>
        <p><Badge solid>Waiting</Badge> Appointment: {fmt(appt.startAt)}</p>
        {unpaid && <div className="alert row between"><span>Payment is still pending. The doctor cannot admit you until it is paid.</span><button onClick={pay}>Pay now (test mode)</button></div>}
        <ErrorBox error={actionError} />
        {left && <button onClick={join} disabled={joining}>Rejoin the call</button>}
        <p className="small muted">If you feel worse or this becomes an emergency, call <a href="tel:999">999</a>.</p>
      </div>
    );
  }

  // ---- Doctor ----
  const i = data.intake;
  return (
    <div className="stack">
      <h1>Consultation with {data.counterpartName}</h1>
      <p>{fmt(appt.startAt)} · {appt.reason}</p>
      <p><Badge solid={state === 'waiting'}>{state}</Badge>{unpaid && <Badge>Payment pending</Badge>}</p>
      <ErrorBox error={actionError} />
      {state === 'scheduled' && <p className="muted">The patient has not entered the waiting room yet.</p>}
      {state === 'waiting' && (
        <div className="card stack">
          <h2 style={{ marginTop: 0 }}>Patient is waiting</h2>
          <p><strong>Symptoms:</strong> {i?.symptoms?.join(', ') || '—'}{i?.severity ? ` · severity ${i.severity}/10` : ''}{i?.durationText ? ` · ${i.durationText}` : ''}</p>
          {i?.vitals && Object.keys(i.vitals).length > 0 && <p><strong>Vitals:</strong> {JSON.stringify(i.vitals).replace(/[{}"]/g, '').replace(/,/g, ', ')}</p>}
          {i?.notes && <p><strong>Note:</strong> {i.notes}</p>}
          <div className="row"><button onClick={admit} disabled={unpaid}>Admit patient and start video</button><button className="danger" onClick={endMissed}>Mark as not attended</button></div>
          {unpaid && <p className="small muted">You can admit the patient once the payment is complete.</p>}
        </div>
      )}
      {(state === 'admitted' || state === 'in_progress') && left && <button onClick={join} disabled={joining}>Rejoin the call</button>}
    </div>
  );
}
