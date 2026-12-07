import os
import uuid
import pymupdf as fitz
from typing import List, Dict, Any

from rag_engine import get_chroma_collection


VALID_DOC_TYPES = {"syllabus", "notes", "past_paper"}


def extract_chunks_with_metadata(
    file_path: str,
    filename: str,
    doc_type: str,
    user_id: int,
) -> tuple[list[dict[str, Any]], int]:
    """
    Extract text page-by-page from PDF or plain text files and split into
    overlapping ~600-character chunks with exact citation metadata.
    """
    if doc_type not in VALID_DOC_TYPES:
        raise ValueError(f"Invalid doc_type '{doc_type}'. Must be one of {VALID_DOC_TYPES}.")

    ext = os.path.splitext(filename)[1].lower()
    pages: List[str] = []

    if ext == ".pdf":
        doc = fitz.open(file_path)
        for page_num in range(len(doc)):
            pages.append(doc[page_num].get_text("text").strip())
        doc.close()
    else:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            raw_text = f.read().strip()
        if "--- Page Break ---" in raw_text:
            pages = [p.strip() for p in raw_text.split("--- Page Break ---") if p.strip()]
        else:
            page_size = 1500
            pages = [
                raw_text[i : i + page_size]
                for i in range(0, len(raw_text), page_size)
            ] or [""]

    chunks: List[Dict[str, Any]] = []
    step = 500
    chunk_len = 600

    for page_idx, text in enumerate(pages):
        if not text:
            continue
        for i in range(0, len(text), step):
            chunk_text = text[i : i + chunk_len].strip()
            if not chunk_text:
                continue
            chunks.append(
                {
                    "id": f"u{user_id}_{doc_type}_{uuid.uuid4().hex[:12]}",
                    "text": chunk_text,
                    "metadata": {
                        "user_id": user_id,
                        "filename": filename,
                        "doc_type": doc_type,
                        "page": page_idx + 1,
                    },
                }
            )

    return chunks, len(pages)


def index_chunks_in_vector_store(chunks: List[Dict[str, Any]]) -> int:
    """Persist extracted chunks and citation metadata into ChromaDB."""
    if not chunks:
        return 0

    collection = get_chroma_collection()
    collection.add(
        ids=[c["id"] for c in chunks],
        documents=[c["text"] for c in chunks],
        metadatas=[c["metadata"] for c in chunks],
    )
    return len(chunks)


def delete_document_chunks(user_id: int, filename: str, doc_type: str) -> None:
    """Remove all vector chunks belonging to a deleted document."""
    collection = get_chroma_collection()
    collection.delete(
        where={
            "$and": [
                {"user_id": {"$eq": user_id}},
                {"filename": {"$eq": filename}},
                {"doc_type": {"$eq": doc_type}},
            ]
        }
    )
