(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var activeAbortController = null;
  var lastFocusedBeforeModal = null;

  // Exam lock state for User Portal active quizzes
  var examLockActive = false;
  var lockArmedAt = 0;
  var lastViolationAt = 0;

  function announce(message) {
    var el = document.getElementById('live-announcer');
    if (el) {
      el.textContent = '';
      setTimeout(function () {
        el.textContent = message;
      }, 20);
    }
  }

  function requestAppFullscreen() {
    var root = document.documentElement;
    try {
      if (root.requestFullscreen) {
        return root.requestFullscreen().catch(function () {});
      }
      if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      }
    } catch (e) {
      // Ignore if blocked by browser policy
    }
    return Promise.resolve();
  }

  function exitAppFullscreen() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        return document.exitFullscreen().catch(function () {});
      }
      if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch (e) {
      // Ignore
    }
    return Promise.resolve();
  }

  function isFullscreenActive() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function recordTabSwitchViolation() {
    if (!examLockActive || Date.now() < lockArmedAt) return;
    var now = Date.now();
    if (now - lastViolationAt < 650) return;
    lastViolationAt = now;

    var store = QuizApp.Store;
    var state = store.getState();
    if (!state.auth || state.auth.role !== 'user' || state.view !== 'quiz') return;

    var nextSwitches = (state.session.tabSwitches || 0) + 1;
    var maxSwitches = state.session.maxTabSwitches || 2;
    state.session.tabSwitches = nextSwitches;

    if (nextSwitches >= maxSwitches) {
      deactivateExamLock();
      exitAppFullscreen();
      store.finishQuizSession(true);
      announce('Quiz auto-submitted due to repeated tab switching.');
      return;
    }

    state.session.lockAlert = {
      type: 'tab_switch',
      message:
        'Switching tabs or leaving the exam window is not allowed during a quiz. ' +
        'Warning ' + nextSwitches + ' of ' + maxSwitches + ' — one more switch will automatically submit your quiz.'
    };
    store.updateState({ session: Object.assign({}, state.session) });
    announce('Warning: Tab switching is not allowed during the quiz.');
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      recordTabSwitchViolation();
    }
  }

  function handleWindowBlur() {
    recordTabSwitchViolation();
  }

  function handleFullscreenChange() {
    if (!examLockActive || Date.now() < lockArmedAt) return;
    var store = QuizApp.Store;
    var state = store.getState();
    if (!state.auth || state.auth.role !== 'user' || state.view !== 'quiz') return;

    if (!isFullscreenActive()) {
      state.session.fullscreenExits = (state.session.fullscreenExits || 0) + 1;
      if (!state.session.lockAlert) {
        state.session.lockAlert = {
          type: 'fullscreen_exit',
          message: 'Fullscreen mode is required while taking this quiz. Re-enter fullscreen to continue.'
        };
      }
      store.updateState({ session: Object.assign({}, state.session) });
      announce('Fullscreen exited. Please re-enter fullscreen to continue.');
    } else if (state.session.lockAlert && state.session.lockAlert.type === 'fullscreen_exit') {
      state.session.lockAlert = null;
      store.updateState({ session: Object.assign({}, state.session) });
    }
  }

  function handleLockedKeydown(e) {
    if (!examLockActive) return;
    var key = (e.key || '').toLowerCase();
    var blockedCombo =
      key === 'f12' ||
      (e.ctrlKey && (key === 't' || key === 'w' || key === 'n' || key === 'tab' || key === 'r')) ||
      (e.ctrlKey && e.shiftKey && (key === 'i' || key === 'j' || key === 'c'));

    if (blockedCombo) {
      e.preventDefault();
      e.stopPropagation();
      recordTabSwitchViolation();
    }
  }

  function handleLockedContextMenu(e) {
    if (examLockActive) {
      e.preventDefault();
    }
  }

  function handleBeforeUnload(e) {
    if (examLockActive) {
      e.preventDefault();
      e.returnValue = '';
    }
  }

  function activateExamLock() {
    if (examLockActive) return;
    examLockActive = true;
    lockArmedAt = Date.now() + 900;
    document.body.classList.add('user-quiz-locked');
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleLockedKeydown, true);
    document.addEventListener('contextmenu', handleLockedContextMenu);
    window.addEventListener('beforeunload', handleBeforeUnload);
  }

  function deactivateExamLock() {
    if (!examLockActive) return;
    examLockActive = false;
    document.body.classList.remove('user-quiz-locked');
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('blur', handleWindowBlur);
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.removeEventListener('keydown', handleLockedKeydown, true);
    document.removeEventListener('contextmenu', handleLockedContextMenu);
    window.removeEventListener('beforeunload', handleBeforeUnload);
  }

  function renderWorkflowNav(state) {
    var nav = document.getElementById('workflow-nav');
    if (!nav) return;

    if (!state.auth || !state.auth.isAuthenticated) {
      nav.innerHTML = '';
      return;
    }

    var steps;
    var viewOrder;

    if (state.auth.role === 'admin') {
      steps = [
        { id: 'admin_dashboard', num: 1, label: 'Admin Studio' },
        { id: 'create', num: 2, label: 'Create' },
        { id: 'review', num: 3, label: 'Review & Develop' },
        { id: 'quiz', num: 4, label: 'Preview' }
      ];
      viewOrder = { admin_dashboard: 0, create: 1, loading: 1, review: 2, quiz: 3, results: 3 };
    } else {
      steps = [
        { id: 'user_portal', num: 1, label: 'Available Quizzes' },
        { id: 'quiz', num: 2, label: 'Fullscreen Quiz' },
        { id: 'results', num: 3, label: 'Results' }
      ];
      viewOrder = { user_portal: 0, quiz: 1, results: 2 };
    }

    var currentIdx = viewOrder[state.view] || 0;

    nav.innerHTML = steps.map(function (s, idx) {
      var isActive = idx === currentIdx;
      var isComplete = idx < currentIdx;
      var canClick = false;
      if (state.auth.role === 'admin' && state.view !== 'loading') {
        canClick =
          s.id === 'admin_dashboard' ||
          s.id === 'create' ||
          (s.id === 'review' && !!state.quiz) ||
          (s.id === 'quiz' && !!state.quiz && QuizApp.Validation.validateQuizQuestions(state.quiz.questions).isValid);
      } else if (state.auth.role === 'user' && state.view !== 'quiz') {
        canClick = s.id === 'user_portal';
      }

      var cls = 'step-chip' + (isActive ? ' is-active' : '') + (isComplete ? ' is-complete' : '') + (canClick && !isActive ? ' is-clickable' : '');
      return (
        '<button type="button" class="' + cls + '" data-nav-view="' + s.id + '"' + (!canClick || isActive ? ' disabled' : '') + (isActive ? ' aria-current="step"' : '') + '>' +
          '<span class="step-num">' + (isComplete ? '✓' : s.num) + '</span>' +
          '<span>' + s.label + '</span>' +
        '</button>'
      );
    }).join('');

    nav.querySelectorAll('[data-nav-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-nav-view');
        if (target === 'admin_dashboard') {
          QuizApp.Store.updateState({ view: 'admin_dashboard', generationError: null });
        } else if (target === 'create') {
          QuizApp.Store.updateState({ view: 'create', generationError: null });
        } else if (target === 'review' && state.quiz) {
          QuizApp.Store.updateState({ view: 'review' });
        } else if (target === 'quiz' && state.quiz) {
          QuizApp.Store.startQuizSession();
        } else if (target === 'user_portal') {
          QuizApp.Store.updateState({ view: 'user_portal' });
        }
      });
    });
  }

  function renderHeaderControls(state) {
    var dot = document.getElementById('provider-dot');
    var label = document.getElementById('provider-label');
    var settingsBtn = document.getElementById('open-settings-btn');
    var roleBadge = document.getElementById('portal-role-badge');
    var logoutBtn = document.getElementById('logout-btn');

    var isAuthed = state.auth && state.auth.isAuthenticated;
    var isAdmin = isAuthed && state.auth.role === 'admin';

    if (roleBadge) {
      roleBadge.hidden = !isAuthed;
      if (isAuthed) {
        roleBadge.textContent = isAdmin
          ? 'Admin · ' + (state.auth.displayName || 'admin')
          : 'User · ' + (state.auth.displayName || 'Learner');
      }
    }

    if (logoutBtn) {
      logoutBtn.hidden = !isAuthed;
    }

    if (settingsBtn) {
      settingsBtn.hidden = isAuthed && !isAdmin;
    }

    if (dot && label) {
      var provider = state.aiSettings.provider;
      if (provider === 'gemini') {
        dot.className = 'status-dot is-live';
        label.textContent = 'Live AI · Gemini';
      } else if (provider === 'openai') {
        dot.className = 'status-dot is-live';
        label.textContent = 'Live AI · API';
      } else {
        dot.className = 'status-dot';
        label.textContent = 'Mock Generator';
      }
    }
  }

  function openSettingsModal() {
    var backdrop = document.getElementById('settings-modal-backdrop');
    var select = document.getElementById('ai-provider-select');
    var endpointInput = document.getElementById('ai-endpoint-input');
    var modelInput = document.getElementById('ai-model-input');
    var keyInput = document.getElementById('ai-apikey-input');
    var errEl = document.getElementById('settings-error');

    var s = QuizApp.Store.getState().aiSettings;
    lastFocusedBeforeModal = document.activeElement;

    select.value = s.provider;
    endpointInput.value = s.endpoint || 'https://api.openai.com/v1/chat/completions';
    modelInput.value = s.model || (s.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
    keyInput.value = s.apiKey || '';
    errEl.hidden = true;
    errEl.textContent = '';

    syncSettingsFieldsVisibility();
    backdrop.hidden = false;
    select.focus();
  }

  function closeSettingsModal() {
    var backdrop = document.getElementById('settings-modal-backdrop');
    backdrop.hidden = true;
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
    }
  }

  function syncSettingsFieldsVisibility() {
    var provider = document.getElementById('ai-provider-select').value;
    var credPanel = document.getElementById('ai-credentials-panel');
    var endpointGroup = document.getElementById('endpoint-field-group');
    var modelInput = document.getElementById('ai-model-input');

    credPanel.hidden = provider === 'mock';
    endpointGroup.hidden = provider !== 'openai';
    if (provider === 'gemini' && (!modelInput.value || modelInput.value === 'gpt-4o-mini')) {
      modelInput.value = 'gemini-2.5-flash';
    } else if (provider === 'openai' && (!modelInput.value || modelInput.value === 'gemini-2.5-flash')) {
      modelInput.value = 'gpt-4o-mini';
    }
  }

  async function runGeneration(overrideMock) {
    var store = QuizApp.Store;
    var state = store.getState();

    if (overrideMock) {
      store.setAISettings(Object.assign({}, state.aiSettings, { provider: 'mock' }));
      state = store.getState();
    }

    var check = QuizApp.Validation.validateCreateConfig(state.config);
    if (!check.isValid) {
      store.updateState({ createErrors: check.errors, generationError: null });
      announce('Please fix the highlighted form fields.');
      return;
    }

    if (activeAbortController) {
      activeAbortController.abort();
    }
    activeAbortController = new AbortController();

    store.updateState({
      view: 'loading',
      createErrors: {},
      generationError: null,
      loadingProgress: {
        stepIndex: 0,
        steps: state.loadingProgress.steps
      }
    });
    announce('Generating your quiz questions.');

    try {
      var generatedQuiz = await QuizApp.Generator.generateQuiz(
        state.config,
        state.aiSettings,
        {
          signal: activeAbortController.signal,
          onProgress: function (stepIdx) {
            var current = store.getState();
            if (current.view === 'loading') {
              store.updateState({
                loadingProgress: {
                  stepIndex: stepIdx,
                  steps: current.loadingProgress.steps
                }
              });
            }
          }
        }
      );

      activeAbortController = null;
      generatedQuiz.status = 'draft';
      generatedQuiz.maxTabSwitches = 2;
      store.updateState({
        quiz: generatedQuiz,
        view: 'review'
      });
      announce('Quiz generated with ' + generatedQuiz.questions.length + ' questions. Review and publish when ready.');
      document.getElementById('main-content').focus();
    } catch (err) {
      activeAbortController = null;
      if (err && err.name === 'AbortError') {
        store.updateState({ view: 'create' });
        announce('Quiz generation cancelled.');
        return;
      }
      store.updateState({
        view: 'create',
        generationError: (err && err.message) || 'Unexpected error while generating quiz.'
      });
      announce('Quiz generation failed.');
    }
  }

  function refreshReviewValidationUI(container, questions) {
    var validation = QuizApp.Validation.validateQuizQuestions(questions);
    ['#save-draft-btn', '#publish-quiz-btn', '#preview-quiz-btn', '#bottom-publish-quiz-btn'].forEach(function (sel) {
      var btn = container.querySelector(sel);
      if (btn) btn.disabled = !validation.isValid;
    });

    var banner = container.querySelector('#review-validation-banner');
    if (banner) {
      banner.hidden = validation.isValid;
    }

    container.querySelectorAll('.editor-card').forEach(function (card) {
      var qid = card.getAttribute('data-qid');
      var errs = validation.byQuestionId[qid] || [];
      card.classList.toggle('has-error', errs.length > 0);
      var existingErr = card.querySelector('.field-error');
      if (errs.length > 0) {
        if (existingErr) {
          existingErr.textContent = errs.join(' ');
        } else {
          var errDiv = document.createElement('div');
          errDiv.className = 'field-error';
          errDiv.setAttribute('role', 'alert');
          errDiv.style.marginBottom = '10px';
          errDiv.textContent = errs.join(' ');
          var headerEl = card.querySelector('.editor-card-header');
          if (headerEl && headerEl.nextSibling) {
            card.insertBefore(errDiv, headerEl.nextSibling);
          }
        }
      } else if (existingErr) {
        existingErr.remove();
      }
    });
  }

  var handlers = {
    onSwitchLoginTab: function (tab) {
      QuizApp.Store.updateState({ loginTab: tab, adminAuthMode: 'signin', loginError: '', loginSuccess: '' });
    },
    onSwitchAdminAuthMode: function (mode) {
      QuizApp.Store.updateState({ adminAuthMode: mode, loginError: '', loginSuccess: '' });
    },
    onSwitchUserAuthMode: function (mode) {
      QuizApp.Store.updateState({ userAuthMode: mode, loginError: '', loginSuccess: '' });
    },
    onChangeAdminCredsFromLogin: function (curUser, curPass, newUser, newPass, confirmPass) {
      if (newPass !== confirmPass) {
        QuizApp.Store.updateState({ loginError: 'New passwords do not match.', loginSuccess: '' });
        return;
      }
      var res = QuizApp.Store.updateAdminCredentials(curUser, curPass, newUser, newPass);
      if (!res.ok) {
        QuizApp.Store.updateState({ loginError: res.error, loginSuccess: '' });
        return;
      }
      QuizApp.Store.updateState({
        adminAuthMode: 'signin',
        loginError: '',
        loginSuccess: 'Admin credentials updated and locked for "' + res.username + '". Sign in with your new credentials.'
      });
      announce('Admin credentials updated.');
    },
    onToggleAdminCredsPanel: function () {
      var st = QuizApp.Store.getState();
      QuizApp.Store.updateState({
        showAdminCredsPanel: !st.showAdminCredsPanel,
        adminCredsError: '',
        adminCredsSuccess: ''
      });
    },
    onChangeAdminCredsInStudio: function (curPass, newUser, newPass, confirmPass) {
      var st = QuizApp.Store.getState();
      if (newPass !== confirmPass) {
        QuizApp.Store.updateState({ adminCredsError: 'New passwords do not match.', adminCredsSuccess: '' });
        return;
      }
      var res = QuizApp.Store.updateAdminCredentials(st.auth.username, curPass, newUser, newPass);
      if (!res.ok) {
        QuizApp.Store.updateState({ adminCredsError: res.error, adminCredsSuccess: '' });
        return;
      }
      QuizApp.Store.updateState({
        showAdminCredsPanel: false,
        adminCredsError: '',
        adminCredsSuccess: 'Admin credentials updated and locked for "' + res.username + '".'
      });
      announce('Admin credentials updated.');
    },
    onLoginSubmit: function (role, username, password, confirmPassword, displayName) {
      var store = QuizApp.Store;
      var state = store.getState();

      if (role === 'admin') {
        if (!store.hasLockedAdmin()) {
          if (password !== confirmPassword) {
            store.updateState({ loginError: 'Passwords do not match. Re-enter both fields to lock Admin credentials.' });
            return;
          }
          var setupRes = store.setupAndLockAdmin(username, password);
          if (!setupRes.ok) {
            store.updateState({ loginError: setupRes.error });
            return;
          }
          announce('Admin credentials locked and signed in.');
          return;
        }

        var loginRes = store.verifyAdminLogin(username, password);
        if (!loginRes.ok) {
          store.updateState({ loginError: loginRes.error });
          return;
        }
        announce('Signed in to Admin Portal.');
        return;
      }

      if (state.userAuthMode === 'register') {
        if (password !== confirmPassword) {
          store.updateState({ loginError: 'Passwords do not match.' });
          return;
        }
        var regRes = store.registerUserAccount(displayName, username, password);
        if (!regRes.ok) {
          store.updateState({ loginError: regRes.error });
          return;
        }
        announce('User account created and signed in.');
        return;
      }

      var userRes = store.verifyUserLogin(username, password);
      if (!userRes.ok) {
        store.updateState({ loginError: userRes.error });
        return;
      }
      announce('Signed in to User Portal.');
    },
    onAdminCreateNew: function () {
      QuizApp.Store.updateState({ view: 'create', generationError: null, createErrors: {} });
      document.getElementById('main-content').focus();
    },
    onAdminEditQuiz: function (quizId) {
      var found = QuizApp.Store.getState().savedQuizzes.find(function (q) { return q.id === quizId; });
      if (!found) return;
      QuizApp.Store.updateState({
        quiz: JSON.parse(JSON.stringify(found)),
        view: 'review'
      });
      document.getElementById('main-content').focus();
    },
    onAdminPreviewQuiz: function (quizId) {
      var found = QuizApp.Store.getState().savedQuizzes.find(function (q) { return q.id === quizId; });
      if (!found) return;
      QuizApp.Store.updateState({ quiz: JSON.parse(JSON.stringify(found)) });
      QuizApp.Store.startQuizSession();
      document.getElementById('main-content').focus();
    },
    onAdminTogglePublish: function (quizId) {
      var found = QuizApp.Store.getState().savedQuizzes.find(function (q) { return q.id === quizId; });
      if (!found) return;
      var nextStatus = found.status === 'published' ? 'draft' : 'published';
      QuizApp.Store.upsertSavedQuiz(found, nextStatus);
      announce('Quiz marked as ' + nextStatus + '.');
    },
    onAdminDeleteQuiz: function (quizId) {
      QuizApp.Store.deleteSavedQuiz(quizId);
      announce('Quiz deleted from library.');
    },
    onAdminGrantAttempt: function (quizId, username) {
      var nextAllowed = QuizApp.Store.grantExtraAttempt(quizId, username);
      announce('Granted attempt ' + nextAllowed + ' for ' + username + '.');
    },
    onSaveDraft: function () {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      QuizApp.Store.upsertSavedQuiz(state.quiz, 'draft');
      QuizApp.Store.updateState({ view: 'admin_dashboard' });
      announce('Quiz saved as draft.');
    },
    onPublishQuiz: function () {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      var check = QuizApp.Validation.validateQuizQuestions(state.quiz.questions);
      if (!check.isValid) {
        QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
        announce(check.quizError);
        return;
      }
      QuizApp.Store.upsertSavedQuiz(state.quiz, 'published');
      QuizApp.Store.updateState({ view: 'admin_dashboard' });
      announce('Quiz published to User Portal.');
    },
    onBackToAdminDashboard: function () {
      QuizApp.Store.updateState({ view: 'admin_dashboard' });
      document.getElementById('main-content').focus();
    },
    onUserStartQuiz: function (quizId) {
      var state = QuizApp.Store.getState();
      var found = state.savedQuizzes.find(function (q) {
        return q.id === quizId && q.status === 'published';
      });
      if (!found) return;
      if (!QuizApp.Store.canUserAttemptQuiz(quizId, state.auth.username)) {
        announce('You have already completed this quiz. Only an Admin can grant a 2nd attempt.');
        return;
      }
      requestAppFullscreen();
      QuizApp.Store.updateState({ quiz: JSON.parse(JSON.stringify(found)) });
      QuizApp.Store.startQuizSession();
      activateExamLock();
      announce('Fullscreen quiz started. Do not switch tabs.');
      document.getElementById('main-content').focus();
    },
    onRequestFullscreen: function () {
      requestAppFullscreen();
    },
    onDismissLockAlert: function () {
      var store = QuizApp.Store;
      var state = store.getState();
      if (!isFullscreenActive()) {
        requestAppFullscreen();
      }
      lockArmedAt = Date.now() + 700;
      state.session.lockAlert = null;
      store.updateState({ session: Object.assign({}, state.session) });
    },
    onOpenSettings: openSettingsModal,
    onConfigChange: function (partial, shouldRender) {
      var state = QuizApp.Store.getState();
      Object.assign(state.config, partial);
      if (state.createErrors && Object.keys(state.createErrors).length > 0) {
        state.createErrors = {};
      }
      if (shouldRender) {
        QuizApp.Store.updateState({ config: state.config, createErrors: state.createErrors });
      }
    },
    onFileSelected: async function (file) {
      var store = QuizApp.Store;
      store.updateState({
        fileParsing: true,
        fileError: null,
        createErrors: {}
      });
      announce('Reading document ' + file.name + '.');

      try {
        var parsed = await QuizApp.DocumentParser.parseFile(file);
        var nextConfig = Object.assign({}, store.getState().config, {
          sourceType: 'file',
          documentText: parsed.text,
          uploadedFile: {
            fileName: parsed.fileName,
            formattedSize: parsed.formattedSize,
            fileType: parsed.fileType,
            charCount: parsed.charCount,
            wordCount: parsed.wordCount,
            warning: parsed.warning
          }
        });
        store.updateState({
          config: nextConfig,
          fileParsing: false,
          fileError: null
        });
        announce('Loaded ' + parsed.fileName + '.');
      } catch (err) {
        store.updateState({
          fileParsing: false,
          fileError: (err && err.message) || 'Could not read this document.'
        });
        announce('Document upload failed.');
      }
    },
    onRemoveFile: function () {
      var store = QuizApp.Store;
      var nextConfig = Object.assign({}, store.getState().config, {
        uploadedFile: null,
        documentText: ''
      });
      store.updateState({
        config: nextConfig,
        fileError: null,
        createErrors: {}
      });
      announce('Removed uploaded document.');
    },
    onGenerate: function () {
      runGeneration(false);
    },
    onFallbackToMock: function () {
      runGeneration(true);
    },
    onCancelGenerate: function () {
      if (activeAbortController) {
        activeAbortController.abort();
      } else {
        QuizApp.Store.updateState({ view: 'create' });
      }
    },
    onBackToCreate: function () {
      QuizApp.Store.updateState({ view: 'create' });
      document.getElementById('main-content').focus();
    },
    onRegenerate: function () {
      runGeneration(false);
    },
    onUpdateTitle: function (title) {
      var quiz = QuizApp.Store.getState().quiz;
      if (quiz) quiz.title = title;
    },
    onAddQuestion: function () {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      var newQ = QuizApp.Validation.normalizeQuestion({
        type: 'multiple_choice',
        prompt: 'New question — edit this prompt before starting',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctIndex: 0,
        hint: 'Add an optional hint for learners.',
        explanation: 'Add a brief explanation for the correct answer.'
      }, state.quiz.questions.length);

      state.quiz.questions = state.quiz.questions.concat([newQ]);
      QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
      announce('Added a new question.');
    },
    onDeleteQuestion: function (qid) {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      state.quiz.questions = state.quiz.questions.filter(function (q) {
        return q.id !== qid;
      });
      QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
      announce('Question removed.');
    },
    onMoveQuestion: function (qid, delta) {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      var list = state.quiz.questions.slice();
      var idx = list.findIndex(function (q) { return q.id === qid; });
      var target = idx + delta;
      if (idx === -1 || target < 0 || target >= list.length) return;
      var temp = list[idx];
      list[idx] = list[target];
      list[target] = temp;
      state.quiz.questions = list;
      QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
    },
    onChangeQuestionType: function (qid, nextType) {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      state.quiz.questions = state.quiz.questions.map(function (q) {
        if (q.id !== qid) return q;
        if (nextType === 'true_false') {
          return Object.assign({}, q, {
            type: 'true_false',
            options: ['True', 'False'],
            correctIndex: q.correctIndex === 1 ? 1 : 0
          });
        }
        return Object.assign({}, q, {
          type: 'multiple_choice',
          options: ['Option A', 'Option B', 'Option C', 'Option D'],
          correctIndex: 0
        });
      });
      QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
    },
    onEditQuestionField: function (qid, patch, shouldRerender) {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      state.quiz.questions = state.quiz.questions.map(function (q) {
        return q.id === qid ? Object.assign({}, q, patch) : q;
      });
      if (shouldRerender) {
        QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
      } else {
        refreshReviewValidationUI(document.getElementById('app-view'), state.quiz.questions);
      }
    },
    onEditOption: function (qid, optIndex, value) {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      state.quiz.questions = state.quiz.questions.map(function (q) {
        if (q.id !== qid) return q;
        var nextOpts = q.options.slice();
        nextOpts[optIndex] = value;
        return Object.assign({}, q, { options: nextOpts });
      });
      refreshReviewValidationUI(document.getElementById('app-view'), state.quiz.questions);
    },
    onStartQuiz: function () {
      var state = QuizApp.Store.getState();
      if (!state.quiz) return;
      var check = QuizApp.Validation.validateQuizQuestions(state.quiz.questions);
      if (!check.isValid) {
        QuizApp.Store.updateState({ quiz: Object.assign({}, state.quiz) });
        announce(check.quizError);
        return;
      }
      if (state.auth && state.auth.role === 'user') {
        requestAppFullscreen();
        QuizApp.Store.startQuizSession();
        activateExamLock();
      } else {
        QuizApp.Store.startQuizSession();
      }
      announce('Quiz started. Question 1 of ' + state.quiz.questions.length + '.');
      document.getElementById('main-content').focus();
    },
    onBackToReview: function () {
      deactivateExamLock();
      exitAppFullscreen();
      QuizApp.Store.updateState({ view: 'review' });
      document.getElementById('main-content').focus();
    },
    onSelectAnswer: function (qid, optIdx) {
      QuizApp.Store.selectAnswer(qid, optIdx);
    },
    onToggleHint: function (qid) {
      QuizApp.Store.toggleHint(qid);
    },
    onGoToQuestion: function (index) {
      QuizApp.Store.goToQuestion(index);
      var state = QuizApp.Store.getState();
      if (state.quiz) {
        announce('Question ' + (state.session.currentIndex + 1) + ' of ' + state.quiz.questions.length + '.');
      }
    },
    onFinishQuiz: function () {
      deactivateExamLock();
      exitAppFullscreen();
      QuizApp.Store.finishQuizSession(false);
      announce('Quiz completed. Viewing results.');
      document.getElementById('main-content').focus();
    },
    onTryAgain: function () {
      var state = QuizApp.Store.getState();
      if (state.auth && state.auth.role === 'user') {
        if (!state.quiz || !QuizApp.Store.canUserAttemptQuiz(state.quiz.id, state.auth.username)) {
          QuizApp.Store.updateState({ view: 'user_portal' });
          return;
        }
        requestAppFullscreen();
        QuizApp.Store.startQuizSession();
        activateExamLock();
      } else {
        QuizApp.Store.startQuizSession();
      }
      announce('Restarting quiz.');
      document.getElementById('main-content').focus();
    },
    onEditQuiz: function () {
      deactivateExamLock();
      exitAppFullscreen();
      QuizApp.Store.updateState({ view: 'review' });
      document.getElementById('main-content').focus();
    },
    onCreateNew: function () {
      deactivateExamLock();
      exitAppFullscreen();
      var state = QuizApp.Store.getState();
      if (state.auth && state.auth.role === 'user') {
        QuizApp.Store.updateState({ view: 'user_portal' });
      } else {
        QuizApp.Store.updateState({ view: 'admin_dashboard', generationError: null });
      }
      document.getElementById('main-content').focus();
    }
  };

  function renderApp(state) {
    var viewEl = document.getElementById('app-view');
    renderWorkflowNav(state);
    renderHeaderControls(state);

    if (!state.auth || !state.auth.isAuthenticated || state.view === 'login') {
      deactivateExamLock();
      QuizApp.PortalViews.renderLogin(viewEl, state, handlers);
      return;
    }

    // Keep exam lock synced to active User quiz view
    if (state.auth.role === 'user' && state.view === 'quiz') {
      if (!examLockActive) activateExamLock();
    } else {
      deactivateExamLock();
    }

    if (state.view === 'admin_dashboard') {
      QuizApp.PortalViews.renderAdminDashboard(viewEl, state, handlers);
    } else if (state.view === 'create') {
      QuizApp.CreateView.renderCreate(viewEl, state, handlers);
    } else if (state.view === 'loading') {
      QuizApp.CreateView.renderLoading(viewEl, state, handlers);
    } else if (state.view === 'review') {
      QuizApp.ReviewView.renderReview(viewEl, state, handlers);
    } else if (state.view === 'user_portal') {
      QuizApp.PortalViews.renderUserPortal(viewEl, state, handlers);
    } else if (state.view === 'quiz') {
      QuizApp.QuizView.renderQuiz(viewEl, state, handlers);
    } else if (state.view === 'results') {
      QuizApp.ResultsView.renderResults(viewEl, state, handlers);
    }
  }

  function init() {
    QuizApp.Store.subscribe(renderApp);

    document.getElementById('logout-btn').addEventListener('click', function () {
      deactivateExamLock();
      exitAppFullscreen();
      QuizApp.Store.logout();
      announce('Signed out.');
    });

    // Settings modal bindings
    document.getElementById('open-settings-btn').addEventListener('click', openSettingsModal);
    document.getElementById('close-settings-btn').addEventListener('click', closeSettingsModal);
    document.getElementById('ai-provider-select').addEventListener('change', syncSettingsFieldsVisibility);

    document.getElementById('settings-modal-backdrop').addEventListener('click', function (e) {
      if (e.target.id === 'settings-modal-backdrop') {
        closeSettingsModal();
      }
    });

    document.addEventListener('keydown', function (e) {
      var backdrop = document.getElementById('settings-modal-backdrop');
      if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
        closeSettingsModal();
      }
    });

    document.getElementById('reset-settings-btn').addEventListener('click', function () {
      QuizApp.Store.setAISettings(QuizApp.Store.DEFAULT_AI_SETTINGS);
      closeSettingsModal();
      announce('Switched back to built-in Smart Mock Generator.');
    });

    document.getElementById('settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var provider = document.getElementById('ai-provider-select').value;
      var endpoint = document.getElementById('ai-endpoint-input').value.trim();
      var model = document.getElementById('ai-model-input').value.trim();
      var apiKey = document.getElementById('ai-apikey-input').value.trim();
      var errEl = document.getElementById('settings-error');

      if (provider === 'gemini' && !apiKey) {
        errEl.textContent = 'Enter a Gemini API key or switch to Mock Generator.';
        errEl.hidden = false;
        return;
      }
      if (provider === 'openai' && !endpoint) {
        errEl.textContent = 'Enter an OpenAI-compatible endpoint URL.';
        errEl.hidden = false;
        return;
      }

      errEl.hidden = true;
      QuizApp.Store.setAISettings({
        provider: provider,
        endpoint: endpoint,
        model: model,
        apiKey: apiKey
      });
      closeSettingsModal();
      announce('AI settings saved.');
    });

    renderApp(QuizApp.Store.getState());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
