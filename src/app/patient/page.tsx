'use client';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { fmt, useApi } from '../../lib/client';
import { Badge, ErrorBox, Loading } from '../../components/ui';
import Chatbot from '../../components/Chatbot';

export default function PatientHome() {
  const { data: session } = useSession();
  const { data, error, loading } = useApi<{ appointments: any[] }>('/api/appointments');
  const upcoming = (data?.appointments ?? [])
    .filter((a) => ['pending', 'confirmed'].includes(a.status) && new Date(a.endAt) > new Date())
    .sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt)).slice(0, 5);

  return (
    <div className="stack">
      <h1>Patient dashboard</h1>
      <div className="row">
        <Link href="/doctors" className="btn">Find a doctor</Link>
        <Link href="/patient/appointments" className="btn secondary">My appointments</Link>
        <Link href="/patient/records" className="btn secondary">Medical records</Link>
      </div>
      <h2>Upcoming</h2>
      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && upcoming.length === 0 && <p className="muted">No upcoming appointments.</p>}
      {upcoming.map((a) => (
        <div key={a._id} className="card row between">
          <div>
            <strong>{fmt(a.startAt)}</strong> · {a.doctorId?.name}
            <div className="small muted">{a.type === 'in_person' ? 'In-person' : 'Video'} · {a.reason}</div>
          </div>
          <div className="row">
            {a.paymentStatus === 'unpaid' && a.fee > 0 && <Badge>Payment due</Badge>}
            {a.consultation && <Link className="btn secondary" href={`/consultation/${a.consultation.id}`}>Waiting room</Link>}
          </div>
        </div>
      ))}
      <Chatbot />
    </div>
  );
}
