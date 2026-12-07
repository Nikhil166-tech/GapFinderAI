import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, MessageSquareText, RefreshCw } from "lucide-react";
import { apiRequest } from "../api";

const STYLES = {
  red: {
    badge: "bg-red-100 text-red-800 border-red-200",
    bar: "bg-red-500",
    card: "border-red-200/80",
  },
  yellow: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    bar: "bg-amber-500",
    card: "border-amber-200/80",
  },
  green: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    bar: "bg-emerald-500",
    card: "border-emerald-200/80",
  },
};

export default function GapReport({ onExplainTopic, onBuildPlan }) {
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReport() {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/gap-report");
      setTopics(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, []);

  const weakCount = topics.filter((t) => t.status === "Weak").length;
  const mediumCount = topics.filter((t) => t.status === "Medium").length;
  const strongCount = topics.filter((t) => t.status === "Strong").length;
  const overallAccuracy = topics.length
    ? Math.round(topics.reduce((acc, t) => acc + t.accuracy_pct, 0) / topics.length)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Diagnostic Gap Report</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Topics ordered by urgency using{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              Priority = (1 - Accuracy) × Exam Weightage
            </code>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadReport}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          {onBuildPlan && topics.length > 0 && (
            <button
              onClick={onBuildPlan}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition"
            >
              Build Revision Plan
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      {topics.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Avg Topic Mastery</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{overallAccuracy}%</p>
          </div>
          <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-red-700">Weak (&lt;50%)</p>
            <p className="text-2xl font-bold text-red-900 mt-1">{weakCount}</p>
          </div>
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-amber-700">Medium (50–79%)</p>
            <p className="text-2xl font-bold text-amber-900 mt-1">{mediumCount}</p>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-emerald-700">Strong (&ge;80%)</p>
            <p className="text-2xl font-bold text-emerald-900 mt-1">{strongCount}</p>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Analyzing diagnostic gaps...</p>
      ) : topics.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 shadow-sm">
          No diagnostic data yet. Upload your syllabus, extract topics, and complete a quiz first.
        </div>
      ) : (
        <div className="space-y-4">
          {topics.map((t) => {
            const style = STYLES[t.badge_color] || STYLES.yellow;
            return (
              <div key={t.topic_id} className={`bg-white border rounded-2xl p-5 shadow-sm ${style.card}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`px-3 py-0.5 text-xs font-bold rounded-full border ${style.badge}`}>
                      {t.status}
                    </span>
                    <h3 className="font-bold text-slate-900 text-base">{t.topic_name}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                      Score: <strong>{t.correct}/{t.total}</strong> ({t.accuracy_pct}%)
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                      Exam Freq: <strong>{t.exam_frequency}</strong>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold">
                      Priority: {t.priority_score}
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
                  <div className={`h-full rounded-full ${style.bar}`} style={{ width: `${t.accuracy_pct}%` }} />
                </div>

                <div className="mt-3.5 flex items-start gap-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-xl p-3.5">
                  <AlertTriangle className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                  <p>{t.diagnostic_reason}</p>
                </div>

                <div className="mt-3.5 flex justify-end">
                  <button
                    onClick={() => onExplainTopic(t.topic_name)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700 transition"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    Explain This Topic (Grounded Tutor)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
