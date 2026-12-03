# AI-Quiz-Maker

**BM QuizCraft** — An AI-powered quiz creation and assessment web application (available as a zero-dependency HTML/JS web app and a Streamlit Python app).

## Features
- **Admin Portal**: Set, lock, and update Admin credentials; generate quizzes from topics, pasted text, or uploaded documents (`.txt`, `.md`, `.docx`, `.pdf`, `.html`, `.csv`, `.rtf`, `.json`); edit/reorder questions; publish quizzes; review learner submissions and tab-switch logs; and grant 2nd attempts.
- **User Portal**: Self-service learner registration & sign-in, published quiz catalog, locked **fullscreen** exam mode with anti-tab-switch detection, and results with explanations.
- **AI & Mock Support**: Includes a built-in **Smart Mock Generator** (works offline) plus optional **Google Gemini** and **OpenAI-compatible** API integration.

## Running Locally
- **Web App:** Open `index.html` or run `powershell -NoProfile -ExecutionPolicy Bypass -File .\server.ps1 -Port 4173` and visit `http://localhost:4173/`.
- **Streamlit App:**
  ```powershell
  cd streamlit_app
  pip install -r requirements.txt
  streamlit run app.py
  ```
