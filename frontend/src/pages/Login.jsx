import { useState } from "react";
import { Activity, BookOpenCheck, CalendarClock, FileSearch, LogIn } from "lucide-react";
import { apiRequest, saveUser } from "../api";

const HIGHLIGHTS = [
  {
    icon: FileSearch,
    title: "Source-Cited Study Questions",
    desc: "Every quiz question and explanation cites your exact uploaded file and page.",
  },
  {
    icon: Activity,
    title: "Medical-Style Gap Diagnosis",
    desc: "Automatically sorts syllabus topics into Weak, Medium, and Strong tiers.",
  },
  {
    icon: CalendarClock,
    title: "Adaptive Revision Timetable",
    desc: "Prioritizes weak, high-weightage topics and updates as your scores improve.",
  },
];

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("student@demo.com");
  const [password, setPassword] = useState("demo123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitCredentials(targetEmail, targetPassword) {
    setError("");
    setLoading(true);
    try {
      const user = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      saveUser(user);
      onLogin(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitCredentials(email, password);
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-50 via-slate-50 to-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid md:grid-cols-2 bg-white border border-slate-200/90 rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-700 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2.5 rounded-xl bg-white/15 backdrop-blur">
                <BookOpenCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">GapFinder AI</h1>
                <p className="text-xs text-indigo-100">AI-Powered Diagnostic Study Assistant</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold leading-snug mb-3">
              Find what you don’t know before exam day.
            </h2>
            <p className="text-sm text-indigo-100/90 leading-relaxed mb-6">
              Upload your syllabus, notes, and past papers. GapFinder AI diagnoses knowledge gaps and builds a time-bound study plan.
            </p>

            <div className="space-y-4">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-white/10 shrink-0">
                      <Icon className="w-4 h-4 text-indigo-100" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{item.title}</p>
                      <p className="text-xs text-indigo-100/80 leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-8 text-[11px] text-indigo-200/80">
            Personalized Diagnosis · Source-Cited Explanations
          </p>
        </div>

        <div className="p-8 flex flex-col justify-center">
          <h2 className="text-xl font-bold text-slate-900 mb-1">Welcome back</h2>
          <p className="text-sm text-slate-500 mb-6">Sign in to access your study workspace and saved progress.</p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm transition disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <p className="font-semibold text-slate-800 mb-1">Evaluator Demo Credentials (Pre-filled)</p>
            <p>
              Email: <code className="font-mono text-indigo-700">student@demo.com</code> · Password:{" "}
              <code className="font-mono text-indigo-700">demo123</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
