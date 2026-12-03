import random
import re
from typing import Dict, List, Tuple

from .models import QuizConfig, QuizQuestion
from .validation import normalize_question

TOPIC_BANKS = [
    {
        "keywords": ["javascript", "js", "dom", "async", "promise", "react", "typescript", "web"],
        "title": "JavaScript & Modern Web",
        "questions": [
            {
                "type": "multiple_choice",
                "difficulty": "easy",
                "prompt": "Which keyword declares a block-scoped variable that cannot be reassigned?",
                "options": ["const", "var", "let", "static"],
                "correct_index": 0,
                "hint": 'Think of the keyword named after "constant".',
                "explanation": "const creates a block-scoped binding that cannot be reassigned after initialization.",
            },
            {
                "type": "true_false",
                "difficulty": "easy",
                "prompt": "In JavaScript, Array.prototype.map() mutates the original array in place.",
                "options": ["True", "False"],
                "correct_index": 1,
                "hint": "Consider whether map() returns a brand-new array or changes the existing one.",
                "explanation": "False. map() is non-mutating and returns a new array containing the transformed elements.",
            },
            {
                "type": "multiple_choice",
                "difficulty": "medium",
                "prompt": "What does Promise.all([p1, p2]) do if p2 rejects before p1 resolves?",
                "options": [
                    "It immediately rejects with p2's rejection reason",
                    "It waits for p1 and returns [result1, null]",
                    "It retries p2 automatically once",
                    "It resolves with only p1's value",
                ],
                "correct_index": 0,
                "hint": "Promise.all follows fail-fast behavior.",
                "explanation": "Promise.all() rejects immediately as soon as any input promise rejects, returning that first rejection reason.",
            },
            {
                "type": "multiple_choice",
                "difficulty": "hard",
                "prompt": "In the JavaScript event loop, which queue is drained completely before the next macrotask runs?",
                "options": [
                    "The microtask queue (e.g., Promise callbacks)",
                    "The animation frame queue",
                    "The setTimeout timer queue",
                    "The network I/O polling queue",
                ],
                "correct_index": 0,
                "hint": "Promise .then() callbacks run sooner than setTimeout(..., 0).",
                "explanation": "After each macrotask, the runtime drains the entire microtask queue before starting the next macrotask.",
            },
            {
                "type": "true_false",
                "difficulty": "medium",
                "prompt": "Using === in JavaScript performs strict equality comparison without automatic type coercion.",
                "options": ["True", "False"],
                "correct_index": 0,
                "hint": "Compare == (loose) vs === (strict).",
                "explanation": "True. Strict equality (===) checks both value and type without converting operands first.",
            },
        ],
    },
    {
        "keywords": ["photosynthesis", "plant", "chlorophyll", "biology", "cell", "glucose"],
        "title": "Photosynthesis & Plant Biology",
        "questions": [
            {
                "type": "multiple_choice",
                "difficulty": "easy",
                "prompt": "Which pigment captures light energy in plant chloroplasts during photosynthesis?",
                "options": ["Chlorophyll", "Hemoglobin", "Melanin", "Keratin"],
                "correct_index": 0,
                "hint": "It is the pigment responsible for giving leaves their green color.",
                "explanation": "Chlorophyll absorbs blue and red wavelengths of light to power photosynthesis and reflects green light.",
            },
            {
                "type": "true_false",
                "difficulty": "easy",
                "prompt": "Oxygen is released as a byproduct during the light-dependent reactions of photosynthesis.",
                "options": ["True", "False"],
                "correct_index": 0,
                "hint": "Think about what plants release into the atmosphere when splitting water molecules.",
                "explanation": "True. Splitting water molecules during the light-dependent reactions releases oxygen gas (O₂).",
            },
            {
                "type": "multiple_choice",
                "difficulty": "medium",
                "prompt": "Where inside the chloroplast does the Calvin cycle (light-independent stage) take place?",
                "options": ["Stroma", "Thylakoid lumen", "Mitochondrial matrix", "Nucleolus"],
                "correct_index": 0,
                "hint": "It is the fluid-filled space surrounding the thylakoid stacks.",
                "explanation": "The Calvin cycle occurs in the stroma of the chloroplast, using ATP and NADPH to fix carbon dioxide into sugars.",
            },
            {
                "type": "multiple_choice",
                "difficulty": "hard",
                "prompt": "Which enzyme catalyzes the initial carbon fixation step in the Calvin cycle?",
                "options": ["RuBisCO", "ATP synthase", "Amylase", "DNA polymerase"],
                "correct_index": 0,
                "hint": "Its full name starts with Ribulose-1,5-bisphosphate carboxylase-oxygenase.",
                "explanation": "RuBisCO attaches atmospheric CO₂ to RuBP to start the Calvin cycle.",
            },
            {
                "type": "true_false",
                "difficulty": "medium",
                "prompt": "Stomata on plant leaves close completely during photosynthesis to maximize CO₂ intake.",
                "options": ["True", "False"],
                "correct_index": 1,
                "hint": "How does carbon dioxide enter the leaf from the surrounding air?",
                "explanation": "False. Stomata must open to allow CO₂ to diffuse into the leaf, though they may close during drought to conserve water.",
            },
        ],
    },
    {
        "keywords": ["space", "planet", "solar", "astronomy", "mars", "sun", "moon", "galaxy"],
        "title": "Solar System & Astronomy",
        "questions": [
            {
                "type": "multiple_choice",
                "difficulty": "easy",
                "prompt": 'Which planet in our solar system is known as the "Red Planet" due to iron oxide on its surface?',
                "options": ["Mars", "Venus", "Mercury", "Jupiter"],
                "correct_index": 0,
                "hint": "It is the fourth planet from the Sun.",
                "explanation": "Mars gets its reddish appearance from iron oxide (rust) covering much of its rocky surface.",
            },
            {
                "type": "true_false",
                "difficulty": "easy",
                "prompt": "Venus is the hottest planet in the solar system despite Mercury being closer to the Sun.",
                "options": ["True", "False"],
                "correct_index": 0,
                "hint": "Think about the effect of a dense carbon dioxide atmosphere.",
                "explanation": "True. Venus has a thick CO₂ atmosphere that traps heat via a runaway greenhouse effect.",
            },
            {
                "type": "multiple_choice",
                "difficulty": "medium",
                "prompt": "What force primarily keeps planets orbiting around the Sun?",
                "options": ["Gravity", "Magnetism", "Solar wind pressure", "Nuclear fusion"],
                "correct_index": 0,
                "hint": "Isaac Newton formulated the universal law describing this attraction between masses.",
                "explanation": "Gravitational attraction between the Sun and each planet balances the planet's forward orbital momentum.",
            },
            {
                "type": "multiple_choice",
                "difficulty": "hard",
                "prompt": "Which moon of Saturn is notable for having a dense nitrogen atmosphere and liquid hydrocarbon lakes?",
                "options": ["Titan", "Europa", "Ganymede", "Phobos"],
                "correct_index": 0,
                "hint": "It is Saturn's largest moon.",
                "explanation": "Titan is the only known moon with a substantial atmosphere and stable liquid lakes (of methane and ethane) on its surface.",
            },
            {
                "type": "true_false",
                "difficulty": "medium",
                "prompt": "A light-year is a unit that measures time rather than distance.",
                "options": ["True", "False"],
                "correct_index": 1,
                "hint": "Consider how far light travels over one Earth year.",
                "explanation": "False. A light-year is a unit of distance—the distance light travels in a vacuum in one Julian year (~9.46 trillion km).",
            },
        ],
    },
]

