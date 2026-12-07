import { useState } from "react";
import { ArrowRight, CheckCircle2, FileSearch, Play, XCircle } from "lucide-react";
import { apiRequest } from "../api";

const LETTERS = ["A", "B", "C", "D"];

export default function Quiz({ onViewGapReport }) {
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function handleGenerate() {
    setError("");
    setResults([]);
    setAnswers({});
    setBusy("generate");
    try {
      const qs = await apiRequest("/api/quiz/generate", {
        method: "POST",
        body: JSON.stringify({ questions_per_topic: 2 }),
      });
      setQuestions(qs);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy("submit");
    try {
      const payload = {
        answers: questions.map((q) => ({
          attempt_id: q.attempt_id,
          user_answer: answers[q.attempt_id] || "",
        })),
      };
      const evals = await apiRequest("/api/quiz/submit", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setResults(evals);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  const answeredCount = Object.keys(answers).length;
  const progressPct = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;
  const correctCount = results.filter((r) => r.is_correct).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Grounded Diagnostic Quiz</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Every question is grounded in your uploaded study notes with exact source citations.
          </p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={Boolean(busy)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
        >
          <Play className="w-4 h-4" />
          {busy === "generate" ? "Generating Questions..." : "Generate Diagnostic Quiz"}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {questions.length === 0 && results.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 shadow-sm">
          Extract your syllabus topic map first, then click <strong>Generate Diagnostic Quiz</strong> to begin testing.
        </div>
      )}

      {questions.length > 0 && results.length === 0 && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-2">
              <span>Quiz Progress</span>
              <span>
                {answeredCount} of {questions.length} answered ({progressPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {questions.map((q, idx) => (
            <div key={q.attempt_id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-full">
                  Question {idx + 1} · {q.topic_name}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg font-mono max-w-full break-all">
                  <FileSearch className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">{q.citation}</span>
                </span>
              </div>

              <p className="font-semibold text-slate-900 text-base mb-4 leading-snug break-words">{q.question}</p>

              <div className="grid gap-2.5">
                {q.options.map((opt, optIdx) => {
                  const selected = answers[q.attempt_id] === opt;
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-3 p-3.5 rounded-xl border text-sm cursor-pointer transition ${
                        selected
                          ? "border-indigo-600 bg-indigo-50/70 text-slate-900 font-medium shadow-sm"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${q.attempt_id}`}
                        value={opt}
                        required
                        checked={selected}
                        onChange={() => setAnswers((prev) => ({ ...prev, [q.attempt_id]: opt }))}
                        className="sr-only"
                      />
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                          selected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {LETTERS[optIdx] || optIdx + 1}
                      </span>
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}

          <button
            type="submit"
            disabled={Boolean(busy)}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
          >
            {busy === "submit" ? "Evaluating Answers..." : "Submit Quiz & Diagnose Gaps"}
          </button>
        </form>
      )}

      {results.length > 0 && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-400">Quiz Evaluated</p>
              <p className="text-lg font-bold">
                Score: {correctCount} / {results.length} ({Math.round((correctCount / results.length) * 100)}%)
              </p>
            </div>
            {onViewGapReport && (
              <button
                onClick={onViewGapReport}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold transition"
              >
                Open Gap Report
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {results.map((r) => (
            <div
              key={r.attempt_id}
              className={`bg-white border rounded-2xl p-5 shadow-sm ${
                r.is_correct ? "border-emerald-200" : "border-red-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {r.is_correct ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <span className="font-semibold text-sm text-slate-900">{r.question}</span>
                </div>
                <span className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg font-mono shrink-0">
                  {r.citation}
                </span>
              </div>
              <div className="mt-3 text-xs space-y-1.5 text-slate-600 pl-7">
                <p>
                  <strong>Your answer:</strong> {r.user_answer} ·{" "}
                  <strong>Correct answer:</strong> {r.correct_answer}
                </p>
                {r.explanation && (
                  <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    {r.explanation}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
