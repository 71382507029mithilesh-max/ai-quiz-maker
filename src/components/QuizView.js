(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function renderQuiz(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var quiz = state.quiz;

    if (!quiz || !quiz.questions.length) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<h3>No quiz questions available</h3>' +
          '<p>Add at least one question before starting the quiz.</p>' +
          '<button type="button" class="btn btn-primary" id="quiz-back-review-btn">Back to Review</button>' +
        '</div>';
      container.querySelector('#quiz-back-review-btn').addEventListener('click', handlers.onBackToReview);
      return;
    }

    var total = quiz.questions.length;
    var currentIndex = Math.max(0, Math.min(state.session.currentIndex, total - 1));
    var question = quiz.questions[currentIndex];
    var selectedIdx = state.session.answers[question.id];
    var hasSelection = typeof selectedIdx === 'number';
    var hintRevealed = !!state.session.revealedHints[question.id];
    var answeredCount = quiz.questions.filter(function (q) {
      return typeof state.session.answers[q.id] === 'number';
    }).length;
    var progressPct = Math.round(((currentIndex + 1) / total) * 100);
    var isLast = currentIndex === total - 1;
    var isTF = question.type === 'true_false';
    var isUserExam = state.auth && state.auth.role === 'user';
    var inFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
    var lockAlert = state.session.lockAlert;
    var tabSwitches = state.session.tabSwitches || 0;
    var maxSwitches = state.session.maxTabSwitches || 2;

    var examLockBarHtml = isUserExam
      ? '<div class="exam-lock-bar" role="status">' +
          '<div class="exam-lock-pill">' +
            '<span aria-hidden="true">🔒</span>' +
            '<span>' + (inFullscreen ? 'Fullscreen Exam Lock Active' : 'Fullscreen Required') + ' · Do Not Switch Tabs</span>' +
          '</div>' +
          '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">' +
            '<span>Tab Switches: ' + tabSwitches + ' / ' + maxSwitches + '</span>' +
            (!inFullscreen
              ? '<button type="button" class="btn btn-primary btn-sm" id="enter-fullscreen-btn">Enter Fullscreen</button>'
              : '') +
          '</div>' +
        '</div>'
      : '';

    var overlayHtml = '';
    if (isUserExam && lockAlert) {
      overlayHtml =
        '<div class="lock-overlay" role="alertdialog" aria-modal="true" aria-labelledby="lock-overlay-title">' +
          '<div class="lock-overlay-card">' +
            '<div class="lock-overlay-icon" aria-hidden="true">' +
              '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
                '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>' +
                '<line x1="12" y1="9" x2="12" y2="13"></line>' +
                '<line x1="12" y1="17" x2="12.01" y2="17"></line>' +
              '</svg>' +
            '</div>' +
            '<h2 id="lock-overlay-title" style="margin:0 0 8px;">' +
              (lockAlert.type === 'tab_switch' ? 'Tab Switch Detected!' : 'Fullscreen Mode Required') +
            '</h2>' +
            '<p style="color:var(--text-secondary); margin:0 0 20px;">' + esc(lockAlert.message) + '</p>' +
            '<button type="button" class="btn btn-primary btn-lg" id="dismiss-lock-btn" style="width:100%;">' +
              (inFullscreen ? 'Return to Quiz' : 'Re-enter Fullscreen & Continue') +
            '</button>' +
          '</div>' +
        '</div>';
    }

    container.innerHTML =
      examLockBarHtml +
      '<div class="quiz-progress-header">' +
        '<div class="quiz-progress-top">' +
          '<div>' +
            '<span class="badge badge-accent">Question ' + (currentIndex + 1) + ' of ' + total + '</span>' +
            '<span class="field-meta" style="margin-left: 10px;">' + answeredCount + ' of ' + total + ' answered</span>' +
          '</div>' +
          (!isUserExam
            ? '<button type="button" class="btn btn-ghost btn-sm" id="exit-to-review-btn">Edit Questions</button>'
            : '<span class="badge badge-neutral">' + esc(state.auth.displayName || 'Learner') + '</span>') +
        '</div>' +
        '<div class="progress-track" role="progressbar" aria-valuenow="' + (currentIndex + 1) + '" aria-valuemin="1" aria-valuemax="' + total + '" aria-label="Quiz progress">' +
          '<div class="progress-fill" style="width: ' + progressPct + '%;"></div>' +
        '</div>' +
        '<div class="question-dots" role="navigation" aria-label="Jump to question">' +
          quiz.questions.map(function (q, idx) {
            var isCurrent = idx === currentIndex;
            var isAnswered = typeof state.session.answers[q.id] === 'number';
            var cls = 'q-dot' + (isCurrent ? ' is-current' : isAnswered ? ' is-answered' : '');
            return '<button type="button" class="' + cls + '" data-jump-index="' + idx + '" aria-label="Question ' + (idx + 1) + (isAnswered ? ', answered' : ', unanswered') + '"' + (isCurrent ? ' aria-current="step"' : '') + '>' + (idx + 1) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +

      '<section class="card quiz-question-card" aria-labelledby="active-question-prompt">' +
        '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">' +
          '<span class="badge badge-neutral">' + (isTF ? 'True / False' : 'Multiple Choice') + '</span>' +
          '<span class="field-meta">' + esc(quiz.title) + '</span>' +
        '</div>' +

        '<h1 id="active-question-prompt" class="quiz-question-text" style="white-space: pre-line;">' + esc(question.prompt) + '</h1>' +

        '<div class="answer-options-list" role="radiogroup" aria-labelledby="active-question-prompt">' +
          question.options.map(function (opt, optIdx) {
            var selected = hasSelection && selectedIdx === optIdx;
            var letter = isTF ? (optIdx === 0 ? 'T' : 'F') : String.fromCharCode(65 + optIdx);
            return (
              '<button type="button" role="radio" aria-checked="' + (selected ? 'true' : 'false') + '" ' +
                'class="answer-option-btn' + (selected ? ' is-selected' : '') + '" data-option-index="' + optIdx + '">' +
                '<span class="option-letter" aria-hidden="true">' + letter + '</span>' +
                '<span class="option-text">' + esc(opt) + '</span>' +
              '</button>'
            );
          }).join('') +
        '</div>' +

        '<div class="quiz-nav-footer">' +
          '<button type="button" class="btn btn-secondary" id="prev-question-btn"' + (currentIndex === 0 ? ' disabled' : '') + '>← Back</button>' +
          '<div style="display:flex; align-items:center; gap:10px;">' +
            (isLast
              ? '<button type="button" class="btn btn-primary btn-lg" id="finish-quiz-btn">Finish Quiz (' + answeredCount + '/' + total + ')</button>'
              : '<button type="button" class="btn btn-primary" id="next-question-btn">Next →</button>') +
          '</div>' +
        '</div>' +
      '</section>' +
      overlayHtml;

    var exitReviewBtn = container.querySelector('#exit-to-review-btn');
    if (exitReviewBtn) {
      exitReviewBtn.addEventListener('click', handlers.onBackToReview);
    }

    var enterFsBtn = container.querySelector('#enter-fullscreen-btn');
    if (enterFsBtn) {
      enterFsBtn.addEventListener('click', handlers.onRequestFullscreen);
    }

    var dismissLockBtn = container.querySelector('#dismiss-lock-btn');
    if (dismissLockBtn) {
      dismissLockBtn.addEventListener('click', handlers.onDismissLockAlert);
    }

    container.querySelectorAll('[data-jump-index]').forEach(function (dot) {
      dot.addEventListener('click', function () {
        handlers.onGoToQuestion(Number(dot.getAttribute('data-jump-index')));
      });
    });

    var optionButtons = Array.prototype.slice.call(container.querySelectorAll('[data-option-index]'));
    optionButtons.forEach(function (btn, idx) {
      btn.addEventListener('click', function () {
        handlers.onSelectAnswer(question.id, idx);
      });
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          var nextIdx = (idx + 1) % optionButtons.length;
          optionButtons[nextIdx].focus();
          handlers.onSelectAnswer(question.id, nextIdx);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var prevIdx = (idx - 1 + optionButtons.length) % optionButtons.length;
          optionButtons[prevIdx].focus();
          handlers.onSelectAnswer(question.id, prevIdx);
        }
      });
    });

    container.querySelector('#prev-question-btn').addEventListener('click', function () {
      handlers.onGoToQuestion(currentIndex - 1);
    });

    var nextBtn = container.querySelector('#next-question-btn');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        handlers.onGoToQuestion(currentIndex + 1);
      });
    }

    var finishBtn = container.querySelector('#finish-quiz-btn');
    if (finishBtn) {
      finishBtn.addEventListener('click', handlers.onFinishQuiz);
    }
  }

  QuizApp.QuizView = {
    renderQuiz: renderQuiz
  };
})(window);
