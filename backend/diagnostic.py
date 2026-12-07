import json
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from database import QuizAttempt, RevisionPlan, Topic
from models import SyllabusExtractionSchema
from rag_engine import (
    generate_grounded_json,
    get_all_chunks_by_doc_type,
    retrieve_topic_context,
)


def classify_topic_gap(correct: int, total: int, exam_frequency: int) -> Dict[str, Any]:
    """
    Convert quiz accuracy and past-paper frequency into Gap Report status
    and revision priority score.
    """
    accuracy = (correct / total) if total > 0 else 0.0

    if accuracy < 0.50:
        status = "Weak"
        color = "red"
    elif accuracy < 0.80:
        status = "Medium"
        color = "yellow"
    else:
        status = "Strong"
        color = "green"

    priority_score = round((1.0 - accuracy) * (1 + exam_frequency * 0.2), 2)

    return {
        "accuracy_pct": round(accuracy * 100, 1),
        "status": status,
        "badge_color": color,
        "priority_score": priority_score,
    }


def extract_and_store_topic_map(db: Session, user_id: int) -> List[Topic]:
    """
    1. Fetch syllabus chunks from vector store.
    2. Use structured LLM output to extract hierarchical Topics and Subtopics.
    3. Match past-paper chunks to syllabus topics to compute past_paper_frequency.
    """
    syllabus_chunks = get_all_chunks_by_doc_type(user_id, "syllabus")
    if not syllabus_chunks:
        raise ValueError("No syllabus document found. Please upload a syllabus first.")

    syllabus_text = "\n\n".join(
        [f"[{c['citation']}]\n{c['content']}" for c in syllabus_chunks]
    )
    prompt = f"""Extract a clean, hierarchical list of main syllabus topics and their subtopics
from the uploaded syllabus excerpts below.

Syllabus Content:
{syllabus_text}
"""
    extracted = generate_grounded_json(prompt, response_schema=SyllabusExtractionSchema)
    raw_topics = extracted.get("topics", [])

    # Match past-paper questions to syllabus topics using Chroma vector similarity
    past_paper_chunks = get_all_chunks_by_doc_type(user_id, "past_paper")
    topic_freq_map = {item["name"].strip(): 0 for item in raw_topics}

    if past_paper_chunks and raw_topics:
        # Extract individual questions from past papers, then match each to its closest topic
        pp_text = "\n\n".join(c["content"] for c in past_paper_chunks)
        q_prompt = f"""Extract each individual exam question from the past paper text below.
Return JSON: {{"questions": ["question 1...", "question 2..."]}}

Past Papers:
{pp_text}"""
        try:
            q_data = generate_grounded_json(q_prompt)
            questions = q_data.get("questions", []) if isinstance(q_data, dict) else []
        except Exception:
            questions = [line.strip() for line in pp_text.splitlines() if "?" in line]

        topic_names = list(topic_freq_map.keys())
        for q in questions:
            # Find which syllabus topic matches best via vector similarity over topic_names + subtopics
            best_topic = None
            best_score = -1
            q_lower = q.lower()
            for item in raw_topics:
                t_name = item["name"].strip()
                terms = [t_name.lower()] + [s.lower() for s in item.get("subtopics", [])]
                overlap = sum(1 for term in terms for word in term.split() if len(word) > 3 and word in q_lower)
                if overlap > best_score:
                    best_score = overlap
                    best_topic = t_name
            if best_topic and best_score > 0:
                topic_freq_map[best_topic] += 1

    # Clear previous topics for this user before saving refreshed map
    db.query(Topic).filter(Topic.user_id == user_id).delete()
    db.commit()

    saved_topics: List[Topic] = []
    for item in raw_topics:
        topic_name = item["name"].strip()
        subtopics = [s.strip() for s in item.get("subtopics", []) if s.strip()]
        topic_row = Topic(
            user_id=user_id,
            name=topic_name,
            subtopics_json=json.dumps(subtopics),
            past_paper_frequency=topic_freq_map.get(topic_name, 0),
        )
        db.add(topic_row)
        saved_topics.append(topic_row)

    db.commit()
    for t in saved_topics:
        db.refresh(t)
    return saved_topics


