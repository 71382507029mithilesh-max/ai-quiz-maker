import html
import time
from typing import Dict

import streamlit as st
import streamlit.components.v1 as components

from quizcraft.document_parser import parse_uploaded_file
from quizcraft.generator import generate_quiz
from quizcraft.models import AISettings, QuizConfig, QuizData
from quizcraft.storage import (
    add_submission,
    can_user_attempt,
    delete_quiz,
    dict_to_quiz,
    get_allowed_attempts,
    get_attempts_used,
    grant_extra_attempt,
    has_locked_admin,
    has_user_accounts,
    load_quizzes,
    load_submissions,
    register_user_account,
    setup_and_lock_admin,
    update_admin_credentials,
    upsert_quiz,
    verify_admin_login,
    verify_user_login,
)
from quizcraft.validation import (
    normalize_question,
    validate_create_config,
    validate_quiz_questions,
)

SAMPLE_TOPICS = ["Photosynthesis", "JavaScript Promises", "Solar System"]
SAMPLE_PASSAGE = (
    "Photosynthesis is the biological process used by plants, algae, and certain bacteria to convert light energy into chemical energy. "
    "Inside plant cells, chloroplasts contain the green pigment chlorophyll, which absorbs blue and red sunlight. "
    "During the light-dependent reactions in the thylakoid membranes, water molecules are split to release oxygen gas while producing ATP and NADPH. "
    "In the Calvin cycle inside the stroma, the enzyme RuBisCO helps fix carbon dioxide into glucose molecules that fuel plant growth."
)


def init_state() -> None:
    if "auth" not in st.session_state:
        st.session_state.auth = {
            "is_authenticated": False,
            "role": None,
            "username": "",
            "display_name": "",
        }
    if "login_tab" not in st.session_state:
        st.session_state.login_tab = "admin"
    if "login_error" not in st.session_state:
        st.session_state.login_error = ""
    if "view" not in st.session_state:
        st.session_state.view = "login"  # login | admin_dashboard | create | review | user_portal | quiz | results
    if "config" not in st.session_state:
        st.session_state.config = QuizConfig()
    if "ai_settings" not in st.session_state:
        st.session_state.ai_settings = AISettings()
    if "quiz" not in st.session_state:
        st.session_state.quiz = None
    if "active_quiz_status" not in st.session_state:
        st.session_state.active_quiz_status = "draft"
    if "session" not in st.session_state:
        st.session_state.session = {
            "current_index": 0,
            "answers": {},
            "revealed_hints": {},
            "started_at": None,
            "completed_at": None,
            "tab_switches": 0,
            "max_tab_switches": 2,
            "auto_submitted": False,
        }
    if "generation_error" not in st.session_state:
        st.session_state.generation_error = ""
    if "file_error" not in st.session_state:
        st.session_state.file_error = ""
    if "last_uploaded_sig" not in st.session_state:
        st.session_state.last_uploaded_sig = None
    if "uploader_key" not in st.session_state:
        st.session_state.uploader_key = 0
    if "attempt_id" not in st.session_state:
        st.session_state.attempt_id = 0


def inject_styles(user_exam_locked: bool) -> None:
    lock_css = (
        """
        [data-testid="stSidebar"], [data-testid="collapsedControl"], header[data-testid="stHeader"] {
            display: none !important;
        }
        .block-container {
            max-width: 900px !important;
            padding-top: 1.2rem !important;
        }
        """
        if user_exam_locked
        else ""
    )

    st.markdown(
        f"""
        <style>
        .block-container {{
            max-width: 880px;
            padding-top: 2rem;
            padding-bottom: 3rem;
        }}
        .step-bar {{
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            margin-bottom: 1.25rem;
        }}
        .step-pill {{
            padding: 6px 12px;
            border-radius: 999px;
            font-size: 0.84rem;
            font-weight: 600;
            border: 1px solid #dde2ee;
            color: #4a5368;
            background: #f6f7fb;
        }}
        .step-pill.active {{
            background: #eef0ff;
            color: #2733b5;
            border-color: rgba(59, 73, 223, 0.3);
        }}
        .step-pill.done {{
            background: #eaf8f1;
            color: #0e7a4d;
            border-color: #9be0c1;
        }}
        .badge-inline {{
            display: inline-block;
            padding: 3px 10px;
            border-radius: 999px;
            font-size: 0.78rem;
            font-weight: 600;
            margin-right: 6px;
        }}
        .badge-mock {{ background: #fffaeb; color: #9a5b00; border: 1px solid #fde293; }}
        .badge-live {{ background: #eaf8f1; color: #0e7a4d; border: 1px solid #9be0c1; }}
        .badge-info {{ background: #eef0ff; color: #2733b5; border: 1px solid rgba(59,73,223,0.22); }}
        .quiz-prompt-box {{
            background: #ffffff;
            border: 1px solid #dde2ee;
            border-radius: 14px;
            padding: 1.4rem;
            margin: 0.75rem 0 1rem;
            box-shadow: 0 4px 16px rgba(20, 24, 36, 0.05);
        }}
        .exam-lock-banner {{
            background: #141824;
            color: #ffffff;
            padding: 10px 16px;
            border-radius: 10px;
            font-size: 0.88rem;
            font-weight: 600;
            margin-bottom: 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }}
        {lock_css}
        </style>
        """,
        unsafe_allow_html=True,
    )


