import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, FileText, Layers, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { apiRequest } from "../api";

const DOC_TYPES = [
  { value: "syllabus", label: "Syllabus", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  { value: "notes", label: "Study Notes", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { value: "past_paper", label: "Past Paper", badge: "bg-amber-50 text-amber-800 border-amber-200" },
];

export default function Upload({ onNextStep }) {
  const [docType, setDocType] = useState("syllabus");
  const [file, setFile] = useState(null);
  const [docs, setDocs] = useState([]);
  const [topics, setTopics] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    try {
      const [docList, topicList] = await Promise.all([
        apiRequest("/api/documents"),
        apiRequest("/api/topics"),
      ]);
      setDocs(docList);
      setTopics(topicList);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setError("");
    setBusy("upload");
    try {
      const form = new FormData();
      form.append("doc_type", docType);
      form.append("file", file);
      await apiRequest("/api/documents/upload", { method: "POST", body: form });
      setFile(null);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function handleLoadSample() {
    setError("");
    setBusy("sample");
    try {
      await apiRequest("/api/documents/load-sample", { method: "POST" });
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function handleDelete(docId) {
    setError("");
    setBusy(`delete-${docId}`);
    try {
      await apiRequest(`/api/documents/${docId}`, { method: "DELETE" });
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function handleExtractTopics() {
    setError("");
    setBusy("extract");
    try {
      const extracted = await apiRequest("/api/topics/extract", { method: "POST" });
      setTopics(extracted);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  const badgeFor = (type) => DOC_TYPES.find((d) => d.value === type)?.badge || "bg-slate-100 text-slate-700";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Upload Materials & Map Syllabus</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload PDFs or text files with page tracking, then extract topics and past-paper frequency.
          </p>
        </div>
        <button
          onClick={handleLoadSample}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-sm font-semibold hover:bg-indigo-100 transition disabled:opacity-60"
        >
          <BookOpen className="w-4 h-4" />
          {busy === "sample" ? "Loading sample..." : "Load Sample CS Course"}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
            1. Select Document Category
          </label>
          <div className="flex flex-wrap gap-2">
            {DOC_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setDocType(t.value)}
                className={`px-4 py-2 rounded-xl text-sm font-medium border transition ${
                  docType === t.value
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <label className="min-w-0 w-full flex-1 flex items-center justify-between gap-3 px-4 py-3 border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl cursor-pointer bg-slate-50/70 transition">
            <div className="flex items-center gap-3 min-w-0">
              <UploadCloud className="w-5 h-5 text-indigo-600 shrink-0" />
              <span className="text-sm text-slate-700 truncate">
                {file ? file.name : "Choose a PDF or .txt / .md file to upload..."}
              </span>
            </div>
            <span className="text-xs font-semibold text-indigo-600 shrink-0">Browse</span>
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={!file || Boolean(busy)}
            className="w-full sm:w-auto flex items-center justify-center gap-2 py-3 px-5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm transition disabled:opacity-50"
          >
            <Layers className="w-4 h-4" />
            {busy === "upload" ? "Chunking & Indexing..." : "Upload & Index"}
          </button>
        </div>
      </form>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900">Uploaded Files ({docs.length})</h3>
          </div>
          {docs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No files uploaded yet. Upload your course files or click <strong>Load Sample CS Course</strong>.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {docs.map((d) => (
                <li key={d.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-800 truncate">{d.filename}</span>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 text-xs pl-6 sm:pl-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full border font-medium ${badgeFor(d.doc_type)}`}>
                        {d.doc_type}
                      </span>
                      <span className="text-slate-500 font-mono">{d.chunk_count} chunks</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(d.id)}
                      disabled={Boolean(busy)}
                      title="Delete file"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-bold text-slate-900">Syllabus Topic Map ({topics.length})</h3>
            <button
              onClick={handleExtractTopics}
              disabled={Boolean(busy) || docs.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {busy === "extract" ? "Extracting..." : "Extract Topic Map"}
            </button>
          </div>

          {topics.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 px-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              Click <strong>Extract Topic Map</strong> to parse syllabus units and match past-paper exam frequency.
            </p>
          ) : (
            <div className="space-y-3 flex-1 min-w-0">
              {topics.map((t) => (
                <div key={t.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 break-words">{t.name}</span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold shrink-0">
                      Exam freq: {t.past_paper_frequency}
                    </span>
                  </div>
                  {t.subtopics?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {t.subtopics.map((s, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 break-words max-w-full"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {onNextStep && (
                <button
                  onClick={onNextStep}
                  className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
                >
                  Continue to Diagnostic Quiz
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