def generate_diagnostic_quiz(
    db: Session,
    user_id: int,
    topic_id: int | None = None,
    questions_per_topic: int = 2,
) -> List[QuizAttempt]:
    """
    Run Stage 1 retrieval per topic, then Stage 2 grounded MCQ generation.
    Stores unsubmitted QuizAttempt records for the current attempt round.
    """
    query = db.query(Topic).filter(Topic.user_id == user_id)
    if topic_id is not None:
        query = query.filter(Topic.id == topic_id)
    topics = query.all()
    if not topics:
        raise ValueError("No topics found. Extract the topic map from your syllabus first.")

    max_attempt = (
        db.query(QuizAttempt.attempt_number)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.attempt_number.desc())
        .first()
    )
    next_attempt_num = (max_attempt[0] + 1) if max_attempt else 1

    created_attempts: List[QuizAttempt] = []
    for topic in topics:
        # STAGE 1: RETRIEVAL ONLY
        retrieved_blocks = retrieve_topic_context(
            user_id=user_id,
            topic_name=topic.name,
            doc_type="notes",
            top_k=4,
        )
        if not retrieved_blocks:
            continue

        context_str = "\n\n".join(
            [f"[Source: {b['citation']}]\n{b['content']}" for b in retrieved_blocks]
        )

        # STAGE 2: GROUNDED GENERATION
        prompt = f"""You are a diagnostic exam generator. Create {questions_per_topic} multiple-choice questions on "{topic.name}".

STRICT RULES:
1. Base every question ONLY on the Context provided below. Do not use outside knowledge.
2. Include the exact citation string (e.g., "filename.pdf, Page N") for every question.
3. Return valid JSON as a list of objects, each with keys:
   "question", "options" (4 choices), "correct_answer" (exact string matching one option),
   "explanation", "citation".

Context:
{context_str}
"""
        generated_questions = generate_grounded_json(prompt)
        if isinstance(generated_questions, dict) and "questions" in generated_questions:
            generated_questions = generated_questions["questions"]

        for q in generated_questions[:questions_per_topic]:
            attempt = QuizAttempt(
                user_id=user_id,
                topic_id=topic.id,
                attempt_number=next_attempt_num,
                question=q["question"],
                options_json=json.dumps(q.get("options", [])),
                correct_answer=q["correct_answer"],
                citation=q.get("citation", retrieved_blocks[0]["citation"]),
                source_excerpt=retrieved_blocks[0]["content"],
                explanation=q.get("explanation", ""),
            )
            db.add(attempt)
            created_attempts.append(attempt)

    if not created_attempts:
        raise ValueError(
            "Could not generate quiz questions. Make sure Study Material (notes/textbook) files are uploaded."
        )

    db.commit()
    for a in created_attempts:
        db.refresh(a)
    return created_attempts


