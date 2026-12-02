'use client';
import Link from 'next/link';
import { fmt, useApi } from '../../../../lib/client';
import { ErrorBox, Loading } from '../../../../components/ui';

export default function Summary({ params }: { params: { id: string } }) {
  const { data: s, error, loading } = useApi<any>(`/api/consultations/${params.id}/summary`);
  if (loading) return <Loading />;
  if (error || !s) return <ErrorBox error={error ?? new Error('Not found')} />;
  const isDoctor = s.clinicalNotes !== undefined;
  const rx = s.prescription?.items ?? [];
  const mins = s.session?.durationSec ? Math.max(1, Math.round(s.session.durationSec / 60)) : null;

  return (
    <div className="stack">
      <div className="row between noprint">
        <h1>Consultation summary</h1>
        <div className="row"><button className="secondary" onClick={() => window.print()}>Print / save as PDF</button>
          <Link className="btn secondary" href={isDoctor ? '/doctor' : '/patient/records'}>Back</Link></div>
      </div>
      <p className="muted">{fmt(s.appointment?.startAt)} · Video consultation{mins ? ` · ${mins} min` : ''}</p>
      {s.state !== 'ended' && <div className="alert">This consultation has not ended yet.</div>}

      <section className="card"><h2 style={{ marginTop: 0 }}>Summary from your doctor</h2><p style={{ whiteSpace: 'pre-wrap' }}>{s.summary?.text || 'Not written yet.'}</p>
        {s.followUpDate && <p><strong>Follow-up:</strong> {new Date(s.followUpDate).toLocaleDateString('en-GB', { dateStyle: 'long' })}</p>}</section>

      <section className="card"><h2 style={{ marginTop: 0 }}>Prescription</h2>
        {rx.length === 0 ? <p className="muted">No prescription was issued.</p> : (
          <div className="tablewrap"><table><thead><tr><th>Medicine</th><th>Dose</th><th>How often</th><th>For</th><th>Instructions</th></tr></thead>
            <tbody>{rx.map((r: any, i: number) => (<tr key={i}><td>{r.drug}</td><td>{r.dose}</td><td>{r.frequency}</td><td>{r.duration}</td><td>{r.instructions}</td></tr>))}</tbody></table></div>
        )}
        {s.prescription?.issuedAt && <p className="small muted">Issued {fmt(s.prescription.issuedAt)}. Follow your doctor's instructions and do not share medicines.</p>}
      </section>

      {s.intake?.symptoms?.length > 0 && (
        <section className="card"><h2 style={{ marginTop: 0 }}>Symptoms reported before the call</h2>
          <p>{s.intake.symptoms.join(', ')}{s.intake.severity ? ` · severity ${s.intake.severity}/10` : ''}{s.intake.durationText ? ` · ${s.intake.durationText}` : ''}</p></section>
      )}

      {isDoctor && (
        <section className="card stack"><h2 style={{ marginTop: 0 }}>Clinical notes (doctor only)</h2>
          {(['subjective', 'objective', 'assessment', 'plan'] as const).map((k) => (
            <div key={k}><strong style={{ textTransform: 'capitalize' }}>{k}</strong><p style={{ whiteSpace: 'pre-wrap', margin: '2px 0' }}>{s.clinicalNotes?.[k] || '—'}</p></div>
          ))}
        </section>
      )}
      {s.chat?.length > 0 && (
        <section className="card"><h2 style={{ marginTop: 0 }}>Chat during the call</h2>
          {s.chat.map((m: any, i: number) => (<p key={i} className="small" style={{ margin: '4px 0' }}>{fmt(m.at)} — {m.text}</p>))}</section>
      )}
      <p className="small muted">This is not for emergencies. If you feel worse, call <a href="tel:999">999</a> or go to the nearest hospital.</p>
    </div>
  );
}
