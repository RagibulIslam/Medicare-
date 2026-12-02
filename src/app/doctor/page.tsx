'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, fmt, useApi } from '../../lib/client';
import { Badge, ErrorBox, Loading } from '../../components/ui';

export default function DoctorDashboard() {
  const queue = useApi<{ consultations: any[] }>('/api/consultations?state=waiting,admitted,in_progress', { interval: 5000 });
  const appts = useApi<{ appointments: any[] }>('/api/appointments', { interval: 15000 });
  const me = useApi<{ isOnline: boolean; telemedicineEnabled: boolean }>('/api/doctors/me/availability');
  const [err, setErr] = useState<unknown>();

  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const upcoming = (appts.data?.appointments ?? [])
    .filter((a) => ['pending', 'confirmed'].includes(a.status) && new Date(a.endAt) >= startOfToday)
    .sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt));

  async function toggleOnline() {
    setErr(undefined);
    try { await api('/api/doctors/me/availability', { method: 'PATCH', body: { isOnline: !me.data?.isOnline } }); me.reload(); } catch (e) { setErr(e); }
  }
  async function decide(id: string, action: 'accept' | 'reject') {
    setErr(undefined);
    try { await api(`/api/appointments/${id}`, { method: 'PATCH', body: { action } }); appts.reload(); } catch (e) { setErr(e); }
  }

  return (
    <div className="stack">
      <div className="row between">
        <h1>Doctor dashboard</h1>
        <div className="row">
          {me.data?.telemedicineEnabled && (
            <button className={me.data.isOnline ? '' : 'secondary'} aria-pressed={!!me.data.isOnline} onClick={toggleOnline}>
              {me.data.isOnline ? 'Online for instant consults' : 'Offline (tap to go online)'}
            </button>
          )}
          <Link href="/doctor/availability" className="btn secondary">Set availability</Link>
        </div>
      </div>
      <ErrorBox error={err} />

      <h2>Video consultations in progress or waiting</h2>
      {queue.loading && <Loading />}
      <ErrorBox error={queue.error} />
      {queue.data && queue.data.consultations.length === 0 && <p className="muted">Nobody is waiting right now. This list refreshes automatically.</p>}
      {queue.data?.consultations.map((c) => (
        <div key={c._id} className="card row between">
          <div><strong>{c.patientId?.name}</strong> · {fmt(c.appointmentId?.startAt)}
            <div className="small muted">{c.appointmentId?.reason}</div></div>
          <div className="row"><Badge solid={c.state === 'waiting'}>{c.state}</Badge>
            {c.appointmentId?.paymentStatus !== 'paid' && <Badge>unpaid</Badge>}
            <Link className="btn" href={`/consultation/${c._id}`}>{c.state === 'waiting' ? 'Open and admit' : 'Open'}</Link></div>
        </div>
      ))}

      <h2>Upcoming appointments</h2>
      {appts.loading && <Loading />}
      <ErrorBox error={appts.error} />
      {appts.data && upcoming.length === 0 && <p className="muted">No upcoming appointments.</p>}
      {upcoming.length > 0 && (
        <div className="tablewrap"><table>
          <thead><tr><th>When</th><th>Patient</th><th>Type</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{upcoming.map((a) => (
            <tr key={a._id}>
              <td>{fmt(a.startAt)}</td><td>{a.patientId?.name}</td><td>{a.type === 'in_person' ? 'In-person' : 'Video'}</td><td>{a.reason}</td>
              <td><Badge solid={a.status === 'confirmed'}>{a.status}</Badge></td>
              <td><div className="row">
                {a.status === 'pending' && (<><button onClick={() => decide(a._id, 'accept')}>Accept</button><button className="danger" onClick={() => decide(a._id, 'reject')}>Reject</button></>)}
                {a.consultation && ['scheduled', 'waiting', 'admitted', 'in_progress'].includes(a.consultation.state) && <Link className="btn secondary" href={`/consultation/${a.consultation.id}`}>Open</Link>}
              </div></td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  );
}