def inject_user_exam_lock_script(attempt_id: int, max_switches: int) -> None:
    """Enforce fullscreen entry and anti-tab-switch protection in User Quiz mode."""
    components.html(
        f"""
        <script>
        (function() {{
          var pWin = window.parent;
          var pDoc = pWin.document;
          var attemptKey = 'quizcraft_st_lock_{attempt_id}';
          var maxSwitches = {max_switches};

          if (pWin.__quizcraftLockCleanup) {{
            try {{ pWin.__quizcraftLockCleanup(); }} catch (e) {{}}
          }}

          var state = {{ armedAt: Date.now() + 900, lastHit: 0 }};

          function getCount() {{
            try {{
              return parseInt(pWin.sessionStorage.getItem(attemptKey) || '0', 10) || 0;
            }} catch (e) {{
              return 0;
            }}
          }}

          function setCount(val) {{
            try {{
              pWin.sessionStorage.setItem(attemptKey, String(val));
            }} catch (e) {{}}
          }}

          function requestFS() {{
            try {{
              var el = pDoc.documentElement;
              if (!pDoc.fullscreenElement && el.requestFullscreen) {{
                el.requestFullscreen().catch(function() {{}});
              }}
            }} catch (e) {{}}
          }}

          function showOverlay(title, msg, autoSubmit) {{
            var existing = pDoc.getElementById('quizcraft-st-lock-overlay');
            if (existing) existing.remove();

            var overlay = pDoc.createElement('div');
            overlay.id = 'quizcraft-st-lock-overlay';
            overlay.style.cssText = 'position:fixed;inset:0;background:rgba(16,20,32,0.88);z-index:999999;display:grid;place-items:center;padding:20px;font-family:sans-serif;';

            var card = pDoc.createElement('div');
            card.style.cssText = 'max-width:460px;width:100%;background:#fff;border-radius:14px;padding:28px;text-align:center;border:2px solid #b42318;box-shadow:0 16px 40px rgba(0,0,0,0.3);';

            var h2 = pDoc.createElement('h2');
            h2.textContent = title;
            h2.style.cssText = 'margin:0 0 10px;color:#141824;font-size:1.3rem;';

            var p = pDoc.createElement('p');
            p.textContent = msg;
            p.style.cssText = 'margin:0 0 20px;color:#4a5368;font-size:0.95rem;line-height:1.5;';

            var btn = pDoc.createElement('button');
            btn.type = 'button';
            btn.textContent = autoSubmit ? 'View Submitted Results' : 'Re-enter Fullscreen & Continue';
            btn.style.cssText = 'width:100%;padding:12px 18px;border:none;border-radius:8px;background:#3b49df;color:#fff;font-weight:700;font-size:0.96rem;cursor:pointer;';
            btn.onclick = function() {{
              overlay.remove();
              state.armedAt = Date.now() + 700;
              if (autoSubmit) {{
                triggerAutoSubmit();
              }} else {{
                requestFS();
              }}
            }};

            card.appendChild(h2);
            card.appendChild(p);
            card.appendChild(btn);
            overlay.appendChild(card);
            pDoc.body.appendChild(overlay);
          }}

          function hideAutoSubmitBtn() {{
            var buttons = Array.prototype.slice.call(pDoc.querySelectorAll('button'));
            buttons.forEach(function(b) {{
              if ((b.textContent || '').trim() === 'AutoSubmitHidden') {{
                var wrap = b.closest('.stButton') || b;
                wrap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;';
              }}
            }});
          }}
          hideAutoSubmitBtn();

          function triggerAutoSubmit() {{
            var buttons = Array.prototype.slice.call(pDoc.querySelectorAll('button'));
            var target = buttons.find(function(b) {{
              return (b.textContent || '').indexOf('AutoSubmitHidden') !== -1 || (b.textContent || '').indexOf('Finish Quiz') !== -1;
            }});
            if (target) target.click();
          }}

          function recordViolation() {{
            if (Date.now() < state.armedAt) return;
            var now = Date.now();
            if (now - state.lastHit < 700) return;
            state.lastHit = now;

            var count = getCount() + 1;
            setCount(count);
            if (count >= maxSwitches) {{
              showOverlay(
                'Quiz Auto-Submitted',
                'You switched tabs or left the exam window ' + count + ' times. Your quiz is being submitted.',
                true
              );
              setTimeout(triggerAutoSubmit, 900);
            }} else {{
              showOverlay(
                'Tab Switch Detected!',
                'Switching tabs is not allowed during an active quiz. Warning ' + count + ' of ' + maxSwitches + ' — one more switch will auto-submit.',
                false
              );
            }}
          }}

          function onVisChange() {{
            if (pDoc.hidden) recordViolation();
          }}
          function onBlur() {{
            recordViolation();
          }}
          function onFsChange() {{
            if (Date.now() < state.armedAt) return;
            if (!pDoc.fullscreenElement) {{
              showOverlay(
                'Fullscreen Mode Required',
                'Please remain in fullscreen mode while taking this quiz.',
                false
              );
            }}
          }}
          function onKeyDown(e) {{
            var k = (e.key || '').toLowerCase();
            if (k === 'f12' || (e.ctrlKey && (k === 't' || k === 'w' || k === 'n' || k === 'tab' || k === 'r')) || (e.ctrlKey && e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))) {{
              e.preventDefault();
              e.stopPropagation();
              recordViolation();
            }}
          }}

          requestFS();
          pDoc.addEventListener('visibilitychange', onVisChange);
          pWin.addEventListener('blur', onBlur);
          pDoc.addEventListener('fullscreenchange', onFsChange);
          pDoc.addEventListener('keydown', onKeyDown, true);

          pWin.__quizcraftLockCleanup = function() {{
            pDoc.removeEventListener('visibilitychange', onVisChange);
            pWin.removeEventListener('blur', onBlur);
            pDoc.removeEventListener('fullscreenchange', onFsChange);
            pDoc.removeEventListener('keydown', onKeyDown, true);
            var ov = pDoc.getElementById('quizcraft-st-lock-overlay');
            if (ov) ov.remove();
          }};
        }})();
        </script>
        """,
        height=0,
    )


def cleanup_user_exam_lock_script() -> None:
    components.html(
        """
        <script>
        (function() {
          var pWin = window.parent;
          var pDoc = pWin.document;
          if (pWin.__quizcraftLockCleanup) {
            try { pWin.__quizcraftLockCleanup(); } catch (e) {}
            pWin.__quizcraftLockCleanup = null;
          }
          try {
            if (pDoc.fullscreenElement && pDoc.exitFullscreen) {
              pDoc.exitFullscreen().catch(function() {});
            }
          } catch (e) {}
        })();
        </script>
        """,
        height=0,
    )


