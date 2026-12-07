import { useState } from "react";
import { FileSearch, Send, X } from "lucide-react";
import { apiRequest } from "../api";

const QUICK_PROMPTS = [
  "Explain the core idea simply",
  "What mistakes do students commonly make here?",
  "Give a concise exam-ready summary",
];

export default function TopicChat({ topicName, onClose }) {
  const [question, setQuestion] = useState(`Explain ${topicName || "this topic"} from my notes.`);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  async function sendQuery(text) {
    if (!text.trim() || busy) return;
    const userMsg = text.trim();
    setMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setQuestion("");
    setBusy(true);

    try {
      const data = await apiRequest("/api/chat/explain", {
        method: "POST",
        body: JSON.stringify({ topic_name: topicName, question: userMsg }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer,
          citations: data.citations || [],
          chunks: data.retrieved_chunks || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", text: `Error: ${err.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  function handleSend(e) {
    e.preventDefault();
    sendQuery(question);
  }

  return (
    <aside className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col z-30">
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">Explain This Topic</h3>
          <p className="text-xs text-slate-500">Strictly grounded in uploaded notes · {topicName}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Every response retrieves relevant sections from your uploaded notes first and answers strictly from those excerpts.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuery(q)}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-100 text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-3.5 rounded-2xl text-sm ${
              m.role === "user"
                ? "bg-indigo-600 text-white ml-8"
                : "bg-slate-100 text-slate-800 mr-4"
            }`}
          >
            <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            {m.citations?.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-slate-200 flex flex-wrap gap-1.5">
                {m.citations.map((c, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-white text-slate-600 border border-slate-200 font-mono"
                  >
                    <FileSearch className="w-3 h-3 text-indigo-600" />
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleSend} className="p-3.5 border-t border-slate-200 bg-white flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about this topic..."
          className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
