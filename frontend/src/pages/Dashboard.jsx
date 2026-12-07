import { useEffect, useState } from "react";
import { TrendingUp } from "lucide-react";
import { apiRequest } from "../api";

export default function Dashboard() {
  const [attempts, setAttempts] = useState([]);

  useEffect(() => {
    apiRequest("/api/progress")
      .then((prog) => setAttempts(prog.attempts || []))
      .catch(() => {});
  }, []);

  const delta =
    attempts.length >= 2
      ? Math.round(attempts[attempts.length - 1].accuracy_pct - attempts[0].accuracy_pct)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Progress Dashboard</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Track your quiz score improvements across attempts.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-900">Score History Across Attempts</h3>
          </div>
          {delta !== null && (
            <span
              className={`text-xs font-semibold px-3 py-1 rounded-full ${
                delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
              }`}
            >
              {delta >= 0 ? `+${delta}%` : `${delta}%`} since Attempt #1
            </span>
          )}
        </div>

        {attempts.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Complete at least one diagnostic quiz to visualize score progression.
          </p>
        ) : (
          <div className="space-y-4">
            {attempts.map((a) => (
              <div key={a.attempt_number} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="font-bold text-slate-900">Attempt #{a.attempt_number}</span>
                  <span className="font-bold text-indigo-700">
                    {a.accuracy_pct}% ({a.correct}/{a.total})
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-3">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all"
                    style={{ width: `${a.accuracy_pct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {a.topic_breakdown.map((tb) => (
                    <span
                      key={tb.topic}
                      className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
                    >
                      {tb.topic}: <strong>{tb.accuracy_pct}%</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