def render_workflow_header() -> None:
    auth = st.session_state.auth
    top_l, top_r = st.columns([4, 1])
    with top_l:
        st.markdown("## BM QuizCraft — AI Quiz Maker")
    with top_r:
        if auth["is_authenticated"]:
            if st.button("Sign Out", use_container_width=True):
                st.session_state.auth = {"is_authenticated": False, "role": None, "username": "", "display_name": ""}
                st.session_state.quiz = None
                st.session_state.view = "login"
                st.rerun()

    if not auth["is_authenticated"]:
        return

    if auth["role"] == "admin":
        steps = [("admin_dashboard", "1. Admin Studio"), ("create", "2. Create"), ("review", "3. Review & Develop"), ("quiz", "4. Preview")]
        order = {"admin_dashboard": 0, "create": 1, "review": 2, "quiz": 3, "results": 3}
    else:
        steps = [("user_portal", "1. Available Quizzes"), ("quiz", "2. Fullscreen Quiz"), ("results", "3. Results")]
        order = {"user_portal": 0, "quiz": 1, "results": 2}

    current_idx = order.get(st.session_state.view, 0)
    pills_html = []
    for idx, (_, label) in enumerate(steps):
        cls = "active" if idx == current_idx else ("done" if idx < current_idx else "")
        prefix = "✓ " if idx < current_idx else ""
        pills_html.append(f'<span class="step-pill {cls}">{prefix}{label}</span>')

    st.markdown(f'<div class="step-bar">{"".join(pills_html)}</div>', unsafe_allow_html=True)


def render_sidebar_settings() -> None:
    auth = st.session_state.auth
    if not auth["is_authenticated"] or auth["role"] != "admin":
        return

    settings: AISettings = st.session_state.ai_settings
    with st.sidebar:
        st.header("AI Generator Settings")
        st.caption("Use the built-in Smart Mock Generator or connect your own AI API key.")

        provider_options = {
            "mock": "Built-in Smart Mock Generator (Local)",
            "gemini": "Google Gemini API (Live AI)",
            "openai": "OpenAI-Compatible API (Live AI)",
        }
        provider = st.selectbox(
            "Generation Mode",
            options=list(provider_options.keys()),
            format_func=lambda k: provider_options[k],
            index=list(provider_options.keys()).index(settings.provider if settings.provider in provider_options else "mock"),
        )

        endpoint = settings.endpoint
        model = settings.model
        api_key = settings.api_key

        if provider != "mock":
            st.info("Your API key stays in your active Streamlit session and is sent only to the provider you choose.")
            if provider == "openai":
                endpoint = st.text_input("API Endpoint URL", value=endpoint or "https://api.openai.com/v1/chat/completions")
                default_model = "gpt-4o-mini" if model in ("", "gemini-2.5-flash") else model
            else:
                default_model = "gemini-2.5-flash" if model in ("", "gpt-4o-mini") else model

            model = st.text_input("Model Name", value=default_model)
            api_key = st.text_input("API Key", value=api_key, type="password")

        col1, col2 = st.columns(2)
        with col1:
            if st.button("Save Settings", type="primary", use_container_width=True):
                if provider == "gemini" and not api_key.strip():
                    st.error("Enter a Gemini API key or switch to Mock Generator.")
                elif provider == "openai" and not endpoint.strip():
                    st.error("Enter an API endpoint URL.")
                else:
                    st.session_state.ai_settings = AISettings(
                        provider=provider,
                        api_key=api_key.strip(),
                        model=model.strip() or ("gemini-2.5-flash" if provider == "gemini" else "gpt-4o-mini"),
                        endpoint=endpoint.strip() or "https://api.openai.com/v1/chat/completions",
                    )
                    st.success("Settings saved.")
        with col2:
            if st.button("Reset to Mock", use_container_width=True):
                st.session_state.ai_settings = AISettings()
                st.rerun()


