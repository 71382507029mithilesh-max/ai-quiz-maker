(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function renderReview(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var quiz = state.quiz;

    if (!quiz) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<h3>No quiz loaded yet</h3>' +
          '<p>Generate a quiz from a topic or pasted source text first.</p>' +
          '<button type="button" class="btn btn-primary" id="go-create-btn">Create a Quiz</button>' +
        '</div>';
      container.querySelector('#go-create-btn').addEventListener('click', handlers.onBackToCreate);
      return;
    }

    var validation = QuizApp.Validation.validateQuizQuestions(quiz.questions);
    var isMock = !quiz.generatorMeta || quiz.generatorMeta.mode === 'mock';
    var diffLabel = quiz.difficulty.charAt(0).toUpperCase() + quiz.difficulty.slice(1);

    var validationBanner = !validation.isValid
      ? '<div id="review-validation-banner" class="banner banner-error" role="alert" style="margin-bottom: 18px;">' +
          '<div class="banner-content">' +
            '<div class="banner-title">Review needed before starting</div>' +
            '<p>' + esc(validation.quizError) + '</p>' +
          '</div>' +
        '</div>'
      : '';

    var bodyHtml;
    if (quiz.questions.length === 0) {
      bodyHtml =
        '<div class="empty-state">' +
          '<div class="empty-state-icon" aria-hidden="true">' +
            '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
              '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>' +
              '<polyline points="14 2 14 8 20 8"></polyline>' +
              '<line x1="9" y1="15" x2="15" y2="15"></line>' +
            '</svg>' +
          '</div>' +
          '<h3>No questions in this quiz</h3>' +
          '<p>Empty quizzes cannot be started. Add a new question manually or regenerate questions from your setup.</p>' +
          '<div class="empty-state-actions">' +
            '<button type="button" class="btn btn-primary" id="empty-add-question-btn">+ Add Question</button>' +
            '<button type="button" class="btn btn-secondary" id="empty-regenerate-btn">Regenerate Quiz</button>' +
          '</div>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="question-editor-list">' +
          quiz.questions.map(function (q, qIndex) {
            var qErrors = validation.byQuestionId[q.id] || [];
            var hasErr = qErrors.length > 0;
            var isTF = q.type === 'true_false';

            return (
              '<article class="editor-card' + (hasErr ? ' has-error' : '') + '" data-qid="' + esc(q.id) + '" aria-label="Question ' + (qIndex + 1) + '">' +
                '<div class="editor-card-header">' +
                  '<div class="editor-card-title">' +
                    '<span>Question ' + (qIndex + 1) + '</span>' +
                    '<select class="input-control q-type-select" style="width:auto; padding:5px 10px; font-size:0.84rem;" aria-label="Question ' + (qIndex + 1) + ' type">' +
                      '<option value="multiple_choice"' + (!isTF ? ' selected' : '') + '>Multiple Choice</option>' +
                      '<option value="true_false"' + (isTF ? ' selected' : '') + '>True / False</option>' +
                    '</select>' +
                  '</div>' +
                  '<div class="editor-card-controls">' +
                    '<button type="button" class="icon-btn move-up-btn" title="Move up" aria-label="Move question ' + (qIndex + 1) + ' up"' + (qIndex === 0 ? ' disabled' : '') + '>↑</button>' +
                    '<button type="button" class="icon-btn move-down-btn" title="Move down" aria-label="Move question ' + (qIndex + 1) + ' down"' + (qIndex === quiz.questions.length - 1 ? ' disabled' : '') + '>↓</button>' +
                    '<button type="button" class="icon-btn btn-danger-ghost delete-q-btn" title="Delete question" aria-label="Delete question ' + (qIndex + 1) + '">✕</button>' +
                  '</div>' +
                '</div>' +

                (hasErr
                  ? '<div class="field-error" role="alert" style="margin-bottom:10px;">' + esc(qErrors.join(' ')) + '</div>'
                  : '') +

                '<div class="field-group">' +
                  '<label class="field-label" for="prompt-' + esc(q.id) + '">Question Prompt</label>' +
                  '<textarea id="prompt-' + esc(q.id) + '" class="input-control q-prompt-input" style="min-height:74px;">' + esc(q.prompt) + '</textarea>' +
                '</div>' +

                '<div class="field-group" style="margin-top:14px;">' +
                  '<span class="field-label">Answer Options (select the correct one)</span>' +
                  '<div class="options-editor-list">' +
                    q.options.map(function (opt, optIdx) {
                      var letter = isTF ? (optIdx === 0 ? 'T' : 'F') : String.fromCharCode(65 + optIdx);
                      var checked = q.correctIndex === optIdx;
                      return (
                        '<div class="option-editor-row">' +
                          '<label class="correct-radio-wrap">' +
                            '<input type="radio" name="correct-' + esc(q.id) + '" class="q-correct-radio" value="' + optIdx + '"' + (checked ? ' checked' : '') + ' />' +
                            '<span>' + letter + '</span>' +
                          '</label>' +
                          '<input type="text" class="input-control q-option-input" data-opt-index="' + optIdx + '" ' +
                            'value="' + esc(opt) + '" ' +
                            (isTF ? 'readonly aria-label="True or False option"' : 'aria-label="Option ' + letter + '"') + ' />' +
                        '</div>'
                      );
                    }).join('') +
                  '</div>' +
                '</div>' +

                '<div class="field-group" style="margin-top:14px;">' +
                  '<label class="field-label" for="exp-' + esc(q.id) + '">Brief Explanation</label>' +
                  '<input id="exp-' + esc(q.id) + '" type="text" class="input-control q-exp-input" placeholder="Why this answer is correct..." value="' + esc(q.explanation) + '" />' +
                '</div>' +
              '</article>'
            );
          }).join('') +
        '</div>';
    }

    var isPublished = quiz.status === 'published';
    var topActionsHtml =
      '<div class="review-actions">' +
        '<button type="button" class="btn btn-secondary" id="add-question-btn">+ Add Question</button>' +
        '<button type="button" class="btn btn-secondary" id="save-draft-btn"' + (!validation.isValid ? ' disabled' : '') + '>Save Draft</button>' +
        '<button type="button" class="btn btn-primary" id="publish-quiz-btn"' + (!validation.isValid ? ' disabled' : '') + '>' + (isPublished ? 'Update Published Quiz' : 'Publish to Users') + '</button>' +
      '</div>';

    container.innerHTML =
      '<div class="review-toolbar">' +
        '<div style="flex:1; min-width:240px;">' +
          '<label class="sr-only" for="quiz-title-input">Quiz Title</label>' +
          '<input id="quiz-title-input" type="text" class="input-control" style="font-size:1.25rem; font-weight:700; padding:8px 12px;" value="' + esc(quiz.title) + '" />' +
          '<div class="review-meta-row">' +
            '<span class="badge ' + (isPublished ? 'badge-success' : 'badge-mock') + '">' + (isPublished ? 'Published' : 'Draft') + '</span>' +
            '<span class="badge ' + (isMock ? 'badge-mock' : 'badge-live') + '">' + esc((quiz.generatorMeta && quiz.generatorMeta.label) || 'Smart Mock Generator') + '</span>' +
            '<span class="badge badge-neutral">' + esc(diffLabel) + '</span>' +
            '<span class="badge badge-accent">' + quiz.questions.length + ' ' + (quiz.questions.length === 1 ? 'Question' : 'Questions') + '</span>' +
          '</div>' +
        '</div>' +
        topActionsHtml +
      '</div>' +
      validationBanner +
      bodyHtml +
      '<div class="review-footer-bar">' +
        '<div style="display:flex; gap:8px; flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-ghost" id="back-to-library-btn">← Admin Studio</button>' +
          '<button type="button" class="btn btn-ghost" id="back-to-create-btn">← Back to Setup</button>' +
        '</div>' +
        '<div style="display:flex; gap:10px; flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-secondary" id="regenerate-btn">Regenerate</button>' +
          '<button type="button" class="btn btn-secondary" id="preview-quiz-btn"' + (!validation.isValid ? ' disabled' : '') + '>Preview Quiz</button>' +
          '<button type="button" class="btn btn-primary btn-lg" id="bottom-publish-quiz-btn"' + (!validation.isValid ? ' disabled' : '') + '>' + (isPublished ? 'Save &amp; Keep Published' : 'Develop &amp; Publish (' + quiz.questions.length + ')') + '</button>' +
        '</div>' +
      '</div>';

    // Bind toolbar & footer
    container.querySelector('#quiz-title-input').addEventListener('input', function (e) {
      handlers.onUpdateTitle(e.target.value);
    });

    container.querySelector('#add-question-btn').addEventListener('click', handlers.onAddQuestion);
    container.querySelector('#back-to-library-btn').addEventListener('click', handlers.onBackToAdminDashboard);
    container.querySelector('#back-to-create-btn').addEventListener('click', handlers.onBackToCreate);
    container.querySelector('#regenerate-btn').addEventListener('click', handlers.onRegenerate);

    var saveDraftBtn = container.querySelector('#save-draft-btn');
    var topPublishBtn = container.querySelector('#publish-quiz-btn');
    var bottomPublishBtn = container.querySelector('#bottom-publish-quiz-btn');
    var previewBtn = container.querySelector('#preview-quiz-btn');
    if (saveDraftBtn) saveDraftBtn.addEventListener('click', handlers.onSaveDraft);
    if (topPublishBtn) topPublishBtn.addEventListener('click', handlers.onPublishQuiz);
    if (bottomPublishBtn) bottomPublishBtn.addEventListener('click', handlers.onPublishQuiz);
    if (previewBtn) previewBtn.addEventListener('click', handlers.onStartQuiz);

    var emptyAdd = container.querySelector('#empty-add-question-btn');
    if (emptyAdd) emptyAdd.addEventListener('click', handlers.onAddQuestion);

    var emptyRegen = container.querySelector('#empty-regenerate-btn');
    if (emptyRegen) emptyRegen.addEventListener('click', handlers.onRegenerate);

    // Bind per-question editors
    container.querySelectorAll('.editor-card').forEach(function (card) {
      var qid = card.getAttribute('data-qid');

      card.querySelector('.q-type-select').addEventListener('change', function (e) {
        handlers.onChangeQuestionType(qid, e.target.value);
      });

      card.querySelector('.move-up-btn').addEventListener('click', function () {
        handlers.onMoveQuestion(qid, -1);
      });

      card.querySelector('.move-down-btn').addEventListener('click', function () {
        handlers.onMoveQuestion(qid, 1);
      });

      card.querySelector('.delete-q-btn').addEventListener('click', function () {
        handlers.onDeleteQuestion(qid);
      });

      card.querySelector('.q-prompt-input').addEventListener('input', function (e) {
        handlers.onEditQuestionField(qid, { prompt: e.target.value });
      });

      card.querySelectorAll('.q-correct-radio').forEach(function (radio) {
        radio.addEventListener('change', function (e) {
          handlers.onEditQuestionField(qid, { correctIndex: Number(e.target.value) }, true);
        });
      });

      card.querySelectorAll('.q-option-input').forEach(function (optInput) {
        optInput.addEventListener('input', function (e) {
          var idx = Number(optInput.getAttribute('data-opt-index'));
          handlers.onEditOption(qid, idx, e.target.value);
        });
      });

      card.querySelector('.q-exp-input').addEventListener('input', function (e) {
        handlers.onEditQuestionField(qid, { explanation: e.target.value });
      });
    });
  }

  QuizApp.ReviewView = {
    renderReview: renderReview
  };
})(window);