STOPWORDS = {
    "about", "above", "after", "again", "against", "among", "because", "before", "being",
    "below", "between", "could", "during", "every", "first", "found", "great", "however",
    "important", "including", "into", "large", "many", "more", "most", "often", "other",
    "several", "should", "since", "small", "some", "such", "than", "that", "their", "them",
    "then", "there", "these", "they", "this", "those", "through", "under", "until", "using",
    "very", "water", "where", "which", "while", "with", "within", "without", "would", "years",
}


def _pick_types(question_type: str, count: int) -> List[str]:
    if question_type in ("multiple_choice", "true_false"):
        return [question_type] * count
    return ["true_false" if i % 3 == 2 else "multiple_choice" for i in range(count)]


def _shuffle_with_correct(correct_option: str, distractors: List[str]) -> Tuple[List[str], int]:
    unique: List[str] = []
    for d in distractors:
        clean = str(d or "").strip()
        if clean and clean.lower() != correct_option.lower() and all(clean.lower() != u.lower() for u in unique):
            unique.append(clean)

    fallbacks = [
        "None of the listed statements",
        "An unrelated secondary factor",
        "Only when external conditions reverse",
    ]
    while len(unique) < 3:
        unique.append(fallbacks[len(unique)])

    options = [correct_option] + unique[:3]
    target_slot = random.randint(0, 3)
    options[0], options[target_slot] = options[target_slot], options[0]
    return options, target_slot


