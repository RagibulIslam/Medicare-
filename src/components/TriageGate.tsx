'use client';
import { useState } from 'react';
import { api, useApi } from '../lib/client';
import { ErrorBox, Loading } from './ui';

type Flag = { id: string; label: string };

/** Non-emergency check. Any red flag => emergency message and no way to continue. */
export default function TriageGate({ onPassed }: { onPassed: (triageToken: string) => void }) {
  const flags = useApi<{ redFlags: Flag[] }>('/api/triage/check');
  const [selected, setSelected] = useState<string[]>([]);
  const [ack, setAck] = useState(false);
  const [emergency, setEmergency] = useState<{ message: string; number: string } | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit() {
    setBusy(true); setError(undefined);
    try {
      const r = await api('/api/triage/check', { body: { acknowledged: ack, redFlags: selected } });
      if (r.emergency) setEmergency({ message: r.message, number: r.emergencyNumber });
      else if (r.passed) onPassed(r.triageToken);
      else setError(new Error(r.message));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  if (emergency) {
    return (
      <div role="alert" className="alert big stack">
        <strong>{emergency.message}</strong>
        <p><a href={`tel:${emergency.number}`} className="btn secondary">Call {emergency.number}</a></p>
        <button className="secondary" onClick={() => { setEmergency(null); setSelected([]); }}>Go back</button>
      </div>
    );
  }
  return (
    <section className="card stack" aria-labelledby="triage-h">
      <h2 id="triage-h">Quick safety check</h2>
      <p>Video consultations are for <strong>non-emergency</strong> problems only. Do you have any of these right now?</p>
      {flags.loading ? <Loading /> : (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted">Select all that apply (leave empty if none)</legend>
          {flags.data?.redFlags.map((f) => (
            <label key={f.id} className="check"><input type="checkbox" checked={selected.includes(f.id)} onChange={() => toggle(f.id)} />{f.label}</label>
          ))}
        </fieldset>
      )}
      <ErrorBox error={flags.error} />
      <label className="check"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        <span>I confirm that this is <strong>not an emergency</strong>.</span></label>
      <ErrorBox error={error} />
      <button onClick={submit} disabled={busy || flags.loading || (selected.length === 0 && !ack)}>
        {busy ? 'Checking…' : selected.length > 0 ? 'Check' : 'Continue'}
      </button>
    </section>
  );
}