def render_login_view() -> None:
    st.caption("Sign in to the Admin Portal to create & publish quizzes, or the User Portal to take exams in locked fullscreen mode.")

    tab_choice = st.radio(
        "Choose Portal",
        options=["admin", "user"],
        format_func=lambda k: "Admin Portal (Create & Develop)" if k == "admin" else "User Portal (Fullscreen Quiz)",
        index=0 if st.session_state.login_tab == "admin" else 1,
        horizontal=True,
    )
    if tab_choice != st.session_state.login_tab:
        st.session_state.login_tab = tab_choice
        st.session_state.login_error = ""

    if st.session_state.login_error:
        st.error(st.session_state.login_error)

    with st.container(border=True):
        if tab_choice == "admin":
            if has_locked_admin():
                admin_mode = st.radio(
                    "Admin Action",
                    options=["signin", "change"],
                    format_func=lambda m: "Sign In" if m == "signin" else "Change Admin Credentials",
                    horizontal=True,
                    key="st_admin_mode_radio",
                )
                if admin_mode == "change":
                    st.info("Verify your current Admin username and password to set new locked Admin credentials.")
                    cur_user = st.text_input("Current Admin Username", key="st_chg_cur_user")
                    cur_pass = st.text_input("Current Admin Password", type="password", key="st_chg_cur_pass")
                    new_user = st.text_input("New Admin Username", key="st_chg_new_user")
                    new_pass = st.text_input("New Admin Password (min 4 chars)", type="password", key="st_chg_new_pass")
                    conf_pass = st.text_input("Confirm New Password", type="password", key="st_chg_conf_pass")
                    if st.button("Update & Lock Admin Credentials", type="primary", use_container_width=True):
                        ok, err, updated_name = update_admin_credentials(cur_user, cur_pass, new_user, new_pass, conf_pass)
                        if ok and updated_name:
                            st.session_state.login_error = ""
                            st.success(f'Admin credentials updated and locked for "{updated_name}". Switch to Sign In to enter Admin Portal.')
                        else:
                            st.session_state.login_error = err
                            st.rerun()
                else:
                    st.info("🔒 **Admin Credentials Locked:** Enter your locked Admin username and password.")
                    username = st.text_input("Admin Username", key="st_admin_user", placeholder="Enter your admin username")
                    password = st.text_input("Admin Password", type="password", key="st_admin_pass", placeholder="Enter your admin password")
                    if st.button("Sign In to Admin Portal →", type="primary", use_container_width=True):
                        ok, err, admin_name = verify_admin_login(username, password)
                        if ok and admin_name:
                            st.session_state.auth = {"is_authenticated": True, "role": "admin", "username": admin_name, "display_name": admin_name}
                            st.session_state.login_error = ""
                            st.session_state.view = "admin_dashboard"
                            st.rerun()
                        else:
                            st.session_state.login_error = err
                            st.rerun()
            else:
                st.warning("**First-Time Admin Setup:** Choose your own Admin username and password. Once saved, these credentials will be **locked** and cannot be overwritten from this screen.")
                username = st.text_input("Set Admin Username", key="st_admin_setup_user", placeholder="Choose an admin username")
                password = st.text_input("Set Admin Password (min 4 chars)", type="password", key="st_admin_setup_pass", placeholder="Create a strong password")
                confirm_pw = st.text_input("Confirm Admin Password", type="password", key="st_admin_setup_confirm", placeholder="Re-enter your password")
                if st.button("Lock Admin Credentials & Sign In →", type="primary", use_container_width=True):
                    ok, err, admin_name = setup_and_lock_admin(username, password, confirm_pw)
                    if ok and admin_name:
                        st.session_state.auth = {"is_authenticated": True, "role": "admin", "username": admin_name, "display_name": admin_name}
                        st.session_state.login_error = ""
                        st.session_state.view = "admin_dashboard"
                        st.rerun()
                    else:
                        st.session_state.login_error = err
                        st.rerun()
        else:
            default_mode = 0 if has_user_accounts() else 1
            user_mode = st.radio(
                "Account Option",
                options=["signin", "register"],
                format_func=lambda m: "Sign In" if m == "signin" else "Create User Account",
                index=default_mode,
                horizontal=True,
                key="st_user_mode_radio",
            )
            if user_mode == "register":
                st.info("**Create Your Learner Account:** Fill in your own name, username, and password to take quizzes in locked fullscreen mode.")
                display_name = st.text_input("Full Name", key="st_reg_name", placeholder="Enter your full name")
                username = st.text_input("Choose Username", key="st_reg_user", placeholder="Choose a unique username")
                password = st.text_input("Create Password (min 4 chars)", type="password", key="st_reg_pass", placeholder="Create your password")
                confirm_pw = st.text_input("Confirm Password", type="password", key="st_reg_confirm", placeholder="Re-enter your password")
                if st.button("Create Account & Enter User Portal →", type="primary", use_container_width=True):
                    ok, err, acct = register_user_account(display_name, username, password, confirm_pw)
                    if ok and acct:
                        st.session_state.auth = {
                            "is_authenticated": True,
                            "role": "user",
                            "username": acct["username"],
                            "display_name": acct["display_name"],
                        }
                        st.session_state.login_error = ""
                        st.session_state.view = "user_portal"
                        st.rerun()
                    else:
                        st.session_state.login_error = err
                        st.rerun()
            else:
                st.info("**User Exam Mode:** Sign in with the credentials you created. Quizzes open in fullscreen and block tab switching.")
                username = st.text_input("Username", key="st_user_id", placeholder="Enter your username")
                password = st.text_input("Password", type="password", key="st_user_pass", placeholder="Enter your password")
                if st.button("Sign In to User Portal →", type="primary", use_container_width=True):
                    ok, err, acct = verify_user_login(username, password)
                    if ok and acct:
                        st.session_state.auth = {
                            "is_authenticated": True,
                            "role": "user",
                            "username": acct["username"],
                            "display_name": acct["display_name"],
                        }
                        st.session_state.login_error = ""
                        st.session_state.view = "user_portal"
                        st.rerun()
                    else:
                        st.session_state.login_error = err
                        st.rerun()


def render_admin_dashboard() -> None:
    quizzes = load_quizzes()
    submissions = load_submissions()
    pub_count = sum(1 for q in quizzes if q.get("status") == "published")

    top_l, top_r = st.columns([3, 1])
    with top_l:
        st.subheader("Admin Studio")
        st.caption("Create, develop, and publish quizzes. Published quizzes appear automatically in the User Portal.")
    with top_r:
        if st.button("+ Create New Quiz", type="primary", use_container_width=True):
            st.session_state.view = "create"
            st.session_state.generation_error = ""
            st.rerun()

    with st.expander("Change Admin Credentials"):
        st_cur_pass = st.text_input("Current Password", type="password", key="studio_cur_pass")
        st_new_user = st.text_input("New Admin Username", value=st.session_state.auth.get("username", ""), key="studio_new_user")
        st_new_pass = st.text_input("New Password (min 4 chars)", type="password", key="studio_new_pass")
        st_conf_pass = st.text_input("Confirm New Password", type="password", key="studio_conf_pass")
        if st.button("Save New Admin Credentials", key="studio_save_creds"):
            ok, err, updated_name = update_admin_credentials(
                st.session_state.auth.get("username", ""),
                st_cur_pass,
                st_new_user,
                st_new_pass,
                st_conf_pass,
            )
            if ok and updated_name:
                st.session_state.auth["username"] = updated_name
                st.session_state.auth["display_name"] = updated_name
                st.success(f'Admin credentials updated and locked for "{updated_name}".')
            else:
                st.error(err)

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Total Quizzes", len(quizzes))
    m2.metric("Published", pub_count)
    m3.metric("Drafts", len(quizzes) - pub_count)
    m4.metric("User Attempts", len(submissions))

    st.divider()
    st.markdown("### Quiz Library")

    if not quizzes:
        st.info("No quizzes created yet. Click **+ Create New Quiz** to get started.")
    else:
        for item in quizzes:
            is_pub = item.get("status") == "published"
            q_count = len(item.get("questions") or [])
            with st.container(border=True):
                c1, c2, c3, c4, c5 = st.columns([4, 1, 1, 1.3, 1])
                with c1:
                    st.markdown(f"**{item.get('title', 'Untitled')}**")
                    status_label = "🟢 Published" if is_pub else "🟡 Draft"
                    st.caption(f"{status_label} · {str(item.get('difficulty', 'medium')).capitalize()} · {q_count} Questions")
                with c2:
                    if st.button("Edit", key=f"adm_edit_{item['id']}", use_container_width=True):
                        st.session_state.quiz = dict_to_quiz(item)
                        st.session_state.active_quiz_status = item.get("status", "draft")
                        st.session_state.view = "review"
                        st.rerun()
                with c3:
                    if st.button("Preview", key=f"adm_prev_{item['id']}", use_container_width=True):
                        st.session_state.quiz = dict_to_quiz(item)
                        st.session_state.active_quiz_status = item.get("status", "draft")
                        start_quiz_session()
                        st.rerun()
                with c4:
                    pub_btn_label = "Unpublish" if is_pub else "Publish"
                    if st.button(pub_btn_label, key=f"adm_pub_{item['id']}", use_container_width=True):
                        q_obj = dict_to_quiz(item)
                        upsert_quiz(q_obj, status="draft" if is_pub else "published")
                        st.rerun()
                with c5:
                    if st.button("Delete", key=f"adm_del_{item['id']}", use_container_width=True):
                        delete_quiz(item["id"])
                        st.rerun()

    st.divider()
    st.markdown("### Learner Submissions & Integrity Log")
    if not submissions:
        st.caption("No user attempts recorded yet.")
    else:
        for sub_idx, sub in enumerate(submissions[:15]):
            flagged = sub.get("tab_switches", 0) > 0 or sub.get("auto_submitted", False)
            flag_badge = (
                f"⚠️ {'Auto-Submitted · ' if sub.get('auto_submitted') else ''}{sub.get('tab_switches', 0)} tab switch(es)"
                if flagged
                else "✅ Clean Focus"
            )
            qid = sub.get("quiz_id", "")
            uname = sub.get("username", "user")
            used = get_attempts_used(qid, uname)
            allowed = get_allowed_attempts(qid, uname)
            next_num = allowed + 1

            sub_l, sub_r = st.columns([4, 1.5])
            with sub_l:
                st.markdown(
                    f"**{sub.get('display_name', 'Learner')}** (`{uname}`) — "
                    f"**{sub.get('score')}/{sub.get('total')} ({sub.get('percent')}%)** on *{sub.get('quiz_title')}* · "
                    f"Attempts: {used}/{allowed} · {flag_badge}"
                )
            with sub_r:
                if used >= allowed:
                    btn_label = f"Grant {'2nd' if next_num == 2 else f'{next_num}th'} Attempt"
                    if st.button(btn_label, key=f"grant_{sub_idx}_{qid}_{uname}", use_container_width=True):
                        grant_extra_attempt(qid, uname)
                        st.rerun()
                else:
                    st.caption("Next attempt ready")


