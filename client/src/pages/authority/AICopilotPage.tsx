import React, { useState } from 'react';
import { Bot, Send, Sparkles, Database } from 'lucide-react';
import { askCopilotApi } from '../../services/api';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  isDemoMode?: boolean;
  fallbackReason?: string | null;
  provider?: string;
  dataSources?: string[];
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Which ward has the most unresolved complaints?',
  'Which contractors have the most repeat failures?',
  'What are the highest-risk monsoon locations?',
  'Which complaints are overdue?',
  'Which other locations in this ward need preventive road maintenance?',
  'Summarize today\'s critical complaints.',
];

function renderFormattedText(text: string) {
  return text.split('\n').map((line, i) => {
    const html = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    if (line.trim().startsWith('- ')) {
      return (
        <li
          key={i}
          className="ml-4 list-disc text-xs leading-relaxed"
          dangerouslySetInnerHTML={{ __html: html.replace(/^- /, '') }}
        />
      );
    }
    return line.trim() ? (
      <p key={i} className="text-xs leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
    ) : (
      <div key={i} className="h-1.5" />
    );
  });
}

export const AICopilotPage: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'Hello Commissioner. I am **CivicSense AI Copilot**. Every answer I generate retrieves live records from your SQLite database first — I never invent complaint statistics. Select a prompt or ask a question below.',
      isDemoMode: true,
      dataSources: ['complaints', 'wards', 'contractors', 'weather_records'],
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || busy) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed, timestamp: new Date().toLocaleTimeString() }]);
    setInput('');
    setBusy(true);
    try {
      const res = await askCopilotApi(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          isDemoMode: res.isDemoMode,
          fallbackReason: res.fallbackReason,
          provider: res.provider,
          dataSources: res.dataSources,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Unable to reach Copilot API: ${e instanceof Error ? e.message : 'error'}`,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700">
          <Database className="h-3.5 w-3.5" /> Grounded in Live SQLite Data
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">AI Copilot for Municipal Officials</h1>
        <p className="text-xs text-slate-500">Ask natural-language operational questions backed directly by backend database retrieval.</p>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={busy}
            onClick={() => sendQuestion(p)}
            className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50 text-slate-700 transition-colors"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Chat Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col h-[520px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 space-y-1.5 ${
                  m.role === 'user'
                    ? 'bg-[#0B1220] text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[10px] opacity-75">
                  <span className="font-bold flex items-center gap-1">
                    {m.role === 'assistant' ? <><Bot className="h-3 w-3 text-teal-600" /> CivicSense Copilot</> : 'You'}
                  </span>
                  <span>{m.timestamp}</span>
                </div>
                <div className="space-y-1">{renderFormattedText(m.text)}</div>
                {m.role === 'assistant' && m.dataSources && (
                  <div className="pt-1.5 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    <Sparkles className="h-3 w-3 text-blue-600" />
                    Sources: {m.dataSources.join(', ')}
                    {m.isDemoMode ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                        Fallback ({m.fallbackReason || 'no-key'})
                      </span>
                    ) : m.provider ? (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                        Live {m.provider}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="text-xs text-slate-500 italic flex items-center gap-2">
              <Bot className="h-4 w-4 text-blue-600 animate-pulse" /> Retrieving live database context & synthesizing answer...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="p-3 border-t border-slate-200 bg-slate-50 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about overdue complaints, ward health, contractors, or preventive maintenance..."
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Send
          </button>
        </form>
      </div>
    </div>
  );
};
