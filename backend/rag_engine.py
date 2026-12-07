import json
import os
import re
import time
from typing import Any, Dict, List, Optional

import chromadb
import requests
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_CHROMA_PATH = os.path.join(BASE_DIR, "storage", "chroma_db")

_chroma_client: Optional[chromadb.PersistentClient] = None


def get_chroma_collection():
    global _chroma_client
    if _chroma_client is None:
        chroma_path = os.getenv("CHROMA_PATH", DEFAULT_CHROMA_PATH)
        os.makedirs(chroma_path, exist_ok=True)
        _chroma_client = chromadb.PersistentClient(path=chroma_path)
    return _chroma_client.get_or_create_collection(name="student_materials")


def get_gemini_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise RuntimeError(
            "GEMINI_API_KEY is not configured. Add a valid key in .env to run AI generation."
        )
    return genai.Client(api_key=api_key)


def _has_ollama_fallback() -> bool:
    api_key = os.getenv("OLLAMA_API_KEY", "").strip()
    base_url = os.getenv("OLLAMA_BASE_URL", "https://ollama.com/api").strip()
    # Allow either Ollama Cloud (with OLLAMA_API_KEY) or a local Ollama server
    return bool(api_key) or base_url.startswith("http://localhost") or base_url.startswith("http://127.0.0.1")