def render_user_portal() -> None:
    cleanup_user_exam_lock_script()
    auth = st.session_state.auth
    st.subheader(f"Welcome, {auth['display_name']}")
    st.warning(
        "**Fullscreen & No-Tab-Switch Exam Mode:** Quizzes open in fullscreen. Once started, switching tabs or leaving the window triggers a warning and auto-submits after repeated switches."
    )

    published = [q for q in load_quizzes() if q.get("status") == "published" and q.get("questions")]
    user_subs = [s for s in load_submissions() if s.get("username") == auth["username"]]

    if not published:
        st.info("No published quizzes available yet. Ask an Admin to create and publish a quiz.")
        return

    for item in published:
        q_count = len(item.get("questions") or [])
        last = next((s for s in user_subs if s.get("quiz_id") == item["id"]), None)
        used = get_attempts_used(item["id"], auth["username"])
        allowed = get_allowed_attempts(item["id"], auth["username"])
        can_attempt = used < allowed

        with st.container(border=True):
            c_left, c_right = st.columns([3.3, 1.7])
            with c_left:
                st.markdown(f"**{item.get('title', 'Quiz')}**")
                extra = f" · Last Score: {last['score']}/{last['total']} ({last['percent']}%)" if last else ""
                grant_note = f" · Attempt {used + 1} of {allowed} Granted" if (allowed > 1 and can_attempt) else ""
                st.caption(
                    f"{str(item.get('difficulty', 'medium')).capitalize()} · {q_count} Questions · "
                    f"Fullscreen Lock (Max {item.get('max_tab_switches', 2)} tab warnings){extra}{grant_note}"
                )
            with c_right:
                if can_attempt:
                    if st.button("Start Quiz (Fullscreen) →", key=f"usr_start_{item['id']}", type="primary", use_container_width=True):
                        if can_user_attempt(item["id"], auth["username"]):
                            st.session_state.quiz = dict_to_quiz(item)
                            st.session_state.active_quiz_status = "published"
                            start_quiz_session(max_tab_switches=int(item.get("max_tab_switches", 2)))
                            st.rerun()
                else:
                    st.button("Completed · Ask Admin for 2nd Attempt", key=f"usr_locked_{item['id']}", disabled=True, use_container_width=True)


def start_quiz_session(max_tab_switches: int = 2) -> None:
    st.session_state.attempt_id += 1
    st.session_state.session = {
        "current_index": 0,
        "answers": {},
        "revealed_hints": {},
        "started_at": time.time(),
        "completed_at": None,
        "tab_switches": 0,
        "max_tab_switches": max_tab_switches,
        "auto_submitted": False,
    }
    st.session_state.view = "quiz"


def complete_quiz(auto_submitted: bool = False) -> None:
    quiz: QuizData = st.session_state.quiz
    sess: Dict = st.session_state.session
    sess["completed_at"] = time.time()
    sess["auto_submitted"] = auto_submitted

    if quiz and quiz.questions and st.session_state.auth["role"] == "user":
        total = len(quiz.questions)
        correct = sum(1 for q in quiz.questions if sess["answers"].get(q.id) == q.correct_index)
        add_submission(
            {
                "id": f"sub_{int(time.time() * 1000)}",
                "quiz_id": quiz.id,
                "quiz_title": quiz.title,
                "username": st.session_state.auth["username"],
                "display_name": st.session_state.auth["display_name"],
                "score": correct,
                "total": total,
                "percent": round((correct / total) * 100),
                "tab_switches": sess.get("tab_switches", 0),
                "auto_submitted": auto_submitted,
                "submitted_at": int(time.time() * 1000),
            }
        )

    st.session_state.view = "results"


def run_generation(override_mock: bool = False) -> None:
    cfg: QuizConfig = st.session_state.config
    if override_mock:
        st.session_state.ai_settings = AISettings(provider="mock")

    is_valid, errors = validate_create_config(cfg)
    if not is_valid:
        st.session_state.generation_error = " ".join(errors.values())
        return

    st.session_state.generation_error = ""
    try:
        with st.status("Crafting your quiz...", expanded=True) as status:
            def on_progress(_idx: int, msg: str) -> None:
                status.write(msg)

            quiz = generate_quiz(cfg, st.session_state.ai_settings, on_progress=on_progress)
            status.update(label="Quiz ready for review!", state="complete", expanded=False)

        st.session_state.quiz = quiz
        st.session_state.active_quiz_status = "draft"
        st.session_state.view = "review"
        st.rerun()
    except Exception as exc:
        st.session_state.generation_error = str(exc) or "Unexpected error while generating quiz."


