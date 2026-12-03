(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var currentFilter = 'all';

  function formatDuration(ms) {
    if (!ms || ms < 0) return '0s';
    var totalSeconds = Math.max(1, Math.round(ms / 1000));
    var mins = Math.floor(totalSeconds / 60);
    var secs = totalSeconds % 60;
    return mins > 0 ? mins + 'm ' + secs + 's' : secs + 's';
  }

  function renderResults(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var quiz = state.quiz;

    if (!quiz || !quiz.questions.length) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<h3>No results to show</h3>' +
          '<p>Create and complete a quiz to see your score and explanations.</p>' +
          '<button type="button" class="btn btn-primary" id="results-new-btn">Create a Quiz</button>' +
        '</div>';
      container.querySelector('#results-new-btn').addEventListener('click', handlers.onCreateNew);
      return;
    }

    var total = quiz.questions.length;
    var correctCount = 0;

    var evaluated = quiz.questions.map(function (q, idx) {
      var userIdx = state.session.answers[q.id];
      var answered = typeof userIdx === 'number';
      var isCorrect = answered && userIdx === q.correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        index: idx,
        question: q,
        userIdx: userIdx,
        answered: answered,
        isCorrect: isCorrect
      };
    });

    var percent = Math.round((correctCount / total) * 100);
    var duration = state.session.completedAt && state.session.startedAt
      ? formatDuration(state.session.completedAt - state.session.startedAt)
      : '—';

    var verdict =
      percent >= 90
        ? 'Outstanding mastery!'
        : percent >= 70
          ? 'Great job! Solid understanding.'
          : percent >= 50
            ? 'Good effort — review the explanations below.'
            : 'Keep practicing — check each explanation to level up.';

    var filtered = evaluated.filter(function (item) {
      if (currentFilter === 'correct') return item.isCorrect;
      if (currentFilter === 'incorrect') return !item.isCorrect;
      return true;
    });

    var isUser = state.auth && state.auth.role === 'user';
    var autoSubBanner = state.session.autoSubmitted
      ? '<div class="banner banner-error" role="alert" style="margin-bottom:18px;">' +
          '<div class="banner-content">' +
            '<div class="banner-title">Quiz Auto-Submitted</div>' +
            '<p>Your quiz was automatically submitted because you switched tabs or left the exam window ' + (state.session.tabSwitches || 0) + ' times.</p>' +
          '</div>' +
        '</div>'
      : '';

    var integrityText = isUser
      ? ' · Tab switches: ' + (state.session.tabSwitches || 0) + (state.session.fullscreenExits ? ' · Fullscreen exits: ' + state.session.fullscreenExits : '')
      : '';

    var actionsHtml = isUser
      ? '<div class="results-actions">' +
          '<button type="button" class="btn btn-primary" id="new-quiz-btn">← Back to Available Quizzes</button>' +
        '</div>'
      : '<div class="results-actions">' +
          '<button type="button" class="btn btn-primary" id="try-again-btn">↻ Try Again</button>' +
          '<button type="button" class="btn btn-secondary" id="edit-quiz-btn">Edit Questions</button>' +
          '<button type="button" class="btn btn-ghost" id="new-quiz-btn">← Admin Studio</button>' +
        '</div>';

    var userLockNotice = isUser
      ? '<div class="banner banner-warning" style="margin-bottom:18px;">' +
          '<div class="banner-content">' +
            '<p>Your quiz attempt has been recorded. Retakes are disabled — only an <strong>Admin</strong> can grant access for a 2nd attempt.</p>' +
          '</div>' +
        '</div>'
      : '';

    container.innerHTML =
      autoSubBanner +
      userLockNotice +
      '<section class="card" aria-label="Quiz results summary">' +
        '<div class="results-hero">' +
          '<div class="score-ring-card">' +
            '<div class="score-badge-box" aria-label="Score ' + correctCount + ' out of ' + total + ', ' + percent + ' percent">' +
              '<span class="score-percent">' + percent + '%</span>' +
              '<span class="score-fraction">' + correctCount + ' / ' + total + '</span>' +
            '</div>' +
            '<div>' +
              '<h1 class="page-title" style="font-size:1.45rem; margin-bottom:4px;">' + esc(verdict) + '</h1>' +
              '<p class="page-subtitle">' + esc(quiz.title) + ' · Completed in ' + esc(duration) + esc(integrityText) + '</p>' +
            '</div>' +
          '</div>' +
          actionsHtml +
        '</div>' +

        '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; border-top:1px solid var(--border-subtle); padding-top:18px;">' +
          '<h2 style="margin:0; font-size:1.08rem;">Answer Review &amp; Explanations</h2>' +
          '<div class="segmented-control" role="tablist" aria-label="Filter reviewed questions">' +
            '<button type="button" role="tab" class="segmented-btn' + (currentFilter === 'all' ? ' is-selected' : '') + '" aria-selected="' + (currentFilter === 'all') + '" data-filter="all">All (' + total + ')</button>' +
            '<button type="button" role="tab" class="segmented-btn' + (currentFilter === 'incorrect' ? ' is-selected' : '') + '" aria-selected="' + (currentFilter === 'incorrect') + '" data-filter="incorrect">Incorrect (' + (total - correctCount) + ')</button>' +
            '<button type="button" role="tab" class="segmented-btn' + (currentFilter === 'correct' ? ' is-selected' : '') + '" aria-selected="' + (currentFilter === 'correct') + '" data-filter="correct">Correct (' + correctCount + ')</button>' +
          '</div>' +
        '</div>' +

        '<div class="results-breakdown">' +
          (filtered.length === 0
            ? '<div class="empty-state" style="padding:28px;"><p style="margin:0;">No questions match this filter.</p></div>'
            : filtered.map(function (item) {
                var q = item.question;
                var userAnswerText = item.answered ? q.options[item.userIdx] : 'No answer selected';
                var correctAnswerText = q.options[q.correctIndex];
                return (
                  '<article class="result-item ' + (item.isCorrect ? 'is-correct' : 'is-wrong') + '">' +
                    '<div class="result-item-head">' +
                      '<span class="field-meta" style="font-weight:700;">Question ' + (item.index + 1) + '</span>' +
                      '<span class="badge ' + (item.isCorrect ? 'badge-success' : 'badge-danger') + '">' +
                        (item.isCorrect ? '✓ Correct' : item.answered ? '✕ Incorrect' : '− Skipped') +
                      '</span>' +
                    '</div>' +
                    '<p class="result-question" style="white-space: pre-line;">' + esc(q.prompt) + '</p>' +
                    '<div class="result-answers-grid">' +
                      '<div class="result-answer-box">' +
                        '<strong>Your Answer</strong>' +
                        '<span>' + esc(userAnswerText) + '</span>' +
                      '</div>' +
                      '<div class="result-answer-box">' +
                        '<strong>Correct Answer</strong>' +
                        '<span>' + esc(correctAnswerText) + '</span>' +
                      '</div>' +
                    '</div>' +
                    '<p class="result-explanation"><strong>Explanation:</strong> ' + esc(q.explanation || 'No explanation provided.') + '</p>' +
                  '</article>'
                );
              }).join('')) +
        '</div>' +
      '</section>';

    var tryAgainBtn = container.querySelector('#try-again-btn');
    if (tryAgainBtn) {
      tryAgainBtn.addEventListener('click', function () {
        currentFilter = 'all';
        handlers.onTryAgain();
      });
    }
    var editQuizBtn = container.querySelector('#edit-quiz-btn');
    if (editQuizBtn) editQuizBtn.addEventListener('click', handlers.onEditQuiz);
    container.querySelector('#new-quiz-btn').addEventListener('click', function () {
      currentFilter = 'all';
      handlers.onCreateNew();
    });

    container.querySelectorAll('[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentFilter = btn.getAttribute('data-filter');
        renderResults(container, state, handlers);
      });
    });
  }

  QuizApp.ResultsView = {
    renderResults: renderResults
  };
})(window);
