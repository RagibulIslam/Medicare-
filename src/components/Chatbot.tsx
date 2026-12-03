"use client";
import { useState, FormEvent } from 'react';
import { api, ApiError } from '../lib/client';
import { Loading, ErrorBox } from './ui';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

export default function Chatbot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const newMsgs: Message[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(newMsgs);
    setLoading(true);
    setError(null);

    try {
      const result = await api<{ text: string }>('/api/assistant', {
        body: { text: trimmed, chatHistory: messages },
      });
      setMessages([...newMsgs, { role: 'assistant', text: result.text }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setInput('');
    }
  };

  return (
    <section className="chatbot">
      <div className="conversation" style={{ minHeight: '300px' }}>
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>{m.text}</div>
        ))}
        {loading && <Loading />}
      </div>
      <ErrorBox error={error} />
      <form onSubmit={send} className="row">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          placeholder="Ask a question…"
          className="grow"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="btn"
        >Send</button>
      </form>
    </section>
  );
}
