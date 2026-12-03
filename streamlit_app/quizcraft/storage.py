import hashlib
import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .models import GeneratorMeta, QuizData, QuizQuestion

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
QUIZZES_FILE = DATA_DIR / "quizzes.json"
SUBMISSIONS_FILE = DATA_DIR / "submissions.json"
GRANTS_FILE = DATA_DIR / "attempt_grants.json"
AUTH_FILE = DATA_DIR / "auth.json"


def _starter_quiz_dict() -> Dict[str, Any]:
    now = int(time.time() * 1000)
    return {
        "id": "starter_photosynthesis_quiz",
        "title": "Photosynthesis & Plant Biology (Starter Quiz)",
        "difficulty": "medium",
        "question_type": "mix",
        "source_type": "topic",
        "status": "published",
        "max_tab_switches": 2,
        "created_at": now,
        "updated_at": now,
        "generator_meta": {"mode": "mock", "label": "Published Starter Quiz"},
        "questions": [
            {
                "id": "starter_q1",
                "type": "multiple_choice",
                "prompt": "Which pigment captures light energy in plant chloroplasts during photosynthesis?",
                "options": ["Chlorophyll", "Hemoglobin", "Melanin", "Keratin"],
                "correct_index": 0,
                "hint": "It is the pigment responsible for giving leaves their green color.",
                "explanation": "Chlorophyll absorbs blue and red wavelengths of light to power photosynthesis and reflects green light.",
            },
            {
                "id": "starter_q2",
                "type": "true_false",
                "prompt": "Oxygen is released as a byproduct during the light-dependent reactions of photosynthesis.",
                "options": ["True", "False"],
                "correct_index": 0,
                "hint": "Think about what plants release into the atmosphere when splitting water molecules.",
                "explanation": "True. Splitting water molecules during the light-dependent reactions releases oxygen gas (O₂).",
            },
            {
                "id": "starter_q3",
                "type": "multiple_choice",
                "prompt": "Where inside the chloroplast does the Calvin cycle (light-independent stage) take place?",
                "options": ["Stroma", "Thylakoid lumen", "Mitochondrial matrix", "Nucleolus"],
                "correct_index": 0,
                "hint": "It is the fluid-filled space surrounding the thylakoid stacks.",
                "explanation": "The Calvin cycle occurs in the stroma of the chloroplast, using ATP and NADPH to fix carbon dioxide into sugars.",
            },
            {
                "id": "starter_q4",
                "type": "true_false",
                "prompt": "Stomata on plant leaves close completely during photosynthesis to maximize CO₂ intake.",
                "options": ["True", "False"],
                "correct_index": 1,
                "hint": "How does carbon dioxide enter the leaf from the surrounding air?",
                "explanation": "False. Stomata must open to allow CO₂ to diffuse into the leaf, though they may close during drought to conserve water.",
            },
        ],
    }


def _quiz_to_dict(quiz: QuizData, status: str = "draft", max_tab_switches: int = 2) -> Dict[str, Any]:
    now = int(time.time() * 1000)
    return {
        "id": quiz.id,
        "title": quiz.title,
        "difficulty": quiz.difficulty,
        "question_type": quiz.question_type,
        "source_type": quiz.source_type,
        "status": status,
        "max_tab_switches": max_tab_switches,
        "updated_at": now,
        "generator_meta": {
            "mode": quiz.generator_meta.mode,
            "label": quiz.generator_meta.label,
        },
        "questions": [
            {
                "id": q.id,
                "type": q.type,
                "prompt": q.prompt,
                "options": list(q.options),
                "correct_index": q.correct_index,
                "hint": q.hint,
                "explanation": q.explanation,
            }
            for q in quiz.questions
        ],
    }


def dict_to_quiz(data: Dict[str, Any]) -> QuizData:
    meta_raw = data.get("generator_meta") or {}
    questions = [
        QuizQuestion(
            id=str(q.get("id", f"q_{i}")),
            type=q.get("type", "multiple_choice"),
            prompt=q.get("prompt", ""),
            options=list(q.get("options") or []),
            correct_index=int(q.get("correct_index", 0)),
            hint=q.get("hint", ""),
            explanation=q.get("explanation", ""),
        )
        for i, q in enumerate(data.get("questions") or [])
    ]
    return QuizData(
        id=str(data.get("id", f"quiz_{int(time.time())}")),
        title=str(data.get("title", "Untitled Quiz")),
        difficulty=str(data.get("difficulty", "medium")),
        question_type=str(data.get("question_type", "mix")),
        source_type=str(data.get("source_type", "topic")),
        generator_meta=GeneratorMeta(
            mode=str(meta_raw.get("mode", "mock")),
            label=str(meta_raw.get("label", "Smart Mock Generator (Local)")),
        ),
        questions=questions,
    )


