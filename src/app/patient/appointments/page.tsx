'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, fmt, useApi } from '../../../lib/client';
import { Badge, ErrorBox, Loading } from '../../../components/ui';

export default function MyAppointments() {
  const { data, error, loading, reload } = useApi<{ appointments: any[] }>('/api/appointments', { interval: 15000 });
  const [actionError, setActionError] = useState<unknown>();

  async function pay(id: string) {
    setActionError(undefined);
    try { await api(`/api/appointments/${id}/pay`, { method: 'POST', body: {} }); reload(); } catch (e) { setActionError(e); }
  }
  async function cancel(id: string) {
    if (!window.confirm('Cancel this appointment?')) return;
    setActionError(undefined);
    try { await api(`/api/appointments/${id}`, { method: 'PATCH', body: { action: 'cancel' } }); reload(); } catch (e) { setActionError(e); }
  }

  return (
    <div className="stack">
      <h1>My appointments</h1>
      {loading && <Loading />}
      <ErrorBox error={error} />
      <ErrorBox error={actionError} />
      {data && data.appointments.length === 0 && <p className="muted">You have no appointments yet. <Link href="/doctors">Find a doctor</Link>.</p>}
      <div className="tablewrap">
        {data && data.appointments.length > 0 && (
          <table>
            <thead><tr><th>When</th><th>Doctor</th><th>Type</th><th>Status</th><th>Payment</th><th>Actions</th></tr></thead>
            <tbody>
              {data.appointments.map((a) => {
                const open = ['pending', 'confirmed'].includes(a.status);
                const c = a.consultation;
                return (
                  <tr key={a._id}>
                    <td>{fmt(a.startAt)}</td>
                    <td>{a.doctorId?.name}</td>
                    <td>{a.type === 'in_person' ? 'In-person' : a.type === 'video_on_demand' ? 'Video (instant)' : 'Video'}</td>
                    <td><Badge solid={a.status === 'confirmed'}>{a.status}</Badge></td>
                    <td>{a.fee > 0 ? <Badge>{a.paymentStatus}</Badge> : '—'}</td>
                    <td><div className="row">
                      {open && a.paymentStatus !== 'paid' && a.fee > 0 && <button onClick={() => pay(a._id)}>Pay (test)</button>}
                      {open && c && ['scheduled', 'waiting', 'admitted', 'in_progress'].includes(c.state) && <Link className="btn secondary" href={`/consultation/${c.id}`}>Waiting room</Link>}
                      {c?.state === 'ended' && <Link className="btn secondary" href={`/consultation/${c.id}/summary`}>Summary</Link>}
                      {open && (!c || c.state === 'scheduled') && <button className="danger" onClick={() => cancel(a._id)}>Cancel</button>}
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
