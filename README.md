# GapFinder AI — Diagnostic Study Assistant

A full-stack, AI-powered diagnostic study application built with **FastAPI**, **SQLite (SQLAlchemy)**, **ChromaDB**, **PyMuPDF**, **Google Gemini API (`google-genai`)**, and **React + Tailwind CSS**.

Instead of acting as a passive Q&A chatbot, GapFinder AI works like a study doctor:
`Upload Materials → Extract Topic Map & Exam Weightage → Grounded Quiz → Gap Report → Adaptive Revision Plan → Re-test & Progress Tracking`

---

## How Retrieval & Generation Are Kept Separate

1. **Stage 1 — Retrieval Only (`backend/rag_engine.py` → `retrieve_topic_context`)**
   - Runs deterministic vector search in ChromaDB filtered by `user_id` and `doc_type` (`syllabus`, `notes`, `past_paper`).
   - Returns top matching chunks with `filename` and `page` metadata. **No LLM calls happen here.**
2. **Stage 2 — Grounded Generation (`backend/rag_engine.py` → `generate_grounded_json` / `generate_grounded_explanation`)**
   - Receives **only** Stage 1 retrieved text chunks and citation metadata.
   - Constrained by prompt rules to rely solely on provided excerpts and cite exact sources (`filename, Page N`).

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- **Google Gemini API Key** (for topic extraction, grounded quiz generation, adaptive revision plans, and grounded tutor chat)

---

## Quick Setup & Run

### 1. Configure Environment Variables
From the project root (`diagnostic-study-ai/`), copy `.env.example` to `.env` and add your Gemini API key:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional automatic fallback if Gemini hits 503/429
OLLAMA_API_KEY=your_optional_ollama_api_key
OLLAMA_BASE_URL=https://ollama.com/api
OLLAMA_MODEL=gemma4:31b
```

---

### 2. Start the Backend (FastAPI)

**Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
cd backend
uvicorn main:app --reload --port 8000
```

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r backend/requirements.txt
cd backend
uvicorn main:app --reload --port 8000
```

Backend API runs at `http://localhost:8000` (health check: `GET /api/health`).

---

### 3. Start the Frontend (React + Vite)
Open a second terminal in `diagnostic-study-ai/frontend`:

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Testing & Demo Credentials

- **Email:** `student@demo.com`
- **Password:** `demo123`

1. Sign in with the pre-filled demo account.
2. On **1. Upload & Map**, click **Load Sample CS Course** (or upload your own Syllabus, Study Notes, and Past Paper PDFs/TXT files), then click **Extract Topic Map**.
3. On **2. Diagnostic Quiz**, click **Generate Diagnostic Quiz**, answer the cited MCQs, and submit.
4. On **3. Gap Report**, inspect **Weak** (`<50%`), **Medium** (`50–79%`), and **Strong** (`>=80%`) topics ranked by `(1 - Accuracy) × Exam Weightage`, or open **Explain this topic** for the grounded tutor sidebar.
5. On **4. Revision Plan**, enter days left and hours/day to generate a prioritized schedule, then re-test on **5. Progress** to track score improvements.