def _to_prose_for_quiz(raw_text: str) -> str:
    text = str(raw_text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"```[a-zA-Z0-9_-]*\n([\s\S]*?)```", r"\1", text)
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"^\s{0,3}#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\s*[-*+]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\s*\d+[.)]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"(\*\*|__)(.*?)\1", r"\2", text)
    text = re.sub(r"(\*|_)(.*?)\1", r"\2", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"\t+", ", ", text)
    return text.strip()


def _split_sentences(text: str) -> List[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text)
    cleaned = [re.sub(r"\s+", " ", s).strip() for s in parts]
    return [s for s in cleaned if len(s) >= 24]


def _extract_candidate_terms(text: str) -> List[str]:
    words = re.findall(r"[A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F-]{3,}", text)
    freq: Dict[str, int] = {}
    for w in words:
        if w.lower() not in STOPWORDS:
            freq[w] = freq.get(w, 0) + 1
    return sorted(freq.keys(), key=lambda k: (freq[k], len(k)), reverse=True)


def _capitalize_first(s: str) -> str:
    t = str(s or "").strip()
    return t[0].upper() + t[1:] if t else ""


def _trim_trailing_period(s: str) -> str:
    return re.sub(r"[.!?]+$", "", str(s or "").strip())


def _extract_fact_patterns(sentences: List[str]) -> List[Dict[str, str]]:
    defs = []
    for s in sentences:
        m = re.match(r"^([A-Z\u00C0-\u024F][^,.]{2,48}?)\s+(is|are|refers to|means)\s+([^.!?]{12,120})[.!?]?$", s)
        if m:
            defs.append(
                {
                    "sentence": s,
                    "subject": m.group(1).strip(),
                    "verb": m.group(2).strip(),
                    "predicate": _capitalize_first(_trim_trailing_period(m.group(3))),
                }
            )
    return defs


def _select_important_sentences(sentences: List[str], terms: List[str]) -> List[str]:
    if len(sentences) <= 1:
        return sentences
    top_terms = {t.lower() for t in terms[:12]}
    scored = []
    for idx, s in enumerate(sentences):
        score = 0
        if 45 <= len(s) <= 190:
            score += 3
        elif len(s) >= 30:
            score += 1
        if re.search(
            r"\b(is|are|refers to|means|absorbs|converts|produces|releases|uses|helps|contains|creates|causes|enables|improves|reduces|automates)\b",
            s,
            flags=re.IGNORECASE,
        ):
            score += 3
        if re.search(r"\d+", s):
            score += 1
        for w in re.findall(r"[a-z\u00C0-\u024F0-9-]{4,}", s.lower()):
            if w in top_terms:
                score += 2
        scored.append((score, -idx, s))
    scored.sort(reverse=True)
    return [item[2] for item in scored]


