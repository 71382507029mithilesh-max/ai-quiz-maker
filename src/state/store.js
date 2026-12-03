(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var SETTINGS_STORAGE_KEY = 'quizcraft_ai_settings_v1';
  var QUIZZES_STORAGE_KEY = 'quizcraft_quizzes_v1';
  var SUBMISSIONS_STORAGE_KEY = 'quizcraft_submissions_v1';
  var GRANTS_STORAGE_KEY = 'quizcraft_attempt_grants_v1';
  var ADMIN_CREDS_STORAGE_KEY = 'quizcraft_admin_creds_v1';
  var USER_ACCOUNTS_STORAGE_KEY = 'quizcraft_user_accounts_v1';
  var AUTH_STORAGE_KEY = 'quizcraft_portal_auth_v1';

  function sha256Hex(message) {
    var bytes = typeof TextEncoder !== 'undefined'
      ? Array.from(new TextEncoder().encode(String(message || '')))
      : unescape(encodeURIComponent(String(message || ''))).split('').map(function (c) { return c.charCodeAt(0); });

    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

    for (var offset = 0; offset < bytes.length; offset += 64) {
      var W = new Array(64);
      for (var t = 0; t < 16; t++) {
        W[t] = (bytes[offset + t * 4] << 24) | (bytes[offset + t * 4 + 1] << 16) | (bytes[offset + t * 4 + 2] << 8) | bytes[offset + t * 4 + 3];
      }
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = rotr(W[t2 - 15], 7) ^ rotr(W[t2 - 15], 18) ^ (W[t2 - 15] >>> 3);
        var s1 = rotr(W[t2 - 2], 17) ^ rotr(W[t2 - 2], 19) ^ (W[t2 - 2] >>> 10);
        W[t2] = (W[t2 - 16] + s0 + W[t2 - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var j = 0; j < 64; j++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var temp1 = (h + S1 + ch + K[j] + W[j]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }

    return H.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }

  var DEFAULT_AI_SETTINGS = {
    provider: 'mock', // 'mock' | 'gemini' | 'openai'
    apiKey: '',
    model: 'gemini-2.5-flash',
    endpoint: 'https://api.openai.com/v1/chat/completions'
  };

  var STARTER_QUIZ = {
    id: 'starter_photosynthesis_quiz',
    title: 'Photosynthesis & Plant Biology (Starter Quiz)',
    difficulty: 'medium',
    questionType: 'mix',
    sourceType: 'topic',
    status: 'published',
    maxTabSwitches: 2,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    generatorMeta: {
      mode: 'mock',
      label: 'Published Starter Quiz'
    },
    questions: [
      {
        id: 'starter_q1',
        type: 'multiple_choice',
        prompt: 'Which pigment captures light energy in plant chloroplasts during photosynthesis?',
        options: ['Chlorophyll', 'Hemoglobin', 'Melanin', 'Keratin'],
        correctIndex: 0,
        hint: 'It is the pigment responsible for giving leaves their green color.',
        explanation: 'Chlorophyll absorbs blue and red wavelengths of light to power photosynthesis and reflects green light.'
      },
      {
        id: 'starter_q2',
        type: 'true_false',
        prompt: 'Oxygen is released as a byproduct during the light-dependent reactions of photosynthesis.',
        options: ['True', 'False'],
        correctIndex: 0,
        hint: 'Think about what plants release into the atmosphere when splitting water molecules.',
        explanation: 'True. Splitting water molecules during the light-dependent reactions releases oxygen gas (O₂).'
      },
      {
        id: 'starter_q3',
        type: 'multiple_choice',
        prompt: 'Where inside the chloroplast does the Calvin cycle (light-independent stage) take place?',
        options: ['Stroma', 'Thylakoid lumen', 'Mitochondrial matrix', 'Nucleolus'],
        correctIndex: 0,
        hint: 'It is the fluid-filled space surrounding the thylakoid stacks.',
        explanation: 'The Calvin cycle occurs in the stroma of the chloroplast, using ATP and NADPH to fix carbon dioxide into sugars.'
      },
      {
        id: 'starter_q4',
        type: 'true_false',
        prompt: 'Stomata on plant leaves close completely during photosynthesis to maximize CO₂ intake.',
        options: ['True', 'False'],
        correctIndex: 1,
        hint: 'How does carbon dioxide enter the leaf from the surrounding air?',
        explanation: 'False. Stomata must open to allow CO₂ to diffuse into the leaf, though they may close during drought to conserve water.'
      }
    ]
  };

  function safeReadJson(storage, key, fallback) {
    try {
      var raw = storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeWriteJson(storage, key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Ignore storage quota or private-mode errors
    }
  }

  function loadAISettings() {
    var parsed = safeReadJson(global.localStorage, SETTINGS_STORAGE_KEY, null);
    return Object.assign({}, DEFAULT_AI_SETTINGS, parsed || {});
  }

  function saveAISettings(settings) {
    var next = Object.assign({}, DEFAULT_AI_SETTINGS, settings);
    safeWriteJson(global.localStorage, SETTINGS_STORAGE_KEY, next);
    return next;
  }

  function loadSavedQuizzes() {
    var existing = safeReadJson(global.localStorage, QUIZZES_STORAGE_KEY, null);
    if (!Array.isArray(existing)) {
      var seeded = [STARTER_QUIZ];
      safeWriteJson(global.localStorage, QUIZZES_STORAGE_KEY, seeded);
      return seeded;
    }
    return existing;
  }

  function saveQuizzesList(quizzes) {
    safeWriteJson(global.localStorage, QUIZZES_STORAGE_KEY, quizzes);
    return quizzes;
  }

  function loadSubmissions() {
    var existing = safeReadJson(global.localStorage, SUBMISSIONS_STORAGE_KEY, []);
    return Array.isArray(existing) ? existing : [];
  }

  function saveSubmissionsList(list) {
    safeWriteJson(global.localStorage, SUBMISSIONS_STORAGE_KEY, list);
    return list;
  }

  function loadAttemptGrants() {
    var parsed = safeReadJson(global.localStorage, GRANTS_STORAGE_KEY, {});
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  }

  function saveAttemptGrants(grants) {
    safeWriteJson(global.localStorage, GRANTS_STORAGE_KEY, grants);
    return grants;
  }

  function loadAuthSession() {
    var parsed = safeReadJson(global.sessionStorage, AUTH_STORAGE_KEY, null);
    if (parsed && parsed.isAuthenticated && (parsed.role === 'admin' || parsed.role === 'user')) {
      return parsed;
    }
    return { isAuthenticated: false, role: null, username: '', displayName: '' };
  }

  function saveAuthSession(auth) {
    safeWriteJson(global.sessionStorage, AUTH_STORAGE_KEY, auth);
    return auth;
  }

  function loadAdminAccount() {
    var parsed = safeReadJson(global.localStorage, ADMIN_CREDS_STORAGE_KEY, null);
    return parsed && parsed.locked && parsed.username && parsed.passwordHash ? parsed : null;
  }

  function loadUserAccounts() {
    var parsed = safeReadJson(global.localStorage, USER_ACCOUNTS_STORAGE_KEY, {});
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  }

  var initialAuth = loadAuthSession();
  var initialAdminAccount = loadAdminAccount();
  var initialUserAccounts = loadUserAccounts();
  var initialView = !initialAuth.isAuthenticated
    ? 'login'
    : initialAuth.role === 'admin'
      ? 'admin_dashboard'
      : 'user_portal';

  var state = {
    auth: initialAuth,
    adminAccount: initialAdminAccount,
    userAccounts: initialUserAccounts,
    loginTab: 'admin', // 'admin' | 'user'
    adminAuthMode: 'signin', // 'signin' | 'change'
    userAuthMode: Object.keys(initialUserAccounts).length > 0 ? 'signin' : 'register',
    loginError: '',
    loginSuccess: '',
    showAdminCredsPanel: false,
    adminCredsError: '',
    adminCredsSuccess: '',
    view: initialView, // 'login' | 'admin_dashboard' | 'create' | 'loading' | 'review' | 'user_portal' | 'quiz' | 'results'
    savedQuizzes: loadSavedQuizzes(),
    submissions: loadSubmissions(),
    attemptGrants: loadAttemptGrants(),
    config: {
      sourceType: 'topic', // 'topic' | 'text' | 'file'
      topic: '',
      sourceText: '',
      documentText: '',
      uploadedFile: null,
      questionCount: 5,
      difficulty: 'medium', // 'easy' | 'medium' | 'hard'
      questionType: 'mix' // 'multiple_choice' | 'true_false' | 'mix'
    },
    fileParsing: false,
    fileError: null,
    createErrors: {},
    generationError: null,
    loadingProgress: {
      stepIndex: 0,
      steps: [
        'Analyzing your input',
        'Generating questions and distractors',
        'Writing hints and explanations'
      ]
    },
    quiz: null, // Active quiz being edited in Admin or taken by User
    session: {
      currentIndex: 0,
      answers: {}, // { [questionId]: number }
      revealedHints: {}, // { [questionId]: boolean }
      startedAt: null,
      completedAt: null,
      tabSwitches: 0,
      fullscreenExits: 0,
      maxTabSwitches: 2,
      autoSubmitted: false,
      lockAlert: null // null | { type: 'tab_switch' | 'fullscreen_exit', message: string }
    },
    aiSettings: loadAISettings()
  };

  var listeners = [];

  function getState() {
    return state;
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function unsubscribe() {
      listeners = listeners.filter(function (item) {
        return item !== fn;
      });
    };
  }

  function notify() {
    listeners.forEach(function (fn) {
      fn(state);
    });
  }

  function updateState(partial) {
    Object.assign(state, partial);
    notify();
  }

  function setAISettings(nextSettings) {
    state.aiSettings = saveAISettings(nextSettings);
    notify();
  }

  function login(role, username, displayName) {
    var nextAuth = saveAuthSession({
      isAuthenticated: true,
      role: role,
      username: username,
      displayName: displayName
    });
    state.auth = nextAuth;
    state.loginError = '';
    state.quiz = null;
    state.view = role === 'admin' ? 'admin_dashboard' : 'user_portal';
    notify();
  }

  function logout() {
    var cleared = saveAuthSession({
      isAuthenticated: false,
      role: null,
      username: '',
      displayName: ''
    });
    state.auth = cleared;
    state.quiz = null;
    state.loginError = '';
    state.view = 'login';
    notify();
  }

  function upsertSavedQuiz(quizObj, statusOverride) {
    var now = Date.now();
    var targetStatus = statusOverride || quizObj.status || 'draft';
    var nextQuiz = Object.assign({}, quizObj, {
      status: targetStatus,
      maxTabSwitches: Number(quizObj.maxTabSwitches) || 2,
      updatedAt: now,
      createdAt: quizObj.createdAt || now
    });

    var found = false;
    var nextList = state.savedQuizzes.map(function (item) {
      if (item.id === nextQuiz.id) {
        found = true;
        return nextQuiz;
      }
      return item;
    });
    if (!found) {
      nextList = [nextQuiz].concat(nextList);
    }

    state.savedQuizzes = saveQuizzesList(nextList);
    state.quiz = nextQuiz;
    notify();
    return nextQuiz;
  }

  function deleteSavedQuiz(quizId) {
    state.savedQuizzes = saveQuizzesList(
      state.savedQuizzes.filter(function (q) {
        return q.id !== quizId;
      })
    );
    if (state.quiz && state.quiz.id === quizId) {
      state.quiz = null;
    }
    notify();
  }

  function startQuizSession() {
    var maxSwitches = state.quiz && state.quiz.maxTabSwitches ? Number(state.quiz.maxTabSwitches) : 2;
    state.session = {
      currentIndex: 0,
      answers: {},
      revealedHints: {},
      startedAt: Date.now(),
      completedAt: null,
      tabSwitches: 0,
      fullscreenExits: 0,
      maxTabSwitches: maxSwitches,
      autoSubmitted: false,
      lockAlert: null
    };
    state.view = 'quiz';
    notify();
  }

  function selectAnswer(questionId, optionIndex) {
    state.session.answers = Object.assign({}, state.session.answers);
    state.session.answers[questionId] = optionIndex;
    notify();
  }

  function toggleHint(questionId) {
    state.session.revealedHints = Object.assign({}, state.session.revealedHints);
    state.session.revealedHints[questionId] = !state.session.revealedHints[questionId];
    notify();
  }

  function goToQuestion(index) {
    if (!state.quiz || !state.quiz.questions.length) return;
    var clamped = Math.max(0, Math.min(index, state.quiz.questions.length - 1));
    state.session.currentIndex = clamped;
    notify();
  }

  function recordSubmission(autoSubmitted) {
    if (!state.quiz || !state.quiz.questions.length) return;
    var total = state.quiz.questions.length;
    var correct = 0;
    state.quiz.questions.forEach(function (q) {
      if (state.session.answers[q.id] === q.correctIndex) {
        correct += 1;
      }
    });
    var entry = {
      id: 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      quizId: state.quiz.id,
      quizTitle: state.quiz.title,
      username: state.auth.username || 'user',
      displayName: state.auth.displayName || 'Learner',
      role: state.auth.role || 'user',
      score: correct,
      total: total,
      percent: Math.round((correct / total) * 100),
      durationMs: state.session.completedAt - state.session.startedAt,
      tabSwitches: state.session.tabSwitches || 0,
      fullscreenExits: state.session.fullscreenExits || 0,
      autoSubmitted: !!autoSubmitted,
      submittedAt: state.session.completedAt
    };

    if (state.auth.role === 'user') {
      state.submissions = saveSubmissionsList([entry].concat(state.submissions).slice(0, 100));
    }
  }

  function grantKey(quizId, username) {
    return String(quizId || '') + '::' + String(username || '').toLowerCase();
  }

  function getAllowedAttempts(quizId, username) {
    var key = grantKey(quizId, username);
    var val = Number(state.attemptGrants[key]);
    return val >= 1 ? val : 1;
  }

  function getAttemptsUsed(quizId, username) {
    var lower = String(username || '').toLowerCase();
    return state.submissions.filter(function (s) {
      return s.quizId === quizId && String(s.username || '').toLowerCase() === lower;
    }).length;
  }

  function canUserAttemptQuiz(quizId, username) {
    return getAttemptsUsed(quizId, username) < getAllowedAttempts(quizId, username);
  }

  function grantExtraAttempt(quizId, username) {
    var key = grantKey(quizId, username);
    var current = getAllowedAttempts(quizId, username);
    var used = getAttemptsUsed(quizId, username);
    var nextAllowed = Math.max(current + 1, used + 1);
    var nextGrants = Object.assign({}, state.attemptGrants);
    nextGrants[key] = nextAllowed;
    state.attemptGrants = saveAttemptGrants(nextGrants);
    notify();
    return nextAllowed;
  }

  function finishQuizSession(autoSubmitted) {
    state.session.completedAt = Date.now();
    state.session.autoSubmitted = !!autoSubmitted;
    state.session.lockAlert = null;
    recordSubmission(autoSubmitted);
    state.view = 'results';
    notify();
  }

  function hasLockedAdmin() {
    return !!(state.adminAccount && state.adminAccount.locked);
  }

  function setupAndLockAdmin(username, password) {
    if (hasLockedAdmin()) {
      return { ok: false, error: 'Admin credentials are already locked.' };
    }
    var cleanUser = String(username || '').trim();
    if (cleanUser.length < 2) {
      return { ok: false, error: 'Admin username must be at least 2 characters.' };
    }
    if (!password || password.length < 4) {
      return { ok: false, error: 'Admin password must be at least 4 characters.' };
    }
    var record = {
      username: cleanUser,
      passwordHash: sha256Hex(password),
      locked: true,
      lockedAt: Date.now()
    };
    safeWriteJson(global.localStorage, ADMIN_CREDS_STORAGE_KEY, record);
    state.adminAccount = record;
    login('admin', cleanUser, cleanUser);
    return { ok: true };
  }

  function verifyAdminLogin(username, password) {
    if (!hasLockedAdmin()) {
      return { ok: false, error: 'No Admin credentials are set yet.' };
    }
    var cleanUser = String(username || '').trim();
    if (
      cleanUser.toLowerCase() === state.adminAccount.username.toLowerCase() &&
      sha256Hex(password) === state.adminAccount.passwordHash
    ) {
      login('admin', state.adminAccount.username, state.adminAccount.username);
      return { ok: true };
    }
    return { ok: false, error: 'Invalid Admin username or password.' };
  }

  function updateAdminCredentials(currentUsername, currentPassword, newUsername, newPassword) {
    if (!hasLockedAdmin()) {
      return { ok: false, error: 'No Admin credentials are locked yet.' };
    }
    var curUser = String(currentUsername || '').trim();
    if (
      curUser.toLowerCase() !== state.adminAccount.username.toLowerCase() ||
      sha256Hex(currentPassword) !== state.adminAccount.passwordHash
    ) {
      return { ok: false, error: 'Current Admin username or password is incorrect.' };
    }

    var cleanNewUser = String(newUsername || '').trim();
    if (cleanNewUser.length < 2) {
      return { ok: false, error: 'New Admin username must be at least 2 characters.' };
    }
    if (state.userAccounts[cleanNewUser.toLowerCase()]) {
      return { ok: false, error: 'That username is already used by a learner account.' };
    }
    if (!newPassword || newPassword.length < 4) {
      return { ok: false, error: 'New Admin password must be at least 4 characters.' };
    }

    var record = {
      username: cleanNewUser,
      passwordHash: sha256Hex(newPassword),
      locked: true,
      lockedAt: state.adminAccount.lockedAt || Date.now(),
      updatedAt: Date.now()
    };
    safeWriteJson(global.localStorage, ADMIN_CREDS_STORAGE_KEY, record);
    state.adminAccount = record;

    if (state.auth && state.auth.isAuthenticated && state.auth.role === 'admin') {
      state.auth = saveAuthSession({
        isAuthenticated: true,
        role: 'admin',
        username: cleanNewUser,
        displayName: cleanNewUser
      });
    }
    notify();
    return { ok: true, username: cleanNewUser };
  }

  function registerUserAccount(displayName, username, password) {
    var cleanName = String(displayName || '').trim();
    var cleanUser = String(username || '').trim();
    var lower = cleanUser.toLowerCase();

    if (cleanName.length < 2) {
      return { ok: false, error: 'Enter your full name (at least 2 characters).' };
    }
    if (cleanUser.length < 2) {
      return { ok: false, error: 'Username must be at least 2 characters.' };
    }
    if (hasLockedAdmin() && lower === state.adminAccount.username.toLowerCase()) {
      return { ok: false, error: 'This username is reserved. Choose a different learner username.' };
    }
    if (state.userAccounts[lower]) {
      return { ok: false, error: 'An account with this username already exists. Switch to Sign In instead.' };
    }
    if (!password || password.length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }

    var nextAccounts = Object.assign({}, state.userAccounts);
    nextAccounts[lower] = {
      username: cleanUser,
      displayName: cleanName,
      passwordHash: sha256Hex(password),
      createdAt: Date.now()
    };
    safeWriteJson(global.localStorage, USER_ACCOUNTS_STORAGE_KEY, nextAccounts);
    state.userAccounts = nextAccounts;
    login('user', cleanUser, cleanName);
    return { ok: true };
  }

  function verifyUserLogin(username, password) {
    var cleanUser = String(username || '').trim();
    var acct = state.userAccounts[cleanUser.toLowerCase()];
    if (!acct) {
      return { ok: false, error: 'Account not found. Create your own user account first.' };
    }
    if (sha256Hex(password) !== acct.passwordHash) {
      return { ok: false, error: 'Incorrect password for "' + acct.username + '".' };
    }
    login('user', acct.username, acct.displayName);
    return { ok: true };
  }

  QuizApp.Store = {
    DEFAULT_AI_SETTINGS: DEFAULT_AI_SETTINGS,
    getState: getState,
    subscribe: subscribe,
    updateState: updateState,
    setAISettings: setAISettings,
    hasLockedAdmin: hasLockedAdmin,
    setupAndLockAdmin: setupAndLockAdmin,
    verifyAdminLogin: verifyAdminLogin,
    updateAdminCredentials: updateAdminCredentials,
    registerUserAccount: registerUserAccount,
    verifyUserLogin: verifyUserLogin,
    login: login,
    logout: logout,
    upsertSavedQuiz: upsertSavedQuiz,
    deleteSavedQuiz: deleteSavedQuiz,
    getAllowedAttempts: getAllowedAttempts,
    getAttemptsUsed: getAttemptsUsed,
    canUserAttemptQuiz: canUserAttemptQuiz,
    grantExtraAttempt: grantExtraAttempt,
    startQuizSession: startQuizSession,
    selectAnswer: selectAnswer,
    toggleHint: toggleHint,
    goToQuestion: goToQuestion,
    finishQuizSession: finishQuizSession
  };
})(window);