def evaluate_quiz_answers(db: Session, user_id: int, answers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Grade submitted answers and return grounded explanations with citations."""
    results: List[Dict[str, Any]] = []
    for item in answers:
        attempt = (
            db.query(QuizAttempt)
            .filter(QuizAttempt.id == item["attempt_id"], QuizAttempt.user_id == user_id)
            .first()
        )
        if not attempt:
            continue

        user_ans = item["user_answer"].strip()
        is_correct = user_ans.lower() == attempt.correct_answer.strip().lower()
        attempt.user_answer = user_ans
        attempt.is_correct = is_correct

        # Grounded explanation check via Stage 2 if explanation is empty
        if not attempt.explanation and attempt.source_excerpt:
            eval_prompt = f"""Grade and briefly explain why the student's answer is right or wrong using ONLY the source excerpt.
Question: {attempt.question}
Correct Answer: {attempt.correct_answer}
Student Answer: {user_ans}
Source ({attempt.citation}): {attempt.source_excerpt}
Return JSON: {{"explanation": "..."}}"""
            eval_data = generate_grounded_json(eval_prompt)
            attempt.explanation = eval_data.get("explanation", "")

        results.append(
            {
                "attempt_id": attempt.id,
                "topic_name": attempt.topic.name,
                "question": attempt.question,
                "user_answer": user_ans,
                "correct_answer": attempt.correct_answer,
                "is_correct": is_correct,
                "explanation": attempt.explanation or "",
                "citation": attempt.citation,
            }
        )

    db.commit()
    return results


def build_gap_report(db: Session, user_id: int) -> List[Dict[str, Any]]:
    """
    Aggregate answered quiz attempts per topic, classify Weak/Medium/Strong,
    and sort highest-priority (weakest + highest exam weightage) topics first.
    """
    topics = db.query(Topic).filter(Topic.user_id == user_id).all()
    report: List[Dict[str, Any]] = []

    for topic in topics:
        answered = (
            db.query(QuizAttempt)
            .filter(
                QuizAttempt.user_id == user_id,
                QuizAttempt.topic_id == topic.id,
                QuizAttempt.is_correct.isnot(None),
            )
            .all()
        )
        total = len(answered)
        correct = sum(1 for a in answered if a.is_correct)
        classified = classify_topic_gap(correct, total, topic.past_paper_frequency)

        missed = [a for a in answered if not a.is_correct]
        if total == 0:
            reason = (
                f"Not yet tested (appears {topic.past_paper_frequency} time(s) in past papers). "
                "Take a diagnostic quiz to establish baseline mastery."
            )
        elif not missed:
            reason = f"Answered {correct}/{total} correctly on {topic.name}."
        else:
            missed_questions = "; ".join(m.question for m in missed[:3])
            reason = (
                f"Missed {len(missed)}/{total} questions on {topic.name} "
                f"(including: {missed_questions})."
            )

        report.append(
            {
                "topic_id": topic.id,
                "topic_name": topic.name,
                "subtopics": json.loads(topic.subtopics_json or "[]"),
                "correct": correct,
                "total": total,
                "accuracy_pct": classified["accuracy_pct"],
                "exam_frequency": topic.past_paper_frequency,
                "status": classified["status"],
                "badge_color": classified["badge_color"],
                "priority_score": classified["priority_score"],
                "diagnostic_reason": reason,
            }
        )

    report.sort(key=lambda x: x["priority_score"], reverse=True)
    return report


def generate_adaptive_revision_plan(
    db: Session,
    user_id: int,
    days_left: int,
    hours_per_day: int,
) -> Dict[str, Any]:
    """
    Build and persist an adaptive day-by-day revision schedule prioritized by
    Priority = (1 - Accuracy) * Exam_Weightage.
    """
    gap_report = build_gap_report(db, user_id)
    if not gap_report:
        raise ValueError("No topics available to schedule. Upload a syllabus and extract topics first.")

    summary_lines = "\n".join(
        [
            f"- {g['topic_name']} | Status: {g['status']} | Accuracy: {g['accuracy_pct']}% "
            f"| Past Paper Freq: {g['exam_frequency']} | Priority Score: {g['priority_score']} "
            f"| Diagnosis: {g['diagnostic_reason']}"
            for g in gap_report
        ]
    )

    prompt = f"""Create an adaptive {days_left}-day revision plan for a student who has {hours_per_day} hours per day.
Prioritize Weak and high-priority-score topics first, and minimize or skip Strong mastered topics.

Topic Gap Report (sorted highest priority first):
{summary_lines}

Return valid JSON matching:
{{
  "days_left": {days_left},
  "hours_per_day": {hours_per_day},
  "schedule": [
    {{
      "day": 1,
      "title": "High-Priority Focus",
      "tasks": [
        {{
          "topic": "Topic Name",
          "duration_hours": 1.5,
          "focus": "Specific subtopics or errors to fix",
          "priority_tier": "Weak"
        }}
      ]
    }}
  ]
}}
"""
    plan_data = generate_grounded_json(prompt)
    plan_row = RevisionPlan(
        user_id=user_id,
        days_left=days_left,
        hours_per_day=hours_per_day,
        plan_json=json.dumps(plan_data),
    )
    db.add(plan_row)
    db.commit()
    return plan_data


def get_progress_history(db: Session, user_id: int) -> List[Dict[str, Any]]:
    """Aggregate attempt-over-attempt quiz scores for the progress dashboard."""
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id, QuizAttempt.is_correct.isnot(None))
        .order_by(QuizAttempt.attempt_number.asc(), QuizAttempt.created_at.asc())
        .all()
    )

    by_attempt: Dict[int, Dict[str, Any]] = {}
    for a in attempts:
        num = a.attempt_number
        if num not in by_attempt:
            by_attempt[num] = {"attempt_number": num, "correct": 0, "total": 0, "topics": {}}
        by_attempt[num]["total"] += 1
        if a.is_correct:
            by_attempt[num]["correct"] += 1

        t_name = a.topic.name
        if t_name not in by_attempt[num]["topics"]:
            by_attempt[num]["topics"][t_name] = {"correct": 0, "total": 0}
        by_attempt[num]["topics"][t_name]["total"] += 1
        if a.is_correct:
            by_attempt[num]["topics"][t_name]["correct"] += 1

    history = []
    for num, stats in sorted(by_attempt.items()):
        acc = round((stats["correct"] / stats["total"]) * 100, 1) if stats["total"] else 0.0
        topic_breakdown = [
            {
                "topic": t_name,
                "accuracy_pct": round((t_stats["correct"] / t_stats["total"]) * 100, 1),
                "correct": t_stats["correct"],
                "total": t_stats["total"],
            }
            for t_name, t_stats in stats["topics"].items()
        ]
        history.append(
            {
                "attempt_number": num,
                "accuracy_pct": acc,
                "correct": stats["correct"],
                "total": stats["total"],
                "topic_breakdown": topic_breakdown,
            }
        )
    return history