def _build_from_source_text(config: QuizConfig) -> Tuple[str, List[Dict]]:
    raw_source = config.document_text if config.source_type == "file" else config.source_text
    text = _to_prose_for_quiz(raw_source)
    raw_sentences = _split_sentences(text) or [text]
    terms = _extract_candidate_terms(text)
    sentences = _select_important_sentences(raw_sentences, terms)
    definitions = _extract_fact_patterns(sentences)
    types = _pick_types(config.question_type, config.question_count)
    questions: List[Dict] = []

    for i, q_type in enumerate(types):
        sentence = sentences[i % len(sentences)]
        clean_sentence = _capitalize_first(_trim_trailing_period(sentence)) + "."
        sentence_terms = [
            w
            for w in re.findall(r"[A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F-]{4,}", sentence)
            if w.lower() not in STOPWORDS
        ]
        key_term = sentence_terms[0] if sentence_terms else (terms[i % len(terms)] if terms else "concept")

        if q_type == "true_false":
            make_false = i % 2 == 1
            statement = clean_sentence
            lower_first = clean_sentence[0].lower() + clean_sentence[1:] if clean_sentence else clean_sentence
            explanation = f"True. According to the document, {lower_first}"
            hint = f"Review the section discussing {key_term}."

            if make_false:
                swap_term = next(
                    (
                        t
                        for idx, t in enumerate(terms)
                        if t.lower() != key_term.lower() and idx >= (i % max(1, len(terms)))
                    ),
                    next((t for t in terms if t.lower() != key_term.lower()), None),
                )
                if swap_term and key_term in sentence:
                    replaced = re.sub(rf"\b{re.escape(key_term)}\b", swap_term, sentence, count=1)
                    statement = _capitalize_first(_trim_trailing_period(replaced)) + "."
                    explanation = (
                        f'False. The material states "{key_term}" here rather than "{swap_term}": {clean_sentence}'
                    )
                    hint = f'Double-check whether "{swap_term}" actually plays that role in the material.'
                elif re.search(r"\b(is|are|can|will|does)\b", clean_sentence, flags=re.IGNORECASE):
                    statement = re.sub(
                        r"\b(is|are|can|will|does)\b", r"\1 not", clean_sentence, count=1, flags=re.IGNORECASE
                    )
                    explanation = f"False. The source material states the opposite: {clean_sentence}"
                    hint = "Check whether the statement reverses a fact from the material."
                else:
                    make_false = False

            questions.append(
                {
                    "id": f"mock_txt_{i}",
                    "type": "true_false",
                    "prompt": f"True or False: {statement}",
                    "options": ["True", "False"],
                    "correct_index": 1 if make_false else 0,
                    "hint": hint,
                    "explanation": explanation,
                }
            )
        else:
            def_entry = definitions[i] if i < len(definitions) else None
            action_match = (
                None
                if def_entry
                else re.match(
                    r"^([A-Z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F -]{2,40}?)\s+"
                    r"(absorbs|converts|produces|releases|uses|helps|contains|creates|causes|enables|measures|describes)\s+"
                    r"([^.!?]{8,110})[.!?]?$",
                    sentence,
                    flags=re.IGNORECASE,
                )
            )

            if def_entry and len(definitions) >= 2:
                other_defs = [d["predicate"] for d in definitions if d["subject"] != def_entry["subject"]]
                options, correct_idx = _shuffle_with_correct(def_entry["predicate"], other_defs)
                prompt_word = "are" if def_entry["verb"] == "are" else "is"
                pred = def_entry["predicate"]
                pred_lower = pred[0].lower() + pred[1:] if pred else pred
                questions.append(
                    {
                        "id": f"mock_txt_{i}",
                        "type": "multiple_choice",
                        "prompt": f"According to the material, what {prompt_word} {def_entry['subject']}?",
                        "options": options,
                        "correct_index": correct_idx,
                        "hint": f"Think about how the material introduces {def_entry['subject']}.",
                        "explanation": f"{def_entry['subject']} {def_entry['verb']} {pred_lower}.",
                    }
                )
            elif action_match:
                subj = action_match.group(1).strip()
                act_verb = action_match.group(2).strip().lower()
                obj_phrase = _capitalize_first(_trim_trailing_period(action_match.group(3)))
                obj_lower = obj_phrase[0].lower() + obj_phrase[1:] if obj_phrase else obj_phrase
                correct_opt = f"{_capitalize_first(act_verb)} {obj_lower}"
                other_predicates = [
                    _capitalize_first(_trim_trailing_period(s)) for s in sentences if s != sentence
                ][:3]
                options, correct_idx = _shuffle_with_correct(correct_opt, other_predicates)
                questions.append(
                    {
                        "id": f"mock_txt_{i}",
                        "type": "multiple_choice",
                        "prompt": f"Based on the document, what does {subj} do?",
                        "options": options,
                        "correct_index": correct_idx,
                        "hint": f"Focus on the role or action associated with {subj}.",
                        "explanation": clean_sentence,
                    }
                )
            else:
                blanked_raw = re.sub(rf"\b{re.escape(key_term)}\b", "______", sentence, count=1)
                blanked = _trim_trailing_period(blanked_raw) + "."
                mc_prompt = (
                    f'Which concept is directly described by this statement: "{clean_sentence}"'
                    if blanked == clean_sentence
                    else f'Which term best completes this statement from the material? "{blanked}"'
                )
                distractors = [t for t in terms if t.lower() != key_term.lower()]
                options, correct_idx = _shuffle_with_correct(key_term, distractors)
                questions.append(
                    {
                        "id": f"mock_txt_{i}",
                        "type": "multiple_choice",
                        "prompt": mc_prompt,
                        "options": options,
                        "correct_index": correct_idx,
                        "hint": "Recall which concept fits naturally in that part of the material.",
                        "explanation": f'The correct term is "{key_term}": {clean_sentence}',
                    }
                )

    preview_title = ", ".join(terms[:3])
    if config.source_type == "file" and config.uploaded_file:
        title = f"Quiz from {config.uploaded_file.file_name}"
    elif preview_title:
        title = f"Source Text Quiz ({preview_title})"
    else:
        title = "Source Text Comprehension Quiz"

    return title, questions


