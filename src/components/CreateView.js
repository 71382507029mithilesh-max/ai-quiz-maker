(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var SAMPLE_TOPICS = [
    'Photosynthesis',
    'JavaScript Promises',
    'Solar System'
  ];

  var SAMPLE_PASSAGE =
    'Photosynthesis is the biological process used by plants, algae, and certain bacteria to convert light energy into chemical energy. ' +
    'Inside plant cells, chloroplasts contain the green pigment chlorophyll, which absorbs blue and red sunlight. ' +
    'During the light-dependent reactions in the thylakoid membranes, water molecules are split to release oxygen gas while producing ATP and NADPH. ' +
    'In the Calvin cycle inside the stroma, the enzyme RuBisCO helps fix carbon dioxide into glucose molecules that fuel plant growth.';

  function renderCreate(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var cfg = state.config;
    var errs = state.createErrors || {};
    var isLive = state.aiSettings.provider !== 'mock';

    var errorBannerHtml = '';
    if (state.generationError) {
      errorBannerHtml =
        '<div class="banner banner-error" role="alert" style="margin-bottom: 18px;">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
            '<circle cx="12" cy="12" r="10"></circle>' +
            '<line x1="12" y1="8" x2="12" y2="12"></line>' +
            '<line x1="12" y1="16" x2="12.01" y2="16"></line>' +
          '</svg>' +
          '<div class="banner-content">' +
            '<div class="banner-title">Could not generate quiz</div>' +
            '<p>' + esc(state.generationError) + '</p>' +
            '<div class="banner-actions">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="retry-generate-btn">Retry</button>' +
              (isLive
                ? '<button type="button" class="btn btn-primary btn-sm" id="fallback-mock-btn">Use Smart Mock Generator Instead</button>'
                : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }

    var providerNoticeHtml = isLive
      ? '<div class="banner" style="margin-bottom: 18px;">' +
          '<span class="badge badge-live">Live AI Connected</span>' +
          '<div class="banner-content">' +
            '<p>Using <strong>' + esc(state.aiSettings.provider === 'gemini' ? 'Google Gemini' : 'OpenAI-Compatible') + '</strong> (' + esc(state.aiSettings.model || 'default model') + '). <button type="button" class="btn btn-ghost btn-sm" id="inline-settings-btn" style="padding: 2px 8px;">Change</button></p>' +
          '</div>' +
        '</div>'
      : '<div class="banner banner-warning" style="margin-bottom: 18px;">' +
          '<span class="badge badge-mock">Mock Mode</span>' +
          '<div class="banner-content">' +
            '<p>No external AI key configured — using the built-in <strong>Smart Mock Generator</strong> so everything works offline. <button type="button" class="btn btn-ghost btn-sm" id="inline-settings-btn" style="padding: 2px 8px; text-decoration: underline;">Connect AI API</button></p>' +
          '</div>' +
        '</div>';

    var sourceInputHtml;
    if (cfg.sourceType === 'topic') {
      sourceInputHtml =
        '<div class="field-group">' +
          '<div class="field-header-row">' +
            '<label class="field-label" for="topic-input">Quiz Topic</label>' +
            '<span class="field-meta">' + cfg.topic.trim().length + ' / 160 chars</span>' +
          '</div>' +
          '<input id="topic-input" type="text" class="input-control' + (errs.sourceInput ? ' is-invalid' : '') + '" ' +
            'placeholder="e.g., Photosynthesis, World War II, JavaScript Promises" ' +
            'value="' + esc(cfg.topic) + '" aria-describedby="' + (errs.sourceInput ? 'source-error' : 'topic-samples') + '" />' +
          (errs.sourceInput
            ? '<p id="source-error" class="field-error" role="alert">' + esc(errs.sourceInput) + '</p>'
            : '<div id="topic-samples" class="sample-chips">' +
                '<span class="sample-label">Try a topic:</span>' +
                SAMPLE_TOPICS.map(function (t) {
                  return '<button type="button" class="sample-btn" data-sample-topic="' + esc(t) + '">' + esc(t) + '</button>';
                }).join('') +
              '</div>') +
        '</div>';
    } else if (cfg.sourceType === 'file') {
      var uploaded = cfg.uploadedFile;
      sourceInputHtml =
        '<div class="field-group">' +
          '<div class="field-header-row">' +
            '<span class="field-label">Document or File</span>' +
            '<span class="field-meta">TXT, MD, DOCX, PDF, HTML, CSV, RTF, JSON (max 10 MB)</span>' +
          '</div>' +
          '<input id="document-file-input" type="file" class="sr-only" ' +
            'accept=".txt,.md,.markdown,.csv,.json,.html,.htm,.rtf,.docx,.pdf" />' +
          (state.fileParsing
            ? '<div class="dropzone is-busy" role="status" aria-live="polite">' +
                '<div class="spinner" style="width:28px; height:28px; margin-bottom:10px;"></div>' +
                '<div class="dropzone-title">Analyzing your document...</div>' +
                '<div class="dropzone-sub">Preparing key points in the background</div>' +
              '</div>'
            : uploaded
              ? '<div class="file-summary-card">' +
                  '<div class="file-summary-left">' +
                    '<span class="badge badge-accent">' + esc(uploaded.fileType) + '</span>' +
                    '<div>' +
                      '<div class="file-summary-name">' + esc(uploaded.fileName) + '</div>' +
                      '<div class="file-summary-meta">' + esc(uploaded.formattedSize) + ' · Ready — AI will extract key points automatically</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="file-summary-actions">' +
                    '<button type="button" class="btn btn-secondary btn-sm" id="replace-file-btn">Replace File</button>' +
                    '<button type="button" class="btn btn-danger-ghost btn-sm" id="remove-file-btn">Remove</button>' +
                  '</div>' +
                '</div>'
              : '<div id="document-dropzone" class="dropzone' + (errs.sourceInput || state.fileError ? ' is-invalid' : '') + '" tabindex="0" role="button" aria-label="Upload a document or drop a file here">' +
                  '<div class="dropzone-icon" aria-hidden="true">' +
                    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>' +
                      '<polyline points="17 8 12 3 7 8"></polyline>' +
                      '<line x1="12" y1="3" x2="12" y2="15"></line>' +
                    '</svg>' +
                  '</div>' +
                  '<div class="dropzone-title">Drag &amp; drop a document here, or <span class="dropzone-browse">browse files</span></div>' +
                  '<div class="dropzone-sub">Supports Word (.docx), PDF (.pdf), Markdown, Plain Text, HTML, CSV, RTF, and JSON</div>' +
                '</div>') +
          (state.fileError
            ? '<p class="field-error" role="alert">' + esc(state.fileError) + '</p>'
            : '') +
          (errs.sourceInput && !state.fileError
            ? '<p id="source-error" class="field-error" role="alert">' + esc(errs.sourceInput) + '</p>'
            : '') +
        '</div>';
    } else {
      sourceInputHtml =
        '<div class="field-group">' +
          '<div class="field-header-row">' +
            '<label class="field-label" for="source-text-input">Source Text</label>' +
            '<span class="field-meta">' + cfg.sourceText.trim().length + ' chars (min 40)</span>' +
          '</div>' +
          '<textarea id="source-text-input" class="input-control' + (errs.sourceInput ? ' is-invalid' : '') + '" ' +
            'placeholder="Paste study notes, an article excerpt, or a documentation snippet..." ' +
            'aria-describedby="' + (errs.sourceInput ? 'source-error' : 'text-samples') + '">' + esc(cfg.sourceText) + '</textarea>' +
          (errs.sourceInput
            ? '<p id="source-error" class="field-error" role="alert">' + esc(errs.sourceInput) + '</p>'
            : '<div id="text-samples" class="sample-chips">' +
                '<span class="sample-label">Need sample text?</span>' +
                '<button type="button" class="sample-btn" id="load-sample-text-btn">Insert Biology Passage</button>' +
              '</div>') +
        '</div>';
    }

    var presetCounts = [3, 5, 10, 15];

    container.innerHTML =
      '<div class="page-intro">' +
        '<h1 class="page-title">Create a Quiz</h1>' +
        '<p class="page-subtitle">Start from a topic, paste study text, or upload a document, then review and customize every question.</p>' +
      '</div>' +
      errorBannerHtml +
      providerNoticeHtml +
      '<section class="card" aria-label="Quiz setup form">' +
        '<form id="create-quiz-form" class="form-stack" novalidate>' +
          '<div class="field-group">' +
            '<span class="field-label" id="source-mode-label">Input Source</span>' +
            '<div class="segmented-control" role="tablist" aria-labelledby="source-mode-label">' +
              '<button type="button" role="tab" class="segmented-btn' + (cfg.sourceType === 'topic' ? ' is-selected' : '') + '" ' +
                'aria-selected="' + (cfg.sourceType === 'topic' ? 'true' : 'false') + '" data-source-type="topic">Enter Topic</button>' +
              '<button type="button" role="tab" class="segmented-btn' + (cfg.sourceType === 'text' ? ' is-selected' : '') + '" ' +
                'aria-selected="' + (cfg.sourceType === 'text' ? 'true' : 'false') + '" data-source-type="text">Paste Source Text</button>' +
              '<button type="button" role="tab" class="segmented-btn' + (cfg.sourceType === 'file' ? ' is-selected' : '') + '" ' +
                'aria-selected="' + (cfg.sourceType === 'file' ? 'true' : 'false') + '" data-source-type="file">Upload Document</button>' +
            '</div>' +
          '</div>' +

          sourceInputHtml +

          '<div class="field-group">' +
            '<label class="field-label" for="question-count-input">Number of Questions</label>' +
            '<div class="count-row">' +
              presetCounts.map(function (num) {
                var selected = Number(cfg.questionCount) === num;
                return '<button type="button" class="count-chip' + (selected ? ' is-selected' : '') + '" data-count="' + num + '" aria-pressed="' + selected + '">' + num + '</button>';
              }).join('') +
              '<input id="question-count-input" type="number" min="1" max="20" class="input-control count-custom-input' + (errs.questionCount ? ' is-invalid' : '') + '" ' +
                'value="' + esc(cfg.questionCount) + '" aria-label="Custom number of questions (1 to 20)" />' +
              '<span class="field-hint">1 to 20 questions</span>' +
            '</div>' +
            (errs.questionCount ? '<p class="field-error" role="alert">' + esc(errs.questionCount) + '</p>' : '') +
          '</div>' +

          '<div class="config-grid">' +
            '<div class="field-group">' +
              '<span class="field-label">Difficulty</span>' +
              '<div class="pill-grid" role="group" aria-label="Difficulty level">' +
                [
                  { id: 'easy', title: 'Easy', sub: 'Core recall' },
                  { id: 'medium', title: 'Medium', sub: 'Applied' },
                  { id: 'hard', title: 'Hard', sub: 'Deep insight' }
                ].map(function (d) {
                  var active = cfg.difficulty === d.id;
                  return '<button type="button" class="choice-pill' + (active ? ' is-selected' : '') + '" data-difficulty="' + d.id + '" aria-pressed="' + active + '">' +
                    '<span class="choice-pill-title">' + d.title + '</span>' +
                    '<span class="choice-pill-sub">' + d.sub + '</span>' +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>' +

            '<div class="field-group">' +
              '<span class="field-label">Question Types</span>' +
              '<div class="pill-grid" role="group" aria-label="Question type">' +
                [
                  { id: 'multiple_choice', title: 'Multiple Choice', sub: '4 options' },
                  { id: 'true_false', title: 'True / False', sub: '2 options' },
                  { id: 'mix', title: 'Mix', sub: 'Balanced' }
                ].map(function (qt) {
                  var active = cfg.questionType === qt.id;
                  return '<button type="button" class="choice-pill' + (active ? ' is-selected' : '') + '" data-qtype="' + qt.id + '" aria-pressed="' + active + '">' +
                    '<span class="choice-pill-title">' + qt.title + '</span>' +
                    '<span class="choice-pill-sub">' + qt.sub + '</span>' +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div style="display:flex; justify-content:flex-end; padding-top:4px;">' +
            '<button type="submit" class="btn btn-primary btn-lg" id="generate-quiz-btn">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
                '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>' +
              '</svg>' +
              'Generate Quiz Questions' +
            '</button>' +
          '</div>' +
        '</form>' +
      '</section>';

    // Bind events
    var inlineSettings = container.querySelector('#inline-settings-btn');
    if (inlineSettings) {
      inlineSettings.addEventListener('click', handlers.onOpenSettings);
    }

    var retryBtn = container.querySelector('#retry-generate-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', handlers.onGenerate);
    }

    var fallbackBtn = container.querySelector('#fallback-mock-btn');
    if (fallbackBtn) {
      fallbackBtn.addEventListener('click', handlers.onFallbackToMock);
    }

    container.querySelectorAll('[data-source-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onConfigChange({ sourceType: btn.getAttribute('data-source-type') }, true);
      });
    });

    var topicInput = container.querySelector('#topic-input');
    if (topicInput) {
      topicInput.addEventListener('input', function (e) {
        handlers.onConfigChange({ topic: e.target.value }, false);
        var meta = container.querySelector('.field-meta');
        if (meta) meta.textContent = e.target.value.trim().length + ' / 160 chars';
      });
    }

    var textInput = container.querySelector('#source-text-input');
    if (textInput) {
      textInput.addEventListener('input', function (e) {
        handlers.onConfigChange({ sourceText: e.target.value }, false);
        var meta = container.querySelector('.field-meta');
        if (meta) meta.textContent = e.target.value.trim().length + ' chars (min 40)';
      });
    }

    var fileInput = container.querySelector('#document-file-input');
    var dropzone = container.querySelector('#document-dropzone');
    if (fileInput) {
      fileInput.addEventListener('change', function (e) {
        if (e.target.files && e.target.files[0]) {
          handlers.onFileSelected(e.target.files[0]);
        }
      });
    }
    if (dropzone && fileInput) {
      dropzone.addEventListener('click', function () {
        fileInput.click();
      });
      dropzone.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      dropzone.addEventListener('dragover', function (e) {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
      dropzone.addEventListener('dragleave', function () {
        dropzone.classList.remove('is-dragover');
      });
      dropzone.addEventListener('drop', function (e) {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handlers.onFileSelected(e.dataTransfer.files[0]);
        }
      });
    }

    var replaceFileBtn = container.querySelector('#replace-file-btn');
    if (replaceFileBtn && fileInput) {
      replaceFileBtn.addEventListener('click', function () {
        fileInput.click();
      });
    }

    var removeFileBtn = container.querySelector('#remove-file-btn');
    if (removeFileBtn) {
      removeFileBtn.addEventListener('click', handlers.onRemoveFile);
    }

    var docTextInput = container.querySelector('#document-text-input');
    if (docTextInput) {
      docTextInput.addEventListener('input', function (e) {
        handlers.onConfigChange({ documentText: e.target.value }, false);
        var docMeta = container.querySelector('#doc-char-meta');
        if (docMeta) docMeta.textContent = e.target.value.trim().length.toLocaleString() + ' / 15,000 chars';
      });
    }

    container.querySelectorAll('[data-sample-topic]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onConfigChange({ topic: btn.getAttribute('data-sample-topic') }, true);
      });
    });

    var sampleTextBtn = container.querySelector('#load-sample-text-btn');
    if (sampleTextBtn) {
      sampleTextBtn.addEventListener('click', function () {
        handlers.onConfigChange({ sourceText: SAMPLE_PASSAGE }, true);
      });
    }

    container.querySelectorAll('[data-count]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onConfigChange({ questionCount: Number(btn.getAttribute('data-count')) }, true);
      });
    });

    var countInput = container.querySelector('#question-count-input');
    if (countInput) {
      countInput.addEventListener('input', function (e) {
        var val = parseInt(e.target.value, 10);
        handlers.onConfigChange({ questionCount: isNaN(val) ? '' : val }, false);
        container.querySelectorAll('[data-count]').forEach(function (chip) {
          var isMatch = !isNaN(val) && Number(chip.getAttribute('data-count')) === val;
          chip.classList.toggle('is-selected', isMatch);
          chip.setAttribute('aria-pressed', String(isMatch));
        });
      });
    }

    container.querySelectorAll('[data-difficulty]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onConfigChange({ difficulty: btn.getAttribute('data-difficulty') }, true);
      });
    });

    container.querySelectorAll('[data-qtype]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onConfigChange({ questionType: btn.getAttribute('data-qtype') }, true);
      });
    });

    var form = container.querySelector('#create-quiz-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        handlers.onGenerate();
      });
    }
  }

  function renderLoading(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var prog = state.loadingProgress;

    container.innerHTML =
      '<section class="card loading-card" aria-live="polite" aria-busy="true">' +
        '<div class="spinner" aria-hidden="true"></div>' +
        '<h1 class="page-title" style="font-size:1.4rem;">Crafting Your Quiz</h1>' +
        '<p class="page-subtitle">Building ' + esc(state.config.questionCount) + ' ' + esc(state.config.difficulty) + ' questions...</p>' +
        '<div class="loading-steps">' +
          prog.steps.map(function (label, idx) {
            var cls = idx < prog.stepIndex ? 'is-done' : idx === prog.stepIndex ? 'is-active' : '';
            var mark = idx < prog.stepIndex ? '✓' : idx === prog.stepIndex ? '●' : '○';
            return '<div class="loading-step-item ' + cls + '"><span aria-hidden="true">' + mark + '</span><span>' + esc(label) + '</span></div>';
          }).join('') +
        '</div>' +
        '<div class="skeleton-stack" aria-hidden="true">' +
          '<div class="skeleton-line" style="width: 78%; margin: 0 auto;"></div>' +
          '<div class="skeleton-line" style="width: 62%; margin: 0 auto;"></div>' +
        '</div>' +
        '<div style="margin-top: 24px;">' +
          '<button type="button" class="btn btn-secondary" id="cancel-generate-btn">Cancel</button>' +
        '</div>' +
      '</section>';

    var cancelBtn = container.querySelector('#cancel-generate-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', handlers.onCancelGenerate);
    }
  }

  QuizApp.CreateView = {
    renderCreate: renderCreate,
    renderLoading: renderLoading
  };
})(window);