def load_quizzes() -> List[Dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not QUIZZES_FILE.exists():
        seeded = [_starter_quiz_dict()]
        QUIZZES_FILE.write_text(json.dumps(seeded, indent=2), encoding="utf-8")
        return seeded
    try:
        data = json.loads(QUIZZES_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_quizzes(quizzes: List[Dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    QUIZZES_FILE.write_text(json.dumps(quizzes, indent=2), encoding="utf-8")


def upsert_quiz(quiz: QuizData, status: str = "draft", max_tab_switches: int = 2) -> Dict[str, Any]:
    quizzes = load_quizzes()
    payload = _quiz_to_dict(quiz, status=status, max_tab_switches=max_tab_switches)
    updated = False
    for idx, item in enumerate(quizzes):
        if item.get("id") == payload["id"]:
            payload["created_at"] = item.get("created_at", payload["updated_at"])
            quizzes[idx] = payload
            updated = True
            break
    if not updated:
        payload["created_at"] = payload["updated_at"]
        quizzes.insert(0, payload)
    save_quizzes(quizzes)
    return payload


def delete_quiz(quiz_id: str) -> None:
    quizzes = [q for q in load_quizzes() if q.get("id") != quiz_id]
    save_quizzes(quizzes)


def load_submissions() -> List[Dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not SUBMISSIONS_FILE.exists():
        return []
    try:
        data = json.loads(SUBMISSIONS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def add_submission(entry: Dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    submissions = load_submissions()
    submissions.insert(0, entry)
    SUBMISSIONS_FILE.write_text(json.dumps(submissions[:100], indent=2), encoding="utf-8")


def _grant_key(quiz_id: str, username: str) -> str:
    return f"{quiz_id}::{username.strip().lower()}"


def load_attempt_grants() -> Dict[str, int]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not GRANTS_FILE.exists():
        return {}
    try:
        data = json.loads(GRANTS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def get_allowed_attempts(quiz_id: str, username: str) -> int:
    grants = load_attempt_grants()
    val = grants.get(_grant_key(quiz_id, username), 1)
    try:
        return max(1, int(val))
    except (TypeError, ValueError):
        return 1


def get_attempts_used(quiz_id: str, username: str) -> int:
    lower = username.strip().lower()
    return sum(
        1
        for s in load_submissions()
        if s.get("quiz_id") == quiz_id and str(s.get("username", "")).strip().lower() == lower
    )


def can_user_attempt(quiz_id: str, username: str) -> bool:
    return get_attempts_used(quiz_id, username) < get_allowed_attempts(quiz_id, username)


def grant_extra_attempt(quiz_id: str, username: str) -> int:
    grants = load_attempt_grants()
    key = _grant_key(quiz_id, username)
    current = get_allowed_attempts(quiz_id, username)
    used = get_attempts_used(quiz_id, username)
    next_allowed = max(current + 1, used + 1)
    grants[key] = next_allowed
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    GRANTS_FILE.write_text(json.dumps(grants, indent=2), encoding="utf-8")
    return next_allowed


def _hash_password(secret: str) -> str:
    return hashlib.sha256(str(secret or "").encode("utf-8")).hexdigest()


def _load_auth_store() -> Dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not AUTH_FILE.exists():
        return {"admin": None, "users": {}}
    try:
        data = json.loads(AUTH_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {"admin": None, "users": {}}
        return {"admin": data.get("admin"), "users": data.get("users") or {}}
    except Exception:
        return {"admin": None, "users": {}}


def _save_auth_store(store: Dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    AUTH_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")


def has_locked_admin() -> bool:
    admin = _load_auth_store().get("admin")
    return bool(admin and admin.get("locked") and admin.get("username") and admin.get("password_hash"))


def setup_and_lock_admin(username: str, password: str, confirm_password: str) -> Tuple[bool, str, Optional[str]]:
    if has_locked_admin():
        return False, "Admin credentials are already locked.", None
    clean_user = str(username or "").strip()
    if len(clean_user) < 2:
        return False, "Admin username must be at least 2 characters.", None
    if len(password or "") < 4:
        return False, "Admin password must be at least 4 characters.", None
    if password != confirm_password:
        return False, "Passwords do not match. Re-enter both fields to lock Admin credentials.", None

    store = _load_auth_store()
    store["admin"] = {
        "username": clean_user,
        "password_hash": _hash_password(password),
        "locked": True,
        "locked_at": int(time.time() * 1000),
    }
    _save_auth_store(store)
    return True, "", clean_user


def verify_admin_login(username: str, password: str) -> Tuple[bool, str, Optional[str]]:
    admin = _load_auth_store().get("admin")
    if not admin or not admin.get("locked"):
        return False, "No Admin credentials are set yet.", None
    clean_user = str(username or "").strip()
    if clean_user.lower() == str(admin["username"]).lower() and _hash_password(password) == admin["password_hash"]:
        return True, "", str(admin["username"])
    return False, "Invalid Admin username or password.", None


def update_admin_credentials(
    current_username: str,
    current_password: str,
    new_username: str,
    new_password: str,
    confirm_password: str,
) -> Tuple[bool, str, Optional[str]]:
    store = _load_auth_store()
    admin = store.get("admin")
    if not admin or not admin.get("locked"):
        return False, "No Admin credentials are locked yet.", None

    cur_user = str(current_username or "").strip()
    if cur_user.lower() != str(admin["username"]).lower() or _hash_password(current_password) != admin["password_hash"]:
        return False, "Current Admin username or password is incorrect.", None

    clean_new = str(new_username or "").strip()
    if len(clean_new) < 2:
        return False, "New Admin username must be at least 2 characters.", None
    if clean_new.lower() in (store.get("users") or {}):
        return False, "That username is already used by a learner account.", None
    if len(new_password or "") < 4:
        return False, "New Admin password must be at least 4 characters.", None
    if new_password != confirm_password:
        return False, "New passwords do not match.", None

    store["admin"] = {
        "username": clean_new,
        "password_hash": _hash_password(new_password),
        "locked": True,
        "locked_at": admin.get("locked_at", int(time.time() * 1000)),
        "updated_at": int(time.time() * 1000),
    }
    _save_auth_store(store)
    return True, "", clean_new


def has_user_accounts() -> bool:
    return bool(_load_auth_store().get("users"))


def register_user_account(
    display_name: str, username: str, password: str, confirm_password: str
) -> Tuple[bool, str, Optional[Dict[str, str]]]:
    clean_name = str(display_name or "").strip()
    clean_user = str(username or "").strip()
    lower = clean_user.lower()

    if len(clean_name) < 2:
        return False, "Enter your full name (at least 2 characters).", None
    if len(clean_user) < 2:
        return False, "Username must be at least 2 characters.", None
    if len(password or "") < 4:
        return False, "Password must be at least 4 characters.", None
    if password != confirm_password:
        return False, "Passwords do not match.", None

    store = _load_auth_store()
    admin = store.get("admin")
    if admin and lower == str(admin.get("username", "")).lower():
        return False, "This username is reserved. Choose a different learner username.", None
    if lower in (store.get("users") or {}):
        return False, "An account with this username already exists. Switch to Sign In instead.", None

    store["users"][lower] = {
        "username": clean_user,
        "display_name": clean_name,
        "password_hash": _hash_password(password),
        "created_at": int(time.time() * 1000),
    }
    _save_auth_store(store)
    return True, "", {"username": clean_user, "display_name": clean_name}


def verify_user_login(username: str, password: str) -> Tuple[bool, str, Optional[Dict[str, str]]]:
    clean_user = str(username or "").strip()
    acct = (_load_auth_store().get("users") or {}).get(clean_user.lower())
    if not acct:
        return False, "Account not found. Create your own user account first.", None
    if _hash_password(password) != acct.get("password_hash"):
        return False, f'Incorrect password for "{acct.get("username")}".', None
    return True, "", {"username": acct["username"], "display_name": acct["display_name"]}