def render_create_view() -> None:
    cfg: QuizConfig = st.session_state.config
    settings: AISettings = st.session_state.ai_settings

    if st.button("← Back to Admin Studio"):
        st.session_state.view = "admin_dashboard"
        st.rerun()

    st.caption("Start from a topic, paste study text, or upload a document, then review and publish to learners.")

    if settings.provider == "mock":
        st.warning("**Mock Mode:** Using the built-in **Smart Mock Generator** locally. Configure a Gemini or OpenAI-compatible key in the sidebar.")
    else:
        st.success(f"**Live AI Connected:** Using `{settings.provider}` (`{settings.model}`).")

    if st.session_state.generation_error:
        st.error(f"**Could not generate quiz:** {st.session_state.generation_error}")
        err_col1, err_col2 = st.columns(2)
        with err_col1:
            if st.button("Retry Generation", use_container_width=True):
                run_generation(override_mock=False)
        with err_col2:
            if settings.provider != "mock" and st.button("Use Smart Mock Generator Instead", type="primary", use_container_width=True):
                run_generation(override_mock=True)

    source_labels = {"topic": "Enter Topic", "text": "Paste Source Text", "file": "Upload Document"}
    cfg.source_type = st.radio(
        "Input Source",
        options=list(source_labels.keys()),
        format_func=lambda k: source_labels[k],
        index=list(source_labels.keys()).index(cfg.source_type if cfg.source_type in source_labels else "topic"),
        horizontal=True,
    )

    if cfg.source_type == "topic":
        cfg.topic = st.text_input("Quiz Topic", value=cfg.topic, max_chars=160, placeholder="e.g., Photosynthesis, World War II, JavaScript Promises")
        sample_cols = st.columns(len(SAMPLE_TOPICS) + 1)
        sample_cols[0].caption("Try a topic:")
        for idx, sample in enumerate(SAMPLE_TOPICS):
            if sample_cols[idx + 1].button(sample, key=f"sample_topic_{idx}", use_container_width=True):
                cfg.topic = sample
                st.rerun()

    elif cfg.source_type == "text":
        cfg.source_text = st.text_area("Source Text (min 40 characters)", value=cfg.source_text, height=180)
        st.caption(f"{len(cfg.source_text.strip()):,} / 15,000 characters")
        if st.button("Insert Sample Biology Passage"):
            cfg.source_text = SAMPLE_PASSAGE
            st.rerun()

    else:
        uploaded = st.file_uploader(
            "Upload a document or file (TXT, MD, DOCX, PDF, HTML, CSV, RTF, JSON — max 10 MB)",
            type=["txt", "md", "markdown", "csv", "json", "html", "htm", "rtf", "docx", "pdf"],
            key=f"doc_uploader_{st.session_state.uploader_key}",
        )
        if uploaded is not None:
            sig = (uploaded.name, uploaded.size)
            if sig != st.session_state.last_uploaded_sig:
                try:
                    extracted_text, meta = parse_uploaded_file(uploaded.name, uploaded.getvalue())
                    cfg.document_text = extracted_text
                    cfg.uploaded_file = meta
                    st.session_state.file_error = ""
                    st.session_state.last_uploaded_sig = sig
                except Exception as exc:
                    st.session_state.file_error = str(exc)
                    cfg.uploaded_file = None
                    cfg.document_text = ""
                    st.session_state.last_uploaded_sig = sig

        if st.session_state.file_error:
            st.error(st.session_state.file_error)

        if cfg.uploaded_file:
            meta = cfg.uploaded_file
            info_col, btn_col = st.columns([4, 1])
            with info_col:
                st.info(f"**{meta.file_type}** · `{meta.file_name}` · {meta.formatted_size} · Ready — AI will extract key points automatically")
            with btn_col:
                if st.button("Clear File", use_container_width=True):
                    cfg.uploaded_file = None
                    cfg.document_text = ""
                    st.session_state.file_error = ""
                    st.session_state.last_uploaded_sig = None
                    st.session_state.uploader_key += 1
                    st.rerun()

    st.divider()

    col_count, col_diff, col_type = st.columns(3)
    with col_count:
        cfg.question_count = int(st.number_input("Number of Questions", min_value=1, max_value=20, value=int(cfg.question_count), step=1))
    with col_diff:
        diff_options = ["easy", "medium", "hard"]
        cfg.difficulty = st.selectbox("Difficulty", options=diff_options, format_func=lambda d: d.capitalize(), index=diff_options.index(cfg.difficulty if cfg.difficulty in diff_options else "medium"))
    with col_type:
        type_labels = {"multiple_choice": "Multiple Choice", "true_false": "True / False", "mix": "Mix"}
        cfg.question_type = st.selectbox("Question Types", options=list(type_labels.keys()), format_func=lambda k: type_labels[k], index=list(type_labels.keys()).index(cfg.question_type if cfg.question_type in type_labels else "mix"))

    st.write("")
    if st.button("⚡ Generate Quiz Questions", type="primary", use_container_width=True):
        run_generation(override_mock=False)


