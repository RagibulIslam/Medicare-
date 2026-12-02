'use client';
import { useEffect, useState } from 'react';
import { api, useApi } from '../../../lib/client';
import { ErrorBox, Loading } from '../../../components/ui';

type Row = { dayOfWeek: number; start: string; end: string; mode: 'in_person' | 'video'; slotMinutes: number };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Availability() {
  const { data, error, loading } = useApi<{ availability: Row[]; timezone: string }>('/api/doctors/me/availability');
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<unknown>();
  useEffect(() => { if (data) setRows(data.availability.map((r) => ({ dayOfWeek: r.dayOfWeek, start: r.start, end: r.end, mode: r.mode, slotMinutes: r.slotMinutes ?? 20 }))); }, [data]);

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  async function save() {
    setErr(undefined); setMsg('');
    try { await api('/api/doctors/me/availability', { method: 'PUT', body: { availability: rows } }); setMsg('Saved. Patients now see your new time slots.'); }
    catch (e) { setErr(e); }
  }

  if (loading) return <Loading />;
  return (
    <div className="stack">
      <h1>My availability</h1>
      <p className="muted">Times are in {data?.timezone ?? 'Asia/Dhaka'}. Each row creates slots of the length you choose.</p>
      <ErrorBox error={error} /><ErrorBox error={err} />
      {rows.map((r, i) => (
        <div key={i} className="card grid two" style={{ alignItems: 'end' }}>
          <div className="field"><label htmlFor={`d${i}`}>Day</label><select id={`d${i}`} value={r.dayOfWeek} onChange={(e) => set(i, { dayOfWeek: Number(e.target.value) })}>{DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}</select></div>
          <div className="field"><label htmlFor={`m${i}`}>Type</label><select id={`m${i}`} value={r.mode} onChange={(e) => set(i, { mode: e.target.value as Row['mode'] })}><option value="video">Video</option><option value="in_person">In-person</option></select></div>
          <div className="field"><label htmlFor={`s${i}`}>From</label><input id={`s${i}`} type="time" value={r.start} onChange={(e) => set(i, { start: e.target.value })} /></div>
          <div className="field"><label htmlFor={`e${i}`}>To</label><input id={`e${i}`} type="time" value={r.end} onChange={(e) => set(i, { end: e.target.value })} /></div>
          <div className="field"><label htmlFor={`l${i}`}>Minutes per visit</label><input id={`l${i}`} type="number" min={5} max={120} value={r.slotMinutes} onChange={(e) => set(i, { slotMinutes: Number(e.target.value) })} /></div>
          <div className="field"><button className="danger" onClick={() => setRows(rows.filter((_, idx) => idx !== i))}>Remove row</button></div>
        </div>
      ))}
      <div className="row">
        <button className="secondary" onClick={() => setRows([...rows, { dayOfWeek: 0, start: '10:00', end: '13:00', mode: 'video', slotMinutes: 20 }])}>Add time range</button>
        <button onClick={save}>Save availability</button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
