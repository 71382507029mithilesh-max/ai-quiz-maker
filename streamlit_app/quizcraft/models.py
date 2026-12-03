from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class UploadedFileMeta:
    file_name: str
    formatted_size: str
    file_type: str
    char_count: int
    word_count: int
    warning: str = ""


@dataclass
class QuizConfig:
    source_type: str = "topic"  # "topic" | "text" | "file"
    topic: str = ""
    source_text: str = ""
    document_text: str = ""
    uploaded_file: Optional[UploadedFileMeta] = None
    question_count: int = 5
    difficulty: str = "medium"  # "easy" | "medium" | "hard"
    question_type: str = "mix"  # "multiple_choice" | "true_false" | "mix"


@dataclass
class QuizQuestion:
    id: str
    type: str  # "multiple_choice" | "true_false"
    prompt: str
    options: List[str] = field(default_factory=list)
    correct_index: int = 0
    hint: str = ""
    explanation: str = ""


@dataclass
class GeneratorMeta:
    mode: str  # "mock" | "live"
    label: str


@dataclass
class QuizData:
    id: str
    title: str
    difficulty: str
    question_type: str
    source_type: str
    generator_meta: GeneratorMeta
    questions: List[QuizQuestion] = field(default_factory=list)


@dataclass
class AISettings:
    provider: str = "mock"  # "mock" | "gemini" | "openai"
    api_key: str = ""
    model: str = "gemini-2.5-flash"
    endpoint: str = "https://api.openai.com/v1/chat/completions"
