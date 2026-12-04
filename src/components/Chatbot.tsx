'use client';

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/client';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface ChatStreamEvent {
  text?: string;
  done?: boolean;
  error?: string;
}

const suggestedPrompts = [
  'How can I prepare for a doctor appointment?',
  'What questions should I ask about a new prescription?',
  'What are simple ways to build a healthier sleep routine?',
];

export default function Chatbot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryText, setRetryText] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversation = useCallback(async () => {
    setRestoring(true);
    setError(null);
    setLoadFailed(false);
    try {
      const result = await api<{ messages: Message[] }>('/api/assistant');
      setMessages(result.messages);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
      setLoadFailed(true);
    } finally {
      setRestoring(false);
    }
  }, []);

  useEffect(() => {
    void loadConversation();
  }, [loadConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: loading ? 'smooth' : 'auto', block: 'end' });
  }, [messages, loading]);

  const sendMessage = async (prompt: string, retrying = false) => {
    const text = prompt.trim();
    if (!text || loading || restoring) return;

    const previousMessages =
      retrying && messages.at(-1)?.role === 'user' && messages.at(-1)?.text === text
        ? messages.slice(0, -1)
        : messages;
    const userMessage: Message = { role: 'user', text };
    const assistantPlaceholder: Message = { role: 'assistant', text: '' };
    setMessages([...previousMessages, userMessage, assistantPlaceholder]);
    setInput('');
    setLoading(true);
    setError(null);
    setLoadFailed(false);
    setRetryText(null);

    let streamedText = '';
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
        cache: 'no-store',
      });

      if (!response.ok) {
        let payload: { error?: string } | null = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        throw new Error(payload?.error ?? 'The assistant could not respond. Please try again.');
      }

      if (response.headers.get('content-type')?.includes('application/json')) {
        const result = (await response.json()) as { text?: string };
        if (!result.text) throw new Error('The assistant returned an empty response.');
        setMessages([...previousMessages, userMessage, { role: 'assistant', text: result.text }]);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('The assistant connection ended unexpectedly.');

      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      const handleEvent = (line: string) => {
        if (!line.trim()) return;
        const event = JSON.parse(line) as ChatStreamEvent;
        if (event.error) throw new Error(event.error);
        if (event.text) {
          streamedText += event.text;
          setMessages([...previousMessages, userMessage, { role: 'assistant', text: streamedText }]);
        }
        if (event.done) completed = true;
      };

      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        lines.forEach(handleEvent);
        if (done) break;
      }
      if (buffer.trim()) handleEvent(buffer);
      if (!completed) throw new Error('The assistant connection ended before the reply was saved.');
    } catch (sendError) {
      setMessages([...previousMessages, userMessage]);
      setError(sendError instanceof Error ? sendError.message : String(sendError));
      setRetryText(text);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const startNewChat = async () => {
    if (loading || clearing || !window.confirm('Start a new chat and delete the saved conversation?')) return;
    setClearing(true);
    setError(null);
    try {
      await api('/api/assistant', { method: 'DELETE' });
      setMessages([]);
      setRetryText(null);
      setInput('');
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : String(clearError));
    } finally {
      setClearing(false);
    }
  };

  return (
    <section className="chatbot" aria-labelledby="chatbot-title">
      <header className="chatbot-header">
        <div>
          <div className="chatbot-title-line">
            <span className="chatbot-mark" aria-hidden="true">AI</span>
            <h2 id="chatbot-title">Health assistant</h2>
          </div>
          <p>General health information, with a reminder to check important decisions with your doctor.</p>
        </div>
        <div className="chatbot-header-actions">
          <span className="chatbot-provider">Gemini</span>
          {messages.length > 0 && (
            <button
              type="button"
              className="chatbot-clear"
              onClick={startNewChat}
              disabled={loading || clearing}
              aria-label="Start a new chat and delete the saved conversation"
            >
              {clearing ? 'Clearing…' : 'New chat'}
            </button>
          )}
        </div>
      </header>

      <div className="chatbot-conversation" role="log" aria-label="Conversation" aria-live="polite">
        {restoring && messages.length === 0 ? (
          <p className="chatbot-loading-history">Loading your saved conversation…</p>
        ) : messages.length === 0 ? (
          <div className="chatbot-welcome">
            <h3>What would you like to understand?</h3>
            <p>Ask a general health question or use a prompt to get started.</p>
            <div className="chatbot-suggestions" aria-label="Suggested questions">
              {suggestedPrompts.map((prompt) => (
                <button
                  type="button"
                  className="chatbot-suggestion"
                  key={prompt}
                  onClick={() => void sendMessage(prompt)}
                  disabled={loading || restoring}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div className={`chatbot-message chatbot-message-${message.role}`} key={`${index}-${message.role}`}>
              <span className="chatbot-message-label">
                {message.role === 'user' ? 'You' : 'Health assistant'}
              </span>
              <p>{message.text}</p>
            </div>
          ))
        )}
        {loading && <p className="chatbot-thinking" role="status">Gemini is responding…</p>}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div className="chatbot-error" role="alert">
          <p>{error}</p>
          {loadFailed && (
            <button type="button" className="chatbot-retry" onClick={() => void loadConversation()}>
              Try loading again
            </button>
          )}
          {retryText && (
            <button type="button" className="chatbot-retry" onClick={() => void sendMessage(retryText, true)}>
              Retry message
            </button>
          )}
        </div>
      )}

      <form className="chatbot-composer" onSubmit={handleSubmit}>
        <label className="chatbot-input-label" htmlFor="chatbot-input">Your message</label>
        <textarea
          id="chatbot-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleInputKeyDown}
          disabled={loading || restoring}
          placeholder="Ask a general health question…"
          maxLength={1000}
          rows={2}
          aria-describedby="chatbot-input-help"
        />
        <div className="chatbot-compose-footer">
          <p id="chatbot-input-help">Enter to send · Shift+Enter for a new line</p>
          <button type="submit" className="chatbot-send" disabled={!input.trim() || loading || restoring}>
            {loading ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>

      <p className="chatbot-disclaimer">
        Your messages and recent chat history are sent to Google Gemini for replies and saved encrypted to your patient account. This is general information, not a diagnosis or emergency care.
      </p>
    </section>
  );
}