def _build_dynamic_topic_question(topic: str, q_type: str, index: int) -> Dict:
    mc_templates = [
        {
            "prompt": f"When studying {topic}, which approach best demonstrates real understanding rather than rote memorization?",
            "correct": f"Applying key principles of {topic} to explain cause and effect in a new situation",
            "distractors": [
                "Repeating isolated definitions without checking how concepts connect",
                f"Ignoring exceptions and boundary cases in {topic}",
                f"Relying on guesses unrelated to {topic}",
            ],
            "hint": "Look for active application and reasoning rather than passive repetition.",
            "explanation": f"True mastery of {topic} comes from connecting core ideas to real-world or unfamiliar situations.",
        },
        {
            "prompt": f"Which habit is most helpful when evaluating claims or explanations about {topic}?",
            "correct": f"Checking whether the claim aligns with evidence and established principles of {topic}",
            "distractors": [
                "Accepting the shortest summary without checking its assumptions",
                "Treating coincidence as guaranteed cause in every situation",
                "Ignoring observations that challenge the initial claim",
            ],
            "hint": f"Strong reasoning pairs verifiable evidence with the context of {topic}.",
            "explanation": f"Evaluating {topic} accurately means testing claims against solid evidence and context.",
        },
        {
            "prompt": f"Why is breaking {topic} into smaller core parts useful when solving complex problems?",
            "correct": f"It clarifies how each part influences the overall behavior of {topic}",
            "distractors": [
                "It removes the need to understand how parts work together",
                "It guarantees only a single outcome is ever possible",
                "It replaces careful testing with guesswork",
            ],
            "hint": "Think about how understanding individual components helps explain the whole.",
            "explanation": f"Breaking {topic} down reveals dependencies and makes complex ideas easier to reason through.",
        },
        {
            "prompt": f"What most often leads to misunderstandings when someone is learning {topic}?",
            "correct": "Overgeneralizing a simple rule beyond the situations where it actually applies",
            "distractors": [
                "Testing ideas against multiple clear examples",
                "Asking questions about exceptions and edge cases",
                "Reviewing explanations after practicing questions",
            ],
            "hint": "Think about what happens when simplified rules meet nuanced real-world situations.",
            "explanation": f"Introductory rules in {topic} often have boundaries; applying them outside those boundaries causes errors.",
        },
    ]

    tf_templates = [
        {
            "prompt": f"Understanding the foundational concepts of {topic} makes it easier to evaluate advanced examples accurately.",
            "correct_index": 0,
            "hint": "Advanced concepts usually build on core principles.",
            "explanation": f"True. Mastering fundamentals in {topic} provides the mental framework needed for complex problems.",
        },
        {
            "prompt": f"In {topic}, memorizing final outcomes without understanding the underlying reasoning is sufficient for hard edge cases.",
            "correct_index": 1,
            "hint": "Can memorized answers adapt when conditions change?",
            "explanation": f"False. Edge cases and unfamiliar variations in {topic} require understanding the underlying reasoning.",
        },
    ]

    if q_type == "true_false":
        tf = tf_templates[index % len(tf_templates)]
        return {
            "id": f"mock_dyn_{index}",
            "type": "true_false",
            "prompt": tf["prompt"],
            "options": ["True", "False"],
            "correct_index": tf["correct_index"],
            "hint": tf["hint"],
            "explanation": tf["explanation"],
        }

    mc = mc_templates[index % len(mc_templates)]
    options, correct_idx = _shuffle_with_correct(mc["correct"], mc["distractors"])
    return {
        "id": f"mock_dyn_{index}",
        "type": "multiple_choice",
        "prompt": mc["prompt"],
        "options": options,
        "correct_index": correct_idx,
        "hint": mc["hint"],
        "explanation": mc["explanation"],
    }


