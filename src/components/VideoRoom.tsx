'use client';
import '@livekit/components-styles';
import { useEffect, useRef, useState } from 'react';
import { ControlBar, GridLayout, LiveKitRoom, ParticipantTile, RoomAudioRenderer, useChat, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { api } from '../lib/client';
import { ErrorBox } from './ui';

type Props = {
  token: string; url: string; role: 'doctor' | 'patient'; consultationId: string; intake?: any;
  onDisconnected: () => void; onEnded: () => void;
};

function Stage() {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }, { source: Track.Source.ScreenShare, withPlaceholder: false }],
    { onlySubscribed: false },
  );
  return (
    <div className="grid-area">
      <GridLayout tracks={tracks} style={{ height: '100%' }}><ParticipantTile /></GridLayout>
    </div>
  );
}

function ChatPanel({ consultationId }: { consultationId: string }) {
  const { chatMessages, send, isSending } = useChat();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [chatMessages.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    await send(t);
    api(`/api/consultations/${consultationId}/chat`, { body: { text: t } }).catch(() => {}); // save transcript (best effort)
  }
  return (
    <div className="stack">
      <p className="small muted">Messages are only visible to the two of you. Use chat to share links or short notes.</p>
      <div className="chatlog" aria-live="polite">
        {chatMessages.map((m, i) => (
          <div key={`${m.timestamp}-${i}`} className={`msg${m.from?.isLocal ? ' me' : ''}`}>
            <strong>{m.from?.isLocal ? 'You' : m.from?.name || 'Other'}</strong>
            <div>{m.message}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={submit} className="row" style={{ flexWrap: 'nowrap' }}>
        <label htmlFor="chat-in" className="skip">Message</label>
        <input id="chat-in" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Type a message" />
        <button disabled={isSending || !text.trim()}>Send</button>
      </form>
    </div>
  );
}

type Rx = { drug: string; dose: string; frequency: string; duration: string; instructions: string };
const emptyRx = (): Rx => ({ drug: '', dose: '', frequency: '', duration: '', instructions: '' });

function DoctorTools({ consultationId, intake, onEnded }: { consultationId: string; intake?: any; onEnded: () => void }) {
  const [notes, setNotes] = useState({ subjective: '', objective: '', assessment: '', plan: '' });
  const [followUp, setFollowUp] = useState('');
  const [saveState, setSaveState] = useState('');
  const loaded = useRef(false);
  const [rx, setRx] = useState<Rx[]>([emptyRx()]);
  const [rxMsg, setRxMsg] = useState('');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<unknown>();
  const [ending, setEnding] = useState(false);

  // Load any notes already saved (e.g. after a page refresh)
  useEffect(() => {
    api(`/api/consultations/${consultationId}/notes`).then((r) => {
      const n = r.clinicalNotes ?? {};
      setNotes({ subjective: n.subjective ?? '', objective: n.objective ?? '', assessment: n.assessment ?? '', plan: n.plan ?? '' });
      if (n.followUpDate) setFollowUp(String(n.followUpDate).slice(0, 10));
    }).catch(() => {}).finally(() => { loaded.current = true; });
  }, [consultationId]);

  // Autosave 1.5s after the doctor stops typing
  const dirty = useRef(false);
  useEffect(() => {
    if (!loaded.current) return;
    dirty.current = true;
    const t = setTimeout(async () => {
      setSaveState('Saving…');
      try {
        await api(`/api/consultations/${consultationId}/notes`, { method: 'PUT', body: { ...notes, followUpDate: followUp ? new Date(followUp).toISOString() : undefined } });
        setSaveState('Saved'); dirty.current = false;
      } catch (e) { setSaveState(e instanceof Error ? `Not saved: ${e.message}` : 'Not saved'); }
    }, 1500);
    return () => clearTimeout(t);
  }, [notes, followUp, consultationId]);

  const setRow = (i: number, k: keyof Rx, v: string) => setRx(rx.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));

  async function issue() {
    setError(undefined); setRxMsg('');
    const items = rx.filter((r) => r.drug.trim()).map((r) => ({ ...r, instructions: r.instructions || undefined }));
    if (items.length === 0) { setError(new Error('Add at least one medicine.')); return; }
    try { await api(`/api/consultations/${consultationId}/prescription`, { body: { items } }); setRxMsg('Prescription issued to the patient.'); }
    catch (e) { setError(e); }
  }

  async function end() {
    if (!window.confirm('End the consultation for both of you?')) return;
    setEnding(true); setError(undefined);
    try { await api(`/api/consultations/${consultationId}/end`, { body: { summary } }); onEnded(); }
    catch (e) { setError(e); setEnding(false); }
  }

  const [tab, setTab] = useState<'notes' | 'rx' | 'chat' | 'end'>('notes');
  const tabs: ['notes' | 'rx' | 'chat' | 'end', string][] = [['notes', 'Notes'], ['rx', 'Prescription'], ['chat', 'Chat'], ['end', 'End']];
  const v = intake?.vitals ?? {};

  return (
    <>
      <div className="tabs" role="tablist">
        {tabs.map(([k, label]) => (<button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>))}
      </div>
      <div className="panel" hidden={tab !== 'notes'} role="tabpanel">
        <div className="alert small">
          <strong>Patient intake:</strong> {intake?.symptoms?.join(', ') || '—'}{intake?.severity ? ` · severity ${intake.severity}/10` : ''}{intake?.durationText ? ` · ${intake.durationText}` : ''}
          {(v.temperatureC || v.pulse || v.systolic || v.spo2) && <div>Vitals: {v.temperatureC ? `${v.temperatureC}°C ` : ''}{v.pulse ? `pulse ${v.pulse} ` : ''}{v.systolic ? `BP ${v.systolic}/${v.diastolic ?? '?'} ` : ''}{v.spo2 ? `SpO₂ ${v.spo2}%` : ''}</div>}
          {intake?.notes && <div>Note: {intake.notes}</div>}
        </div>
        {(['subjective', 'objective', 'assessment', 'plan'] as const).map((k) => (
          <div className="field" key={k}><label htmlFor={`n-${k}`}>{{ subjective: 'Subjective (history)', objective: 'Objective (findings)', assessment: 'Assessment / diagnosis', plan: 'Plan' }[k]}</label>
            <textarea id={`n-${k}`} maxLength={5000} value={notes[k]} onChange={(e) => setNotes({ ...notes, [k]: e.target.value })} /></div>
        ))}
        <div className="field"><label htmlFor="fu">Follow-up date (optional)</label><input id="fu" type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></div>
        <p className="small muted" role="status">{saveState || 'Notes save automatically once the patient has joined.'}</p>
      </div>
      <div className="panel" hidden={tab !== 'rx'} role="tabpanel">
        {rx.map((r, i) => (
          <fieldset key={i} className="card stack" style={{ marginBottom: 10 }}>
            <legend>Medicine {i + 1}</legend>
            <input aria-label="Medicine name" placeholder="Medicine and strength" value={r.drug} onChange={(e) => setRow(i, 'drug', e.target.value)} />
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input aria-label="Dose" placeholder="Dose" value={r.dose} onChange={(e) => setRow(i, 'dose', e.target.value)} />
              <input aria-label="Frequency" placeholder="How often" value={r.frequency} onChange={(e) => setRow(i, 'frequency', e.target.value)} />
            </div>
            <input aria-label="Duration" placeholder="For how long" value={r.duration} onChange={(e) => setRow(i, 'duration', e.target.value)} />
            <input aria-label="Instructions" placeholder="Instructions (optional)" value={r.instructions} onChange={(e) => setRow(i, 'instructions', e.target.value)} />
            {rx.length > 1 && <button type="button" className="danger" onClick={() => setRx(rx.filter((_, idx) => idx !== i))}>Remove</button>}
          </fieldset>
        ))}
        <div className="row">
          <button type="button" className="secondary" onClick={() => setRx([...rx, emptyRx()])}>Add medicine</button>
          <button type="button" onClick={issue}>Issue prescription</button>
        </div>
        {rxMsg && <p role="status">{rxMsg}</p>}
      </div>
      <div className="panel" hidden={tab !== 'chat'} role="tabpanel"><ChatPanel consultationId={consultationId} /></div>
      <div className="panel" hidden={tab !== 'end'} role="tabpanel">
        <div className="field"><label htmlFor="sum">Summary for the patient</label>
          <textarea id="sum" maxLength={3000} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What was discussed, advice, and when to seek help again." /></div>
        <button onClick={end} disabled={ending || summary.trim().length < 5}>{ending ? 'Ending…' : 'End consultation'}</button>
      </div>
      <ErrorBox error={error} />
    </>
  );
}

export default function VideoRoom({ token, url, role, consultationId, intake, onDisconnected, onEnded }: Props) {
  return (
    <LiveKitRoom token={token} serverUrl={url} connect video audio data-lk-theme="default" className="call" onDisconnected={onDisconnected}>
      <div className="stage">
        <Stage />
        <ControlBar variation="verbose" controls={{ chat: false, settings: false }} />
      </div>
      <aside className="side" aria-label="Consultation tools">
        {role === 'doctor' ? (
          <DoctorTools consultationId={consultationId} intake={intake} onEnded={onEnded} />
        ) : (
          <><div className="tabs"><button aria-selected="true" role="tab">Chat</button></div>
            <div className="panel"><ChatPanel consultationId={consultationId} /></div></>
        )}
      </aside>
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
