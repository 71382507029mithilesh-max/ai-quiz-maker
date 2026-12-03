import time
from typing import Callable, Optional

from .live_provider import call_gemini, call_openai_compatible
from .mock_generator import generate_with_mock
from .models import AISettings, GeneratorMeta, QuizConfig, QuizData


def generate_quiz(
    config: QuizConfig,
    settings: AISettings,
    on_progress: Optional[Callable[[int, str], None]] = None,
) -> QuizData:
    notify = on_progress or (lambda _idx, _msg: None)
    provider = settings.provider or "mock"

    notify(0, "Analyzing your input")

    if provider == "gemini":
        notify(1, "Generating questions with Google Gemini")
        title, questions = call_gemini(config, settings)
        notify(2, "Finalizing hints and explanations")
        meta = GeneratorMeta(mode="live", label=f"Live AI · Gemini ({settings.model or 'gemini-2.5-flash'})")
    elif provider == "openai":
        notify(1, "Generating questions via API endpoint")
        title, questions = call_openai_compatible(config, settings)
        notify(2, "Finalizing hints and explanations")
        meta = GeneratorMeta(mode="live", label=f"Live AI · {settings.model or 'OpenAI-Compatible'}")
    else:
        time.sleep(0.25)
        notify(1, "Drafting questions and distractors")
        title, questions = generate_with_mock(config)
        time.sleep(0.2)
        notify(2, "Adding hints and explanations")
        meta = GeneratorMeta(mode="mock", label="Smart Mock Generator (Local)")

    return QuizData(
        id=f"quiz_{int(time.time() * 1000)}",
        title=title,
        difficulty=config.difficulty,
        question_type=config.question_type,
        source_type=config.source_type,
        generator_meta=meta,
        questions=questions,
    )
