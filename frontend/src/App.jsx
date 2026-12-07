import { useState } from "react";
import {
  Activity,
  BookOpenCheck,
  CalendarClock,
  ClipboardCheck,
  LogOut,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { clearUser, getSavedUser } from "./api";
import TopicChat from "./components/TopicChat";
import Dashboard from "./pages/Dashboard";
import GapReport from "./pages/GapReport";
import Login from "./pages/Login";
import Quiz from "./pages/Quiz";
import RevisionPlan from "./pages/RevisionPlan";
import Upload from "./pages/Upload";

const TABS = [
  { id: "upload", label: "Upload & Map", step: 1, icon: UploadCloud },
  { id: "quiz", label: "Diagnostic Quiz", step: 2, icon: ClipboardCheck },
  { id: "gap", label: "Gap Report", step: 3, icon: Activity },
  { id: "plan", label: "Revision Plan", step: 4, icon: CalendarClock },
  { id: "dashboard", label: "Progress", step: 5, icon: TrendingUp },
];

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [activeTab, setActiveTab] = useState("upload");
  const [chatTopic, setChatTopic] = useState(null);

  if (!user) {
    return <Login onLogin={setUser} />;
  }

  function handleLogout() {
    clearUser();
    setUser(null);
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-b from-slate-50 to-slate-100/70 flex flex-col">
      <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-slate-900 text-base tracking-tight">GapFinder AI</h1>
                <span className="hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                  Study Doctor
                </span>
              </div>
              <p className="text-xs text-slate-500">Diagnostic Study & Adaptive Revision Assistant</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-xs text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="font-medium">{user.email}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>

        <nav className="max-w-6xl mx-auto px-3 sm:px-6 pb-2.5 flex flex-wrap gap-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                    isActive ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                  }`}
                >
                  {tab.step}
                </span>
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full min-w-0 mx-auto px-3 sm:px-6 py-5 sm:py-7">
        {activeTab === "upload" && <Upload onNextStep={() => setActiveTab("quiz")} />}
        {activeTab === "quiz" && <Quiz onViewGapReport={() => setActiveTab("gap")} />}
        {activeTab === "gap" && (
          <GapReport
            onExplainTopic={(topic) => setChatTopic(topic)}
            onBuildPlan={() => setActiveTab("plan")}
          />
        )}
        {activeTab === "plan" && <RevisionPlan onRetakeQuiz={() => setActiveTab("quiz")} />}
        {activeTab === "dashboard" && <Dashboard />}
      </main>

      {chatTopic && <TopicChat topicName={chatTopic} onClose={() => setChatTopic(null)} />}
    </div>
  );
}
