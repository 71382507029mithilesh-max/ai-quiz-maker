import json
import re
from typing import List, Tuple
from urllib.parse import quote

import requests

from .models import AISettings, QuizConfig, QuizQuestion
from .validation import normalize_question


def _build_prompt(config: QuizConfig) -> str:
    if config.question_type == "multiple_choice":
        type_rule = 'Every question MUST have type "multiple_choice" with exactly 4 distinct options.'
    elif config.question_type == "true_false":
        type_rule = 'Every question MUST have type "true_false" with options ["True", "False"].'
    else:
        type_rule = 'Use a balanced mix of "multiple_choice" (4 distinct options) and "true_false" (options ["True", "False"]).'

    if config.source_type == "file":
        doc_text = config.document_text.strip()
        if len(doc_text) > 24000:
            doc_text = doc_text[:24000] + "\n[Document truncated to key portion]"
        file_note = f" ({config.uploaded_file.file_name})" if config.uploaded_file else ""
        source_block = (
            f"Identify the most important concepts and key points from this uploaded document{file_note} "
            f'and generate quiz questions strictly grounded in them:\n"""\n{doc_text}\n"""'
        )
    elif config.source_type == "text":
        source_block = f'Generate questions strictly grounded in this source text:\n"""\n{config.source_text.strip()}\n"""'
    else:
        source_block = f'Topic: "{config.topic.strip()}"'

    return "\n".join(
        [
            "You are an expert educational quiz author.",
            "Return ONLY valid JSON matching this exact shape (no markdown fences, no commentary):",
            "{",
            '  "title": "Concise quiz title",',
            '  "questions": [',
            "    {",
            '      "type": "multiple_choice" | "true_false",',
            '      "prompt": "Clear, unambiguous question text",',
            '      "options": ["Option A", "Option B", "Option C", "Option D"],',
            '      "correctIndex": 0,',
            '      "hint": "Helpful clue that nudges thinking without giving away the answer",',
            '      "explanation": "Brief 1-2 sentence explanation of why the answer is correct"',
            "    }",
            "  ]",
            "}",
            "",
            "Requirements:",
            f"- Generate exactly {config.question_count} questions.",
            f"- Difficulty: {config.difficulty}.",
            f"- {type_rule}",
            '- Write all questions, options, hints, and explanations in clear, natural, conversational human language (avoid raw formatting symbols, code-style key/value syntax, or difficulty tags like "[Medium]").',
            "- Match the human language of the provided topic or document.",
            f"- {source_block}",
        ]
    )


def _extract_json_payload(raw_text: str) -> Tuple[str, List[QuizQuestion]]:
    trimmed = str(raw_text or "").strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", trimmed, flags=re.IGNORECASE)
    if fence and fence.group(1):
        trimmed = fence.group(1).strip()
    first = trimmed.find("{")
    last = trimmed.rfind("}")
    if first != -1 and last > first:
        trimmed = trimmed[first : last + 1]

    parsed = json.loads(trimmed)
    raw_questions = parsed.get("questions") if isinstance(parsed, dict) else None
    if not raw_questions:
        raise ValueError("The AI response did not include any quiz questions.")

    title = str(parsed.get("title") or "Generated Quiz").strip()
    questions = [normalize_question(q, idx) for idx, q in enumerate(raw_questions)]
    return title, questions


def call_gemini(config: QuizConfig, settings: AISettings) -> Tuple[str, List[QuizQuestion]]:
    model = (settings.model or "gemini-2.5-flash").strip()
    api_key = (settings.api_key or "").strip()
    if not api_key:
        raise ValueError("Gemini API key is missing. Open AI Settings in the sidebar or switch to Mock Generator.")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{quote(model, safe='')}:generateContent?key={quote(api_key, safe='')}"
    )
    resp = requests.post(
        url,
        json={
            "contents": [{"parts": [{"text": _build_prompt(config)}]}],
            "generationConfig": {"temperature": 0.5, "responseMimeType": "application/json"},
        },
        timeout=45,
    )
    if not resp.ok:
        raise RuntimeError(f"Gemini API returned {resp.status_code}: {resp.text[:180]}")

    data = resp.json()
    try:
        candidate_text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError("Gemini returned an empty response.") from exc
    return _extract_json_payload(candidate_text)


def call_openai_compatible(config: QuizConfig, settings: AISettings) -> Tuple[str, List[QuizQuestion]]:
    endpoint = (settings.endpoint or "https://api.openai.com/v1/chat/completions").strip()
    model = (settings.model or "gpt-4o-mini").strip()
    api_key = (settings.api_key or "").strip()
    if not endpoint:
        raise ValueError("API endpoint URL is missing in AI Settings.")

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    resp = requests.post(
        endpoint,
        headers=headers,
        json={
            "model": model,
            "temperature": 0.5,
            "messages": [
                {"role": "system", "content": "You generate structured educational quizzes in strict JSON format."},
                {"role": "user", "content": _build_prompt(config)},
            ],
        },
        timeout=45,
    )
    if not resp.ok:
        raise RuntimeError(f"API request failed ({resp.status_code}): {resp.text[:180]}")

    data = resp.json()
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValueError("The AI endpoint returned an empty message.") from exc
    return _extract_json_payload(content)