def render_review_view() -> None:
    quiz: QuizData = st.session_state.quiz
    if not quiz:
        st.session_state.view = "admin_dashboard"
        st.rerun()
        return

    quiz.title = st.text_input("Quiz Title", value=quiz.title)
    is_pub = st.session_state.active_quiz_status == "published"
    badge_cls = "badge-mock" if quiz.generator_meta.mode == "mock" else "badge-live"
    st.markdown(
        f'<span class="badge-inline {"badge-live" if is_pub else "badge-mock"}">{"Published" if is_pub else "Draft"}</span>'
        f'<span class="badge-inline {badge_cls}">{html.escape(quiz.generator_meta.label)}</span>'
        f'<span class="badge-inline badge-info">{html.escape(quiz.difficulty.capitalize())}</span>'
        f'<span class="badge-inline badge-info">{len(quiz.questions)} Questions</span>',
        unsafe_allow_html=True,
    )

    is_valid, quiz_error, errors_by_id = validate_quiz_questions(quiz.questions)
    if not is_valid:
        st.error(quiz_error)

    c1, c2, c3, c4 = st.columns(4)
    with c1:
        if st.button("+ Add Question", use_container_width=True):
            quiz.questions.append(
                normalize_question(
                    {
                        "type": "multiple_choice",
                        "prompt": "New question — edit this prompt before starting",
                        "options": ["Option A", "Option B", "Option C", "Option D"],
                        "correct_index": 0,
                        "hint": "Add an optional hint for learners.",
                        "explanation": "Add a brief explanation for the correct answer.",
                    },
                    len(quiz.questions),
                )
            )
            st.rerun()
    with c2:
        if st.button("Save Draft", disabled=not is_valid, use_container_width=True):
            upsert_quiz(quiz, status="draft")
            st.session_state.active_quiz_status = "draft"
            st.session_state.view = "admin_dashboard"
            st.rerun()
    with c3:
        if st.button("Preview Quiz", disabled=not is_valid, use_container_width=True):
            start_quiz_session()
            st.rerun()
    with c4:
        pub_label = "Update Published" if is_pub else "Publish to Users"
        if st.button(pub_label, type="primary", disabled=not is_valid, use_container_width=True):
            upsert_quiz(quiz, status="published")
            st.session_state.active_quiz_status = "published"
            st.session_state.view = "admin_dashboard"
            st.rerun()

    st.divider()

    if not quiz.questions:
        st.warning("No questions in this quiz. Add a question or regenerate before publishing.")
    else:
        for idx, q in enumerate(quiz.questions):
            with st.container(border=True):
                hdr_col, up_col, down_col, del_col = st.columns([6, 1, 1, 1])
                with hdr_col:
                    st.markdown(f"**Question {idx + 1}**")
                with up_col:
                    if st.button("↑", key=f"up_{q.id}", disabled=idx == 0):
                        quiz.questions[idx - 1], quiz.questions[idx] = quiz.questions[idx], quiz.questions[idx - 1]
                        st.rerun()
                with down_col:
                    if st.button("↓", key=f"down_{q.id}", disabled=idx == len(quiz.questions) - 1):
                        quiz.questions[idx + 1], quiz.questions[idx] = quiz.questions[idx], quiz.questions[idx + 1]
                        st.rerun()
                with del_col:
                    if st.button("✕", key=f"del_{q.id}"):
                        quiz.questions = [item for item in quiz.questions if item.id != q.id]
                        st.rerun()

                if q.id in errors_by_id:
                    st.error(" ".join(errors_by_id[q.id]))

                type_choice = st.selectbox(
                    "Question Type",
                    options=["multiple_choice", "true_false"],
                    format_func=lambda t: "Multiple Choice" if t == "multiple_choice" else "True / False",
                    index=0 if q.type == "multiple_choice" else 1,
                    key=f"type_{q.id}",
                )
                if type_choice != q.type:
                    q.type = type_choice
                    if type_choice == "true_false":
                        q.options = ["True", "False"]
                        q.correct_index = 1 if q.correct_index == 1 else 0
                    else:
                        q.options = ["Option A", "Option B", "Option C", "Option D"]
                        q.correct_index = 0
                    st.rerun()

                q.prompt = st.text_area("Question Prompt", value=q.prompt, key=f"prompt_{q.id}", height=80)

                if q.type == "true_false":
                    q.correct_index = st.radio("Correct Answer", options=[0, 1], format_func=lambda i: q.options[i], index=q.correct_index if q.correct_index in (0, 1) else 0, key=f"tf_correct_{q.id}", horizontal=True)
                else:
                    for opt_i in range(len(q.options)):
                        letter = chr(65 + opt_i)
                        q.options[opt_i] = st.text_input(f"Option {letter}", value=q.options[opt_i], key=f"opt_{q.id}_{opt_i}")
                    q.correct_index = st.radio("Correct Option", options=list(range(len(q.options))), format_func=lambda i: f"{chr(65 + i)}: {q.options[i]}", index=min(q.correct_index, len(q.options) - 1), key=f"mc_correct_{q.id}")

                q.explanation = st.text_input("Brief Explanation", value=q.explanation, key=f"exp_{q.id}")

    bot_l, bot_m, bot_r = st.columns(3)
    with bot_l:
        if st.button("← Admin Studio", use_container_width=True):
            st.session_state.view = "admin_dashboard"
            st.rerun()
    with bot_m:
        if st.button("← Back to Setup", use_container_width=True):
            st.session_state.view = "create"
            st.rerun()
    with bot_r:
        if st.button(f"Develop & Publish ({len(quiz.questions)})", type="primary", disabled=not is_valid, key="bottom_publish", use_container_width=True):
            upsert_quiz(quiz, status="published")
            st.session_state.active_quiz_status = "published"
            st.session_state.view = "admin_dashboard"
            st.rerun()