def _clean_json_text(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _call_ollama_fallback(prompt: str, expect_json: bool = False) -> str:
    """Fallback to Ollama Cloud (or local Ollama) when Gemini is unavailable."""
    base_url = os.getenv("OLLAMA_BASE_URL", "https://ollama.com/api").rstrip("/")
    model_name = os.getenv("OLLAMA_MODEL", "gemma4:31b").strip()
    api_key = os.getenv("OLLAMA_API_KEY", "").strip()

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload: Dict[str, Any] = {
        "model": model_name,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "options": {"temperature": 0.2},
    }
    if expect_json:
        payload["format"] = "json"

    resp = requests.post(f"{base_url}/chat", headers=headers, json=payload, timeout=90)
    if resp.status_code != 200:
        raise RuntimeError(f"Ollama fallback error ({resp.status_code}): {resp.text[:300]}")

    data = resp.json()
    return data["message"]["content"]


# =============================================================================
# STAGE 1: RETRIEVAL ONLY (Deterministic vector search; zero LLM generation)
# =============================================================================
def retrieve_topic_context(
    user_id: int,
    topic_name: str,
    doc_type: str = "notes",
    top_k: int = 4,
) -> List[Dict[str, Any]]:
    """
    Retrieve the top-k matching chunks for a user and document type.
    Strictly separated from generation so the LLM only sees verified excerpts.
    """
    collection = get_chroma_collection()
    where_filter = {
        "$and": [
            {"user_id": {"$eq": user_id}},
            {"doc_type": {"$eq": doc_type}},
        ]
    }
    results = collection.query(
        query_texts=[topic_name],
        n_results=top_k,
        where=where_filter,
    )

    docs = results.get("documents", [[]])[0]
    metas = results.get("metadatas", [[]])[0]
    distances = results.get("distances", [[]])[0] if results.get("distances") else [None] * len(docs)

    retrieved_blocks: List[Dict[str, Any]] = []
    for doc, meta, dist in zip(docs, metas, distances):
        retrieved_blocks.append(
            {
                "content": doc,
                "filename": meta["filename"],
                "page": meta["page"],
                "citation": f"{meta['filename']}, Page {meta['page']}",
                "distance": dist,
            }
        )
    return retrieved_blocks


def get_all_chunks_by_doc_type(user_id: int, doc_type: str) -> List[Dict[str, Any]]:
    """Fetch all stored chunks of a given doc_type (e.g., syllabus or past_paper) for a user."""
    collection = get_chroma_collection()
    where_filter = {
        "$and": [
            {"user_id": {"$eq": user_id}},
            {"doc_type": {"$eq": doc_type}},
        ]
    }
    results = collection.get(where=where_filter)
    docs = results.get("documents", [])
    metas = results.get("metadatas", [])
    return [
        {
            "content": doc,
            "filename": meta["filename"],
            "page": meta["page"],
            "citation": f"{meta['filename']}, Page {meta['page']}",
        }
        for doc, meta in zip(docs, metas)
    ]


def _call_gemini_models(fn_for_model):
    """Try primary Gemini model with short retries, then secondary Gemini model on 429/503."""
    primary = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    candidates = [primary] + ([m for m in ("gemini-3.5-flash", "gemini-3.5-flash-lite") if m != primary])
    last_exc = None
    for model_name in candidates:
        for attempt in range(2):
            try:
                return fn_for_model(model_name)
            except genai_errors.APIError as exc:
                last_exc = exc
                if exc.code in (429, 503):
                    if attempt == 0:
                        time.sleep(1.5)
                        continue
                    break  # try next Gemini model candidate
                raise RuntimeError(f"Gemini API error ({exc.code}): {exc.message}") from exc
    raise RuntimeError(f"Gemini API error ({getattr(last_exc, 'code', 'unknown')}): {last_exc}")


# =============================================================================
# STAGE 2: GROUNDED GENERATION (Strictly consumes Stage 1 retrieved blocks)
# =============================================================================
def generate_grounded_json(prompt: str, response_schema: Any = None) -> Any:
    """Execute constrained LLM generation returning structured JSON (Gemini primary, Ollama fallback)."""
    config_kwargs: Dict[str, Any] = {
        "response_mime_type": "application/json",
        "temperature": 0.2,
    }
    if response_schema is not None:
        config_kwargs["response_schema"] = response_schema

    try:
        client = get_gemini_client()
        response = _call_gemini_models(
            lambda m: client.models.generate_content(
                model=m,
                contents=prompt,
                config=types.GenerateContentConfig(**config_kwargs),
            )
        )
        return json.loads(_clean_json_text(response.text))
    except RuntimeError as gemini_err:
        if not _has_ollama_fallback():
            raise
        schema_hint = ""
        if response_schema is not None:
            schema_hint = f"\nReturn ONLY valid JSON matching schema: {json.dumps(response_schema.model_json_schema())}"
        raw = _call_ollama_fallback(f"{prompt}{schema_hint}", expect_json=True)
        try:
            return json.loads(_clean_json_text(raw))
        except json.JSONDecodeError as json_err:
            raise RuntimeError(
                f"Gemini failed ({gemini_err}); Ollama fallback returned invalid JSON."
            ) from json_err


def generate_grounded_explanation(topic_name: str, question: str, retrieved_blocks: List[Dict[str, Any]]) -> str:
    """
    Answer a student's 'Explain this topic' query using ONLY Stage 1 retrieved context
    (Gemini primary, Ollama fallback).
    """
    if not retrieved_blocks:
        return (
            f"Your uploaded study materials do not contain notes covering '{topic_name}'. "
            "Please upload relevant textbook chapters or notes first."
        )

    context_str = "\n\n".join(
        [f"[Source: {b['citation']}]\n{b['content']}" for b in retrieved_blocks]
    )
    prompt = f"""You are a strictly grounded diagnostic study tutor.
Topic: {topic_name}
Student Question: {question}

STRICT RULES:
1. Use ONLY the provided Context below. Do not rely on outside internet or general knowledge.
2. If the answer is not in the Context, explicitly state that the uploaded material does not cover it.
3. Cite the exact source string (e.g., [Source: filename, Page N]) inline for every key claim.

Context:
{context_str}
"""
    try:
        client = get_gemini_client()
        response = _call_gemini_models(
            lambda m: client.models.generate_content(
                model=m,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.2),
            )
        )
        return response.text
    except RuntimeError:
        if not _has_ollama_fallback():
            raise
        return _call_ollama_fallback(prompt, expect_json=False)
