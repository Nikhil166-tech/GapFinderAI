from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    user_id: int
    email: str
    name: str
    token: str


class DocumentOut(BaseModel):
    id: int
    filename: str
    doc_type: str
    page_count: int
    chunk_count: int


class TopicOut(BaseModel):
    id: int
    name: str
    subtopics: List[str]
    past_paper_frequency: int


class SyllabusTopicItem(BaseModel):
    name: str
    subtopics: List[str] = Field(default_factory=list)


class SyllabusExtractionSchema(BaseModel):
    topics: List[SyllabusTopicItem]


class QuizGenerateRequest(BaseModel):
    topic_id: Optional[int] = None
    questions_per_topic: int = 2


class QuizQuestionOut(BaseModel):
    attempt_id: int
    topic_id: int
    topic_name: str
    question: str
    options: List[str]
    citation: str


class QuizAnswerItem(BaseModel):
    attempt_id: int
    user_answer: str


class QuizSubmitRequest(BaseModel):
    answers: List[QuizAnswerItem]


class QuizEvaluationOut(BaseModel):
    attempt_id: int
    topic_name: str
    question: str
    user_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str
    citation: str


class GapReportTopic(BaseModel):
    topic_id: int
    topic_name: str
    subtopics: List[str]
    correct: int
    total: int
    accuracy_pct: float
    exam_frequency: int
    status: str  # "Weak", "Medium", "Strong"
    badge_color: str  # "red", "yellow", "green"
    priority_score: float
    diagnostic_reason: str


class RevisionPlanRequest(BaseModel):
    days_left: int = Field(ge=1, le=90)
    hours_per_day: int = Field(ge=1, le=16)


class DayTask(BaseModel):
    topic: str
    duration_hours: float
    focus: str
    priority_tier: str


class RevisionDay(BaseModel):
    day: int
    title: str
    tasks: List[DayTask]


class RevisionPlanResponse(BaseModel):
    days_left: int
    hours_per_day: int
    schedule: List[RevisionDay]


class ExplainTopicRequest(BaseModel):
    topic_name: str
    question: str


class ExplainTopicResponse(BaseModel):
    answer: str
    citations: List[str]
    retrieved_chunks: List[dict]