def render_quiz_view() -> None:
    quiz: QuizData = st.session_state.quiz
    sess: Dict = st.session_state.session
    is_user_exam = st.session_state.auth["role"] == "user"

    if not quiz or not quiz.questions:
        st.session_state.view = "user_portal" if is_user_exam else "review"
        st.rerun()
        return

    if is_user_exam:
        st.markdown(
            f'<div class="exam-lock-banner">'
            f'<span>🔒 Fullscreen Exam Lock Active · Do Not Switch Tabs</span>'
            f'<span>Max tab warnings: {sess.get("max_tab_switches", 2)}</span>'
            f"</div>",
            unsafe_allow_html=True,
        )
        inject_user_exam_lock_script(st.session_state.attempt_id, int(sess.get("max_tab_switches", 2)))

    total = len(quiz.questions)
    idx = max(0, min(sess["current_index"], total - 1))
    sess["current_index"] = idx
    q = quiz.questions[idx]
    answered_count = sum(1 for item in quiz.questions if item.id in sess["answers"])

    hdr_l, hdr_r = st.columns([4, 1])
    with hdr_l:
        st.markdown(f"**Question {idx + 1} of {total}** · {answered_count} of {total} answered")
    with hdr_r:
        if not is_user_exam and st.button("Edit Questions", use_container_width=True):
            st.session_state.view = "review"
            st.rerun()

    st.progress((idx + 1) / total)

    dot_cols = st.columns(min(total, 10))
    for i in range(total):
        col = dot_cols[i % len(dot_cols)]
        is_curr = i == idx
        is_ans = quiz.questions[i].id in sess["answers"]
        label = f"[{i + 1}]" if is_curr else (f"✓ {i + 1}" if is_ans else str(i + 1))
        if col.button(label, key=f"jump_{i}", use_container_width=True):
            sess["current_index"] = i
            st.rerun()

    st.markdown(
        f'<div class="quiz-prompt-box">'
        f'<span class="badge-inline badge-info">{"True / False" if q.type == "true_false" else "Multiple Choice"}</span>'
        f'<span style="color:#667085; font-size:0.86rem;">{html.escape(quiz.title)}</span>'
        f'<h3 style="margin-top:0.65rem; margin-bottom:0;">{html.escape(q.prompt)}</h3>'
        f"</div>",
        unsafe_allow_html=True,
    )

    existing_ans = sess["answers"].get(q.id, None)
    selected = st.radio(
        "Choose your answer:",
        options=list(range(len(q.options))),
        format_func=lambda opt_i: (
            f"{'T' if opt_i == 0 else 'F'}. {q.options[opt_i]}"
            if q.type == "true_false"
            else f"{chr(65 + opt_i)}. {q.options[opt_i]}"
        ),
        index=existing_ans,
        key=f"quiz_ans_{st.session_state.attempt_id}_{q.id}",
    )
    if selected is not None:
        sess["answers"][q.id] = selected

    st.divider()
    nav_l, nav_r = st.columns(2)
    with nav_l:
        if st.button("← Back", disabled=idx == 0, use_container_width=True):
            sess["current_index"] = idx - 1
            st.rerun()
    with nav_r:
        if idx == total - 1:
            if st.button(f"Finish Quiz ({answered_count}/{total})", type="primary", use_container_width=True):
                complete_quiz(auto_submitted=False)
                st.rerun()
        else:
            if st.button("Next →", type="primary", use_container_width=True):
                sess["current_index"] = idx + 1
                st.rerun()

    if is_user_exam and idx != total - 1:
        if st.button("AutoSubmitHidden", key=f"auto_sub_{st.session_state.attempt_id}"):
            complete_quiz(auto_submitted=True)
            st.rerun()


def render_results_view() -> None:
    cleanup_user_exam_lock_script()
    quiz: QuizData = st.session_state.quiz
    sess: Dict = st.session_state.session
    is_user = st.session_state.auth["role"] == "user"

    if not quiz or not quiz.questions:
        st.session_state.view = "user_portal" if is_user else "admin_dashboard"
        st.rerun()
        return

    if sess.get("auto_submitted"):
        st.error("**Quiz Auto-Submitted:** You switched tabs or left the exam window too many times.")

    total = len(quiz.questions)
    evaluated = []
    correct_count = 0
    for idx, q in enumerate(quiz.questions):
        user_idx = sess["answers"].get(q.id, None)
        is_correct = user_idx is not None and user_idx == q.correct_index
        if is_correct:
            correct_count += 1
        evaluated.append((idx, q, user_idx, is_correct))

    percent = round((correct_count / total) * 100)
    elapsed_sec = max(1, round(sess["completed_at"] - sess["started_at"])) if sess.get("completed_at") and sess.get("started_at") else 0
    verdict = (
        "Outstanding mastery!" if percent >= 90
        else "Great job! Solid understanding." if percent >= 70
        else "Good effort — review the explanations below." if percent >= 50
        else "Keep practicing — check each explanation to level up."
    )

    m1, m2, m3 = st.columns(3)
    m1.metric("Score", f"{percent}%")
    m2.metric("Correct Answers", f"{correct_count} / {total}")
    m3.metric("Time Taken", f"{elapsed_sec}s" if elapsed_sec < 60 else f"{elapsed_sec // 60}m {elapsed_sec % 60}s")

    st.subheader(verdict)
    st.caption(quiz.title)

    if is_user:
        st.warning("Your quiz attempt has been recorded. Retakes are disabled — only an **Admin** can grant access for a 2nd attempt.")
        if st.button("← Back to Available Quizzes", type="primary", use_container_width=True):
            st.session_state.view = "user_portal"
            st.rerun()
    else:
        act1, act2, act3 = st.columns(3)
        with act1:
            if st.button("↻ Try Again", type="primary", use_container_width=True):
                start_quiz_session()
                st.rerun()
        with act2:
            if st.button("Edit Questions", use_container_width=True):
                st.session_state.view = "review"
                st.rerun()
        with act3:
            if st.button("← Admin Studio", use_container_width=True):
                st.session_state.view = "admin_dashboard"
                st.rerun()

    st.divider()

    filt = st.radio("Filter Answer Review", options=["All", "Incorrect", "Correct"], horizontal=True, key="results_filter_radio")
    filtered = [row for row in evaluated if filt == "All" or (filt == "Correct" and row[3]) or (filt == "Incorrect" and not row[3])]

    if not filtered:
        st.info("No questions match this filter.")
    else:
        for idx, q, user_idx, is_correct in filtered:
            with st.container(border=True):
                status_text = "✅ Correct" if is_correct else ("❌ Incorrect" if user_idx is not None else "➖ Skipped")
                st.markdown(f"**Question {idx + 1}** — {status_text}")
                st.write(q.prompt)

                c_user, c_right = st.columns(2)
                with c_user:
                    st.caption("Your Answer")
                    st.write(q.options[user_idx] if user_idx is not None else "No answer selected")
                with c_right:
                    st.caption("Correct Answer")
                    st.write(q.options[q.correct_index])

                st.info(f"**Explanation:** {q.explanation or 'No explanation provided.'}")


def main() -> None:
    st.set_page_config(page_title="BM QuizCraft — AI Quiz Maker", page_icon="🧠", layout="centered")
    init_state()

    user_exam_locked = st.session_state.auth["is_authenticated"] and st.session_state.auth["role"] == "user" and st.session_state.view == "quiz"
    inject_styles(user_exam_locked)
    render_sidebar_settings()

    if not user_exam_locked:
        render_workflow_header()

    view = st.session_state.view
    if not st.session_state.auth["is_authenticated"] or view == "login":
        render_login_view()
    elif view == "admin_dashboard":
        render_admin_dashboard()
    elif view == "create":
        render_create_view()
    elif view == "review":
        render_review_view()
    elif view == "user_portal":
        render_user_portal()
    elif view == "quiz":
        render_quiz_view()
    elif view == "results":
        render_results_view()


if __name__ == "__main__":
    main()