def _build_from_topic(config: QuizConfig) -> Tuple[str, List[Dict]]:
    topic = config.topic.strip()
    lower = topic.lower()
    matched_bank = next(
        (bank for bank in TOPIC_BANKS if any(kw in lower for kw in bank["keywords"])),
        None,
    )

    types = _pick_types(config.question_type, config.question_count)
    used_indices = set()
    questions: List[Dict] = []

    for i, wanted_type in enumerate(types):
        picked = None
        if matched_bank:
            candidates = [
                (idx, q)
                for idx, q in enumerate(matched_bank["questions"])
                if idx not in used_indices and q["type"] == wanted_type
            ]
            exact_diff = next((c for c in candidates if c[1]["difficulty"] == config.difficulty), None)
            chosen = exact_diff or (candidates[0] if candidates else None)
            if chosen:
                used_indices.add(chosen[0])
                picked = dict(chosen[1], id=f"mock_bank_{i}")

        if not picked:
            picked = _build_dynamic_topic_question(topic, wanted_type, i)

        questions.append(picked)

    title = f"{matched_bank['title']} Quiz" if matched_bank else f"{topic} Quiz"
    return title, questions


def generate_with_mock(config: QuizConfig) -> Tuple[str, List[QuizQuestion]]:
    if config.source_type in ("text", "file"):
        title, raw_questions = _build_from_source_text(config)
    else:
        title, raw_questions = _build_from_topic(config)
    return title, [normalize_question(q, idx) for idx, q in enumerate(raw_questions)]
