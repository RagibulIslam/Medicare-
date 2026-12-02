'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, fmt } from '../lib/client';
import { ErrorBox } from './ui';

type Devices = { camera: boolean; mic: boolean };

function DeviceCheck({ onResult }: { onResult: (d: Devices) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<Devices | null>(null);
  const [testing, setTesting] = useState(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  async function start() {
    stop();
    setTesting(true); setLevel(0);
    const stream = new MediaStream();
    let camera = false, mic = false;
    try { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach((t) => stream.addTrack(t)); camera = true; } catch { /* denied or missing */ }
    try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => stream.addTrack(t)); mic = true; } catch { /* denied or missing */ }
    streamRef.current = stream;
    if (videoRef.current) videoRef.current.srcObject = camera ? stream : null;

    if (mic) {
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(100, Math.sqrt(sum / buf.length) * 300));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    }
    const r = { camera, mic };
    setResult(r); onResult(r); setTesting(false);
  }

  return (
    <section className="card stack" aria-labelledby="dev-h">
      <h2 id="dev-h" style={{ marginTop: 0 }}>1. Check your camera and microphone</h2>
      <video ref={videoRef} className="preview" autoPlay muted playsInline aria-label="Camera preview" />
      <div>
        <div className="small muted" id="mic-l">Microphone level (speak to test)</div>
        <div className="meter" role="meter" aria-labelledby="mic-l" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)}><div style={{ width: `${level}%` }} /></div>
      </div>
      {result && (
        <p role="status">
          Camera: <strong>{result.camera ? 'working' : 'not available'}</strong> · Microphone: <strong>{result.mic ? 'working' : 'not available'}</strong>
          {(!result.camera || !result.mic) && <span className="muted"> — allow access in your browser's address bar, then test again. You can still continue with audio only.</span>}
        </p>
      )}
      <div><button className="secondary" onClick={start} disabled={testing}>{result ? 'Test again' : testing ? 'Testing…' : 'Start test'}</button></div>
    </section>
  );
}

export default function WaitingRoom({ consultationId, startAt, onSubmitted }: { consultationId: string; startAt: string; onSubmitted: () => void }) {
  const [devices, setDevices] = useState<Devices | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [symptomInput, setSymptomInput] = useState('');
  const [severity, setSeverity] = useState(3);
  const [duration, setDuration] = useState('');
  const [vitals, setVitals] = useState({ temperatureC: '', systolic: '', diastolic: '', pulse: '', spo2: '' });
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  const addSymptom = () => {
    const s = symptomInput.trim();
    if (s && symptoms.length < 20 && !symptoms.includes(s)) setSymptoms([...symptoms, s]);
    setSymptomInput('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (symptomInput.trim()) addSymptom();
    const all = symptomInput.trim() && !symptoms.includes(symptomInput.trim()) ? [...symptoms, symptomInput.trim()] : symptoms;
    if (all.length === 0) { setError(new Error('Please add at least one symptom.')); return; }
    setBusy(true); setError(undefined);
    const v: Record<string, number> = {};
    for (const [k, val] of Object.entries(vitals)) if (val !== '' && !Number.isNaN(Number(val))) v[k] = Number(val);
    try {
      await api(`/api/consultations/${consultationId}/intake`, {
        method: 'PUT',
        body: { symptoms: all, severity, durationText: duration || undefined, vitals: Object.keys(v).length ? v : undefined, notes: notes || undefined, deviceCheck: devices ?? { camera: false, mic: false } },
      });
      onSubmitted();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  const vf = (k: keyof typeof vitals, label: string, step = '1') => (
    <div className="field"><label htmlFor={`v-${k}`}>{label}</label>
      <input id={`v-${k}`} type="number" inputMode="decimal" step={step} value={vitals[k]} onChange={(e) => setVitals({ ...vitals, [k]: e.target.value })} /></div>
  );

  return (
    <div className="stack">
      <h1>Virtual waiting room</h1>
      <p className="muted">Appointment time: {fmt(startAt)}. Complete both steps, then wait for your doctor to admit you.</p>
      <DeviceCheck onResult={setDevices} />
      <form onSubmit={submit} className="card stack" aria-labelledby="intake-h">
        <h2 id="intake-h" style={{ marginTop: 0 }}>2. Tell the doctor about your symptoms</h2>
        <div className="field">
          <label htmlFor="sym">Symptoms</label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="sym" value={symptomInput} maxLength={100} placeholder="e.g. sore throat" onChange={(e) => setSymptomInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSymptom(); } }} />
            <button type="button" className="secondary" onClick={addSymptom}>Add</button>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            {symptoms.map((s) => (<button type="button" key={s} className="slot" aria-label={`Remove ${s}`} onClick={() => setSymptoms(symptoms.filter((x) => x !== s))}>{s} ✕</button>))}
          </div>
        </div>
        <div className="field"><label htmlFor="sev">How severe is it? ({severity} of 10)</label><input id="sev" type="range" min={1} max={10} value={severity} onChange={(e) => setSeverity(Number(e.target.value))} /></div>
        <div className="field"><label htmlFor="dur">How long has it lasted?</label><input id="dur" maxLength={100} placeholder="e.g. 2 days" value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
        <fieldset className="grid two" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend><strong>Vitals (optional, if you can measure them)</strong></legend>
          {vf('temperatureC', 'Temperature (°C)', '0.1')}{vf('pulse', 'Pulse (beats/min)')}
          {vf('systolic', 'Blood pressure, top number')}{vf('diastolic', 'Blood pressure, bottom number')}{vf('spo2', 'Oxygen level (%)')}
        </fieldset>
        <div className="field"><label htmlFor="nt">Anything else the doctor should know?</label><textarea id="nt" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <ErrorBox error={error} />
        <button disabled={busy || !devices}>{busy ? 'Joining…' : 'Join the waiting room'}</button>
        {!devices && <p className="small muted">Please run the camera and microphone test first.</p>}
      </form>
    </div>
  );
}
