import { useEffect, useState } from "react";
import { CalendarClock, RotateCcw, Sparkles } from "lucide-react";
import { apiRequest } from "../api";

const TIER_BADGES = {
  Weak: "bg-red-50 text-red-700 border-red-200",
  Medium: "bg-amber-50 text-amber-800 border-amber-200",
  Strong: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export default function RevisionPlan({ onRetakeQuiz }) {
  const [daysLeft, setDaysLeft] = useState(5);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/revision-plan/latest")
      .then((data) => {
        if (data?.schedule?.length) setPlan(data);
      })
      .catch(() => {});
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/api/revision-plan", {
        method: "POST",
        body: JSON.stringify({
          days_left: Number(daysLeft),
          hours_per_day: Number(hoursPerDay),
        }),
      });
      setPlan(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Adaptive Revision Plan</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Prioritized daily schedule based on your Gap Report. Retake a quiz anytime to dynamically shrink mastered topics.
          </p>
        </div>
        {onRetakeQuiz && (
          <button
            onClick={onRetakeQuiz}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <RotateCcw className="w-4 h-4" />
            Re-test to Update Plan
          </button>
        )}
      </div>

      {error && <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm grid grid-cols-2 sm:flex sm:flex-wrap gap-3 sm:gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Days Until Exam
          </label>
          <input
            type="number"
            min={1}
            max={90}
            value={daysLeft}
            onChange={(e) => setDaysLeft(e.target.value)}
            className="w-full sm:w-36 px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Hours Per Day
          </label>
          <input
            type="number"
            min={1}
            max={16}
            value={hoursPerDay}
            onChange={(e) => setHoursPerDay(e.target.value)}
            className="w-full sm:w-36 px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          {busy ? "Building Schedule..." : "Generate Adaptive Plan"}
        </button>
      </form>

      {!plan?.schedule?.length ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 shadow-sm">
          Enter your available days and study hours above, then click <strong>Generate Adaptive Plan</strong>.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {plan.schedule.map((day) => {
            const dayHours = day.tasks.reduce((sum, t) => sum + Number(t.duration_hours || 0), 0);
            return (
              <div key={day.day} className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-3.5 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-indigo-600" />
                    <h3 className="font-bold text-slate-900 text-sm">
                      Day {day.day}: {day.title}
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-slate-500">{dayHours}h total</span>
                </div>
                <ul className="space-y-2.5">
                  {day.tasks.map((task, idx) => (
                    <li key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{task.topic}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-mono text-slate-600">{task.duration_hours}h</span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold ${
                              TIER_BADGES[task.priority_tier] || "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            {task.priority_tier}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{task.focus}</p>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
