import time
import uuid
from typing import Any, Dict, List, Tuple

from .models import QuizConfig, QuizQuestion


def validate_create_config(config: QuizConfig) -> Tuple[bool, Dict[str, str]]:
    errors: Dict[str, str] = {}
    source_type = config.source_type if config.source_type in ("topic", "text", "file") else "topic"

    if source_type == "topic":
        topic = (config.topic or "").strip()
        if not topic:
            errors["source_input"] = (
                'Please enter a topic for your quiz (for example, "Photosynthesis" or "World War II").'
            )
        elif len(topic) < 2:
            errors["source_input"] = "Topic must be at least 2 characters long."
        elif len(topic) > 160:
            errors["source_input"] = (
                "Keep the topic concise (under 160 characters), or switch to Paste Source Text for longer content."
            )
    elif source_type == "file":
        doc_text = (config.document_text or "").strip()
        if not config.uploaded_file and not doc_text:
            errors["source_input"] = (
                "Please upload a document (.txt, .md, .docx, .pdf, .html, .csv, .rtf, .json) to generate questions from."
            )
        elif len(doc_text) < 40:
            errors["source_input"] = (
                f"This document does not contain enough readable text ({len(doc_text)} characters). "
                "Please upload a richer file."
            )
    else:
        text = (config.source_text or "").strip()
        if not text:
            errors["source_input"] = (
                "Please paste source text (notes, an article excerpt, or study material) to generate questions from."
            )
        elif len(text) < 40:
            errors["source_input"] = (
                f"Source text is too short ({len(text)} characters). "
                "Paste at least 40 characters so we can build meaningful questions."
            )
        elif len(text) > 15000:
            errors["source_input"] = (
                "Source text exceeds 15,000 characters. Please trim it to the key section you want quizzed."
            )

    if not isinstance(config.question_count, int) or config.question_count < 1 or config.question_count > 20:
        errors["question_count"] = "Choose between 1 and 20 questions."

    if config.difficulty not in ("easy", "medium", "hard"):
        errors["difficulty"] = "Select a valid difficulty level."

    if config.question_type not in ("multiple_choice", "true_false", "mix"):
        errors["question_type"] = "Select a valid question type."

    return len(errors) == 0, errors


def validate_question(question: QuizQuestion) -> List[str]:
    errors: List[str] = []
    if not (question.prompt or "").strip():
        errors.append("Question text cannot be empty.")

    options = question.options or []
    if question.type == "true_false":
        if len(options) != 2:
            errors.append("True/False questions must have exactly 2 options.")
    else:
        if len(options) < 2:
            errors.append("Multiple choice questions need at least 2 answer options.")

    trimmed = [str(opt or "").strip() for opt in options]
    if any(not opt for opt in trimmed):
        errors.append("All answer options must have text.")

    non_empty_lower = [opt.lower() for opt in trimmed if opt]
    if len(set(non_empty_lower)) < len(non_empty_lower):
        errors.append("Answer options must be distinct.")

    if not isinstance(question.correct_index, int) or question.correct_index < 0 or question.correct_index >= len(options):
        errors.append("Select which option is the correct answer.")

    if not (question.explanation or "").strip():
        errors.append("Add a brief explanation so learners understand the answer.")

    return errors


def validate_quiz_questions(questions: List[QuizQuestion]) -> Tuple[bool, str, Dict[str, List[str]]]:
    if not questions:
        return False, "A quiz must contain at least 1 question before you can start.", {}

    by_id: Dict[str, List[str]] = {}
    for q in questions:
        q_errs = validate_question(q)
        if q_errs:
            by_id[q.id] = q_errs

    if by_id:
        return False, "Fix the highlighted question issues before starting the quiz.", by_id
    return True, "", {}


def normalize_question(raw: Dict[str, Any], index: int = 0) -> QuizQuestion:
    q_type = "true_false" if raw.get("type") == "true_false" else "multiple_choice"
    if q_type == "true_false":
        options = ["True", "False"]
    else:
        raw_opts = raw.get("options") or []
        options = [str(o or "").strip() for o in raw_opts if str(o or "").strip()][:6]
        while len(options) < 4:
            options.append(f"Option {len(options) + 1}")

    raw_correct = raw.get("correct_index", raw.get("correctIndex", 0))
    try:
        correct_index = int(raw_correct)
    except (TypeError, ValueError):
        correct_index = 0
    if correct_index < 0 or correct_index >= len(options):
        correct_index = 0

    return QuizQuestion(
        id=str(raw.get("id") or f"q_{int(time.time() * 1000)}_{index}_{uuid.uuid4().hex[:4]}"),
        type=q_type,
        prompt=str(raw.get("prompt") or "").strip(),
        options=options,
        correct_index=correct_index,
        hint=str(raw.get("hint") or "").strip(),
        explanation=str(raw.get("explanation") or "").strip(),
    )
