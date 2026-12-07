import json
import os
import shutil
import uuid
from contextlib import asynccontextmanager
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

from database import BASE_DIR, Document, RevisionPlan, SessionLocal, Topic, User, get_db, init_db
from diagnostic import (
    build_gap_report,
    evaluate_quiz_answers,
    extract_and_store_topic_map,
    generate_adaptive_revision_plan,
    generate_diagnostic_quiz,
    get_progress_history,
)
from ingestion import (
    VALID_DOC_TYPES,
    delete_document_chunks,
    extract_chunks_with_metadata,
    index_chunks_in_vector_store,
)
from models import (
    DocumentOut,
    ExplainTopicRequest,
    ExplainTopicResponse,
    GapReportTopic,
    LoginRequest,
    LoginResponse,
    QuizEvaluationOut,
    QuizGenerateRequest,
    QuizQuestionOut,
    QuizSubmitRequest,
    RevisionPlanRequest,
    TopicOut,
)
from rag_engine import generate_grounded_explanation, retrieve_topic_context
from seed_demo import hash_password, seed_demo_user

UPLOAD_DIR = os.getenv("UPLOAD_DIR", os.path.join(BASE_DIR, "storage", "uploads"))
os.makedirs(UPLOAD_DIR, exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_demo_user(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="GapFinder AI — Diagnostic Study Assistant",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_current_user(
    x_user_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Missing X-User-Id header. Please log in.")
    try:
        uid = int(x_user_id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid X-User-Id header.") from exc

    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")
    return user


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": "GapFinder AI"}


@app.get("/api/architecture/rag-info")
def rag_architecture_info():
    """Explicitly documents where retrieval vs. generation occur and how they stay separated."""
    return {
        "retrieval_stage": {
            "module": "backend/rag_engine.py -> retrieve_topic_context()",
            "behavior": "Deterministic vector search against ChromaDB filtered by user_id and doc_type. No LLM calls occur here.",
        },
        "generation_stage": {
            "module": "backend/rag_engine.py -> generate_grounded_json() / generate_grounded_explanation()",
            "behavior": "Receives only Stage 1 retrieved chunks and citation metadata; constrained via prompt to avoid outside knowledge and emit exact citations.",
        },
    }


@app.post("/api/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or user.password_hash != hash_password(payload.password):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return LoginResponse(
        user_id=user.id,
        email=user.email,
        name=user.name,
        token=f"demo-session-{user.id}",
    )


@app.post("/api/documents/upload", response_model=DocumentOut)
async def upload_document(
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if doc_type not in VALID_DOC_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"doc_type must be one of {sorted(VALID_DOC_TYPES)}",
        )

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in {".pdf", ".txt", ".md"}:
        raise HTTPException(status_code=400, detail="Only .pdf, .txt, and .md files are supported.")

    safe_name = f"{user.id}_{uuid.uuid4().hex[:8]}_{os.path.basename(file.filename)}"
    dest_path = os.path.join(UPLOAD_DIR, safe_name)
    with open(dest_path, "wb") as out_f:
        shutil.copyfileobj(file.file, out_f)

    chunks, page_count = extract_chunks_with_metadata(
        file_path=dest_path,
        filename=file.filename,
        doc_type=doc_type,
        user_id=user.id,
    )
    chunk_count = index_chunks_in_vector_store(chunks)

    doc_row = Document(
        user_id=user.id,
        filename=file.filename,
        doc_type=doc_type,
        file_path=dest_path,
        page_count=page_count,
        chunk_count=chunk_count,
    )
    db.add(doc_row)
    db.commit()
    db.refresh(doc_row)

    return DocumentOut(
        id=doc_row.id,
        filename=doc_row.filename,
        doc_type=doc_row.doc_type,
        page_count=doc_row.page_count,
        chunk_count=doc_row.chunk_count,
    )


@app.post("/api/documents/load-sample", response_model=List[DocumentOut])
def load_sample_documents(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Convenience endpoint so evaluators can load sample syllabus, notes, and past papers in one click."""
    sample_dir = os.path.join(BASE_DIR, "sample_data")
    sample_files = [
        ("syllabus.txt", "syllabus"),
        ("study_notes.txt", "notes"),
        ("past_paper.txt", "past_paper"),
    ]
    existing_names = {
        d.filename
        for d in db.query(Document).filter(Document.user_id == user.id).all()
    }
    created: List[DocumentOut] = []
    for fname, doc_type in sample_files:
        if fname in existing_names:
            continue
        src_path = os.path.join(sample_dir, fname)
        if not os.path.exists(src_path):
            continue
        dest_path = os.path.join(UPLOAD_DIR, f"{user.id}_sample_{fname}")
        shutil.copyfile(src_path, dest_path)
        chunks, page_count = extract_chunks_with_metadata(
            file_path=dest_path,
            filename=fname,
            doc_type=doc_type,
            user_id=user.id,
        )
        chunk_count = index_chunks_in_vector_store(chunks)
        row = Document(
            user_id=user.id,
            filename=fname,
            doc_type=doc_type,
            file_path=dest_path,
            page_count=page_count,
            chunk_count=chunk_count,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        created.append(
            DocumentOut(
                id=row.id,
                filename=row.filename,
                doc_type=row.doc_type,
                page_count=row.page_count,
                chunk_count=row.chunk_count,
            )
        )
    return created


@app.get("/api/documents", response_model=List[DocumentOut])
def list_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = (
        db.query(Document)
        .filter(Document.user_id == user.id)
        .order_by(Document.uploaded_at.desc())
        .all()
    )
    return [
        DocumentOut(
            id=d.id,
            filename=d.filename,
            doc_type=d.doc_type,
            page_count=d.page_count,
            chunk_count=d.chunk_count,
        )
        for d in docs
    ]


@app.delete("/api/documents/{doc_id}")
def delete_document(
    doc_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.user_id == user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    delete_document_chunks(user.id, doc.filename, doc.doc_type)
    if doc.file_path and os.path.exists(doc.file_path):
        os.remove(doc.file_path)

    db.delete(doc)
    db.commit()
    return {"deleted": True, "id": doc_id}


@app.post("/api/topics/extract", response_model=List[TopicOut])
def extract_topics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        topics = extract_and_store_topic_map(db, user.id)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return [
        TopicOut(
            id=t.id,
            name=t.name,
            subtopics=json.loads(t.subtopics_json or "[]"),
            past_paper_frequency=t.past_paper_frequency,
        )
        for t in topics
    ]


@app.get("/api/topics", response_model=List[TopicOut])
def list_topics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    topics = db.query(Topic).filter(Topic.user_id == user.id).all()
    return [
        TopicOut(
            id=t.id,
            name=t.name,
            subtopics=json.loads(t.subtopics_json or "[]"),
            past_paper_frequency=t.past_paper_frequency,
        )
        for t in topics
    ]


@app.post("/api/quiz/generate", response_model=List[QuizQuestionOut])
def generate_quiz(
    payload: QuizGenerateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        attempts = generate_diagnostic_quiz(
            db=db,
            user_id=user.id,
            topic_id=payload.topic_id,
            questions_per_topic=payload.questions_per_topic,
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return [
        QuizQuestionOut(
            attempt_id=a.id,
            topic_id=a.topic_id,
            topic_name=a.topic.name,
            question=a.question,
            options=json.loads(a.options_json or "[]"),
            citation=a.citation,
        )
        for a in attempts
    ]


@app.post("/api/quiz/submit", response_model=List[QuizEvaluationOut])
def submit_quiz(
    payload: QuizSubmitRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    results = evaluate_quiz_answers(
        db=db,
        user_id=user.id,
        answers=[a.model_dump() for a in payload.answers],
    )
    return [QuizEvaluationOut(**r) for r in results]


@app.get("/api/gap-report", response_model=List[GapReportTopic])
def get_gap_report(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [GapReportTopic(**item) for item in build_gap_report(db, user.id)]


@app.post("/api/revision-plan")
def create_revision_plan(
    payload: RevisionPlanRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return generate_adaptive_revision_plan(
            db=db,
            user_id=user.id,
            days_left=payload.days_left,
            hours_per_day=payload.hours_per_day,
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/revision-plan/latest")
def get_latest_revision_plan(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    latest = (
        db.query(RevisionPlan)
        .filter(RevisionPlan.user_id == user.id)
        .order_by(RevisionPlan.created_at.desc())
        .first()
    )
    if not latest:
        return {"days_left": None, "hours_per_day": None, "schedule": []}
    return json.loads(latest.plan_json)


@app.post("/api/chat/explain", response_model=ExplainTopicResponse)
def explain_topic(
    payload: ExplainTopicRequest,
    user: User = Depends(get_current_user),
):
    try:
        # STAGE 1: RETRIEVAL ONLY
        retrieved = retrieve_topic_context(
            user_id=user.id,
            topic_name=f"{payload.topic_name}: {payload.question}",
            doc_type="notes",
            top_k=4,
        )
        # STAGE 2: GROUNDED GENERATION
        answer = generate_grounded_explanation(
            topic_name=payload.topic_name,
            question=payload.question,
            retrieved_blocks=retrieved,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return ExplainTopicResponse(
        answer=answer,
        citations=[b["citation"] for b in retrieved],
        retrieved_chunks=retrieved,
    )


@app.get("/api/progress")
def progress_dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"attempts": get_progress_history(db, user.id)}
