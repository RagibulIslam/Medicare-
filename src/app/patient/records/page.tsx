'use client';
import Link from 'next/link';
import { fmt, useApi } from '../../../lib/client';
import { ErrorBox, Loading } from '../../../components/ui';

export default function Records() {
  const { data, error, loading } = useApi<{ records: any[] }>('/api/records');
  return (
    <div className="stack">
      <h1>Medical records</h1>
      {loading && <Loading />}
      <ErrorBox error={error} />
      {data && data.records.length === 0 && <p className="muted">No records found yet.</p>}
      {data?.records.map((r) => (
        <article key={r._id ?? r.id} className="card stack">
          <div className="row between"><h2 style={{ margin: 0 }}>{r.title || 'Visit'}</h2><span className="muted">{fmt(r.recordedAt)}</span></div>
          <p className="muted" style={{ margin: 0 }}>Doctor: {r.doctorId?.name ?? '—'}</p>
          {r.diagnosis && <p><strong>Diagnosis:</strong> {r.diagnosis}</p>}
          {r.notes && <p><strong>Notes:</strong> {r.notes}</p>}
          {r.consultationId && <Link href={`/consultation/${r.consultationId}/summary`}>View consultation summary and prescription</Link>}
        </article>
      ))}
    </div>
  );
}
