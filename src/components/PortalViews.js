




















































(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function formatRelativeDate(ts) {
    if (!ts) return 'Just now';
    try {
      return new Date(ts).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return '';
    }
  }

  function renderLogin(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var activeTab = state.loginTab === 'user' ? 'user' : 'admin';
    var adminLocked = QuizApp.Store.hasLockedAdmin();
    var adminMode = state.adminAuthMode === 'change' ? 'change' : 'signin';
    var userMode = state.userAuthMode === 'register' ? 'register' : 'signin';

    var adminFormHtml;
    if (!adminLocked) {
      adminFormHtml =
        '<form id="portal-login-form" class="form-stack" novalidate>' +
          '<div class="banner banner-warning">' +
            '<div class="banner-content">' +
              '<div class="banner-title">First-Time Admin Setup</div>' +
              '<p>Choose your own Admin username and password below. Once saved, these credentials will be <strong>locked</strong>, and you can update them anytime using your current credentials.</p>' +
            '</div>' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="login-username">Set Admin Username</label>' +
            '<input id="login-username" type="text" class="input-control" placeholder="Choose an admin username" autocomplete="username" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="login-password">Set Admin Password (min 4 chars)</label>' +
            '<input id="login-password" type="password" class="input-control" placeholder="Create a strong password" autocomplete="new-password" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="login-confirm-password">Confirm Admin Password</label>' +
            '<input id="login-confirm-password" type="password" class="input-control" placeholder="Re-enter your password" autocomplete="new-password" />' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-lg" id="login-submit-btn">Lock Admin Credentials &amp; Sign In →</button>' +
        '</form>';
    } else if (adminMode === 'change') {
      adminFormHtml =
        '<form id="admin-change-login-form" class="form-stack" novalidate>' +
          '<div class="info-callout">' +
            '<div>' +
              '<strong>Change Admin Credentials</strong><br />' +
              '<span class="field-meta">Verify your current Admin username and password to set new locked Admin credentials.</span>' +
            '</div>' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="chg-cur-username">Current Admin Username</label>' +
            '<input id="chg-cur-username" type="text" class="input-control" placeholder="Current admin username" autocomplete="username" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="chg-cur-password">Current Admin Password</label>' +
            '<input id="chg-cur-password" type="password" class="input-control" placeholder="Current admin password" autocomplete="current-password" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="chg-new-username">New Admin Username</label>' +
            '<input id="chg-new-username" type="text" class="input-control" placeholder="New admin username" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="chg-new-password">New Admin Password (min 4 chars)</label>' +
            '<input id="chg-new-password" type="password" class="input-control" placeholder="New admin password" autocomplete="new-password" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="chg-confirm-password">Confirm New Password</label>' +
            '<input id="chg-confirm-password" type="password" class="input-control" placeholder="Confirm new password" autocomplete="new-password" />' +
          '</div>' +
          '<div style="display:flex; gap:10px; justify-content:space-between; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-secondary" id="cancel-admin-change-btn">← Back to Sign In</button>' +
            '<button type="submit" class="btn btn-primary btn-lg">Update &amp; Lock Credentials</button>' +
          '</div>' +
        '</form>';
    } else {
      adminFormHtml =
        '<form id="portal-login-form" class="form-stack" novalidate>' +
          '<div class="info-callout">' +
            '<div>' +
              '<strong>🔒 Admin Credentials Locked</strong><br />' +
              '<span class="field-meta">Enter your locked Admin username and password to manage quizzes and grant attempts.</span>' +
            '</div>' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="login-username">Admin Username</label>' +
            '<input id="login-username" type="text" class="input-control" placeholder="Enter your admin username" autocomplete="username" />' +
          '</div>' +
          '<div class="field-group">' +
            '<label class="field-label" for="login-password">Admin Password</label>' +
            '<input id="login-password" type="password" class="input-control" placeholder="Enter your admin password" autocomplete="current-password" />' +
          '</div>' +
          '<div style="display:flex; gap:10px; justify-content:space-between; align-items:center; flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-ghost btn-sm" id="open-admin-change-btn">Change Admin Credentials</button>' +
            '<button type="submit" class="btn btn-primary btn-lg" id="login-submit-btn">Sign In to Admin Portal →</button>' +
          '</div>' +
        '</form>';
    }

    var userFormHtml =
      '<div class="segmented-control" role="tablist" aria-label="User authentication mode" style="width:100%; margin-bottom:16px;">' +
        '<button type="button" role="tab" class="segmented-btn' + (userMode === 'signin' ? ' is-selected' : '') + '" ' +
          'aria-selected="' + (userMode === 'signin') + '" data-user-mode="signin">Sign In</button>' +
        '<button type="button" role="tab" class="segmented-btn' + (userMode === 'register' ? ' is-selected' : '') + '" ' +
          'aria-selected="' + (userMode === 'register') + '" data-user-mode="register">Create User Account</button>' +
      '</div>' +
      (userMode === 'register'
        ? '<form id="portal-login-form" class="form-stack" novalidate>' +
            '<div class="info-callout">' +
              '<div>' +
                '<strong>Create Your Learner Account:</strong> Set your own name, username, and password to take quizzes in locked fullscreen mode.' +
              '</div>' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-displayname">Full Name</label>' +
              '<input id="login-displayname" type="text" class="input-control" placeholder="Enter your full name" />' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-username">Choose Username</label>' +
              '<input id="login-username" type="text" class="input-control" placeholder="Choose a unique username" autocomplete="username" />' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-password">Create Password (min 4 chars)</label>' +
              '<input id="login-password" type="password" class="input-control" placeholder="Create your password" autocomplete="new-password" />' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-confirm-password">Confirm Password</label>' +
              '<input id="login-confirm-password" type="password" class="input-control" placeholder="Re-enter your password" autocomplete="new-password" />' +
            '</div>' +
            '<button type="submit" class="btn btn-primary btn-lg" id="login-submit-btn">Create Account &amp; Enter User Portal →</button>' +
          '</form>'
        : '<form id="portal-login-form" class="form-stack" novalidate>' +
            '<div class="info-callout">' +
              '<div>' +
                '<strong>User Exam Mode:</strong> Sign in with the credentials you created. Quizzes open in <strong>fullscreen</strong> and block tab switching.' +
              '</div>' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-username">Username</label>' +
              '<input id="login-username" type="text" class="input-control" placeholder="Enter your username" autocomplete="username" />' +
            '</div>' +
            '<div class="field-group">' +
              '<label class="field-label" for="login-password">Password</label>' +
              '<input id="login-password" type="password" class="input-control" placeholder="Enter your password" autocomplete="current-password" />' +
            '</div>' +
            '<button type="submit" class="btn btn-primary btn-lg" id="login-submit-btn">Sign In to User Portal →</button>' +
          '</form>');

    container.innerHTML =
      '<div class="login-shell">' +
        '<div class="page-intro" style="text-align:center; margin-bottom:24px;">' +
          '<h1 class="page-title">Welcome to BM QuizCraft</h1>' +
          '<p class="page-subtitle">Sign in to the Admin Portal to create and publish quizzes, or the User Portal to take exams in locked fullscreen mode.</p>' +
        '</div>' +

        '<section class="card login-card" aria-label="Portal sign in">' +
          '<div class="segmented-control" role="tablist" aria-label="Choose portal" style="width:100%; margin-bottom:20px;">' +
            '<button type="button" role="tab" class="segmented-btn' + (activeTab === 'admin' ? ' is-selected' : '') + '" ' +
              'aria-selected="' + (activeTab === 'admin') + '" data-login-tab="admin">Admin Portal</button>' +
            '<button type="button" role="tab" class="segmented-btn' + (activeTab === 'user' ? ' is-selected' : '') + '" ' +
              'aria-selected="' + (activeTab === 'user') + '" data-login-tab="user">User Portal</button>' +
          '</div>' +

          (state.loginError
            ? '<div class="banner banner-error" role="alert" style="margin-bottom:16px;"><div class="banner-content"><p>' + esc(state.loginError) + '</p></div></div>'
            : '') +
          (state.loginSuccess
            ? '<div class="banner" style="margin-bottom:16px; border-color:var(--success-border); background:var(--success-bg); color:var(--success);"><div class="banner-content"><p>' + esc(state.loginSuccess) + '</p></div></div>'
            : '') +

          (activeTab === 'admin' ? adminFormHtml : userFormHtml) +
        '</section>' +
      '</div>';

    container.querySelectorAll('[data-login-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onSwitchLoginTab(btn.getAttribute('data-login-tab'));
      });
    });

    container.querySelectorAll('[data-user-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onSwitchUserAuthMode(btn.getAttribute('data-user-mode'));
      });
    });

    var openChgBtn = container.querySelector('#open-admin-change-btn');
    if (openChgBtn) {
      openChgBtn.addEventListener('click', function () {
        handlers.onSwitchAdminAuthMode('change');
      });
    }

    var cancelChgBtn = container.querySelector('#cancel-admin-change-btn');
    if (cancelChgBtn) {
      cancelChgBtn.addEventListener('click', function () {
        handlers.onSwitchAdminAuthMode('signin');
      });
    }

    var chgForm = container.querySelector('#admin-change-login-form');
    if (chgForm) {
      chgForm.addEventListener('submit', function (e) {
        e.preventDefault();
        handlers.onChangeAdminCredsFromLogin(
          container.querySelector('#chg-cur-username').value.trim(),
          container.querySelector('#chg-cur-password').value,
          container.querySelector('#chg-new-username').value.trim(),
          container.querySelector('#chg-new-password').value,
          container.querySelector('#chg-confirm-password').value
        );
      });
    }

    var loginForm = container.querySelector('#portal-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var username = container.querySelector('#login-username').value.trim();
        var password = container.querySelector('#login-password').value;
        var confirmEl = container.querySelector('#login-confirm-password');
        var confirmPassword = confirmEl ? confirmEl.value : '';
        var displayEl = container.querySelector('#login-displayname');
        var displayName = displayEl ? displayEl.value.trim() : '';
        handlers.onLoginSubmit(activeTab, username, password, confirmPassword, displayName);
      });
    }
  }

  function renderAdminDashboard(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var quizzes = state.savedQuizzes || [];
    var submissions = state.submissions || [];
    var publishedCount = quizzes.filter(function (q) { return q.status === 'published'; }).length;
    var draftCount = quizzes.length - publishedCount;

    var credsPanelHtml = state.showAdminCredsPanel
      ? '<section class="card card-compact" style="margin-bottom:20px;">' +
          '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:12px;">' +
            '<h2 style="margin:0; font-size:1.08rem;">Change Admin Credentials</h2>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="close-admin-creds-btn">Close</button>' +
          '</div>' +
          (state.adminCredsError
            ? '<div class="banner banner-error" role="alert" style="margin-bottom:12px;"><div class="banner-content"><p>' + esc(state.adminCredsError) + '</p></div></div>'
            : '') +
          '<form id="studio-admin-creds-form" class="form-stack" style="gap:14px;" novalidate>' +
            '<div class="two-col-fields" style="margin-top:0;">' +
              '<div class="field-group">' +
                '<label class="field-label" for="studio-cur-pass">Current Password</label>' +
                '<input id="studio-cur-pass" type="password" class="input-control" placeholder="Verify current password" />' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="field-label" for="studio-new-user">New Admin Username</label>' +
                '<input id="studio-new-user" type="text" class="input-control" value="' + esc(state.auth.username || '') + '" />' +
              '</div>' +
            '</div>' +
            '<div class="two-col-fields" style="margin-top:0;">' +
              '<div class="field-group">' +
                '<label class="field-label" for="studio-new-pass">New Password (min 4 chars)</label>' +
                '<input id="studio-new-pass" type="password" class="input-control" placeholder="New admin password" />' +
              '</div>' +
              '<div class="field-group">' +
                '<label class="field-label" for="studio-confirm-pass">Confirm New Password</label>' +
                '<input id="studio-confirm-pass" type="password" class="input-control" placeholder="Confirm new password" />' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; justify-content:flex-end;">' +
              '<button type="submit" class="btn btn-primary">Save New Admin Credentials</button>' +
            '</div>' +
          '</form>' +
        '</section>'
      : '';

    container.innerHTML =
      '<div class="review-toolbar">' +
        '<div>' +
          '<h1 class="page-title">Admin Studio</h1>' +
          '<p class="page-subtitle">Create, develop, and publish quizzes for learners. Published quizzes appear automatically in the User Portal.</p>' +
        '</div>' +
        '<div style="display:flex; gap:10px; flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-secondary" id="toggle-admin-creds-btn">Change Admin Credentials</button>' +
          '<button type="button" class="btn btn-primary btn-lg" id="admin-new-quiz-btn">+ Create New Quiz</button>' +
        '</div>' +
      '</div>' +
      (state.adminCredsSuccess
        ? '<div class="banner" style="margin-bottom:16px; border-color:var(--success-border); background:var(--success-bg); color:var(--success);"><div class="banner-content"><p>' + esc(state.adminCredsSuccess) + '</p></div></div>'
        : '') +
      credsPanelHtml +

      '<div class="stats-grid" aria-label="Portal summary metrics">' +
        '<div class="stat-card"><span class="stat-label">Total Quizzes</span><strong class="stat-value">' + quizzes.length + '</strong></div>' +
        '<div class="stat-card"><span class="stat-label">Published</span><strong class="stat-value" style="color:var(--success);">' + publishedCount + '</strong></div>' +
        '<div class="stat-card"><span class="stat-label">Drafts</span><strong class="stat-value">' + draftCount + '</strong></div>' +
        '<div class="stat-card"><span class="stat-label">User Attempts</span><strong class="stat-value" style="color:var(--accent-text);">' + submissions.length + '</strong></div>' +
      '</div>' +

      '<section class="card card-compact" style="margin-top:20px;">' +
        '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; flex-wrap:wrap;">' +
          '<h2 style="margin:0; font-size:1.12rem;">Quiz Library</h2>' +
          '<span class="field-meta">Edit or publish any quiz to control User Portal access</span>' +
        '</div>' +
        (quizzes.length === 0
          ? '<div class="empty-state">' +
              '<h3>No quizzes created yet</h3>' +
              '<p>Create your first AI-generated or document-based quiz to publish it to the User Portal.</p>' +
              '<button type="button" class="btn btn-primary" id="empty-admin-create-btn">+ Create New Quiz</button>' +
            '</div>'
          : '<div class="portal-list">' +
              quizzes.map(function (q) {
                var isPublished = q.status === 'published';
                var diffLabel = (q.difficulty || 'medium').charAt(0).toUpperCase() + (q.difficulty || 'medium').slice(1);
                return (
                  '<article class="portal-item-card" data-quiz-id="' + esc(q.id) + '">' +
                    '<div class="portal-item-main">' +
                      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">' +
                        '<h3 class="portal-item-title">' + esc(q.title) + '</h3>' +
                        '<span class="badge ' + (isPublished ? 'badge-success' : 'badge-mock') + '">' + (isPublished ? 'Published' : 'Draft') + '</span>' +
                      '</div>' +
                      '<div class="review-meta-row" style="margin-top:4px;">' +
                        '<span class="badge badge-neutral">' + esc(diffLabel) + '</span>' +
                        '<span class="badge badge-accent">' + (q.questions ? q.questions.length : 0) + ' Questions</span>' +
                        '<span class="field-meta">Tab-switch limit: ' + (q.maxTabSwitches || 2) + ' · Updated ' + esc(formatRelativeDate(q.updatedAt)) + '</span>' +
                      '</div>' +
                    '</div>' +
                    '<div class="portal-item-actions">' +
                      '<button type="button" class="btn btn-secondary btn-sm admin-edit-btn">Edit</button>' +
                      '<button type="button" class="btn btn-ghost btn-sm admin-preview-btn">Preview</button>' +
                      '<button type="button" class="btn ' + (isPublished ? 'btn-secondary' : 'btn-primary') + ' btn-sm admin-toggle-publish-btn">' +
                        (isPublished ? 'Unpublish' : 'Publish') +
                      '</button>' +
                      '<button type="button" class="btn btn-danger-ghost btn-sm admin-delete-btn">Delete</button>' +
                    '</div>' +
                  '</article>'
                );
              }).join('') +
            '</div>') +
      '</section>' +

      '<section class="card card-compact" style="margin-top:20px;">' +
        '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; flex-wrap:wrap;">' +
          '<h2 style="margin:0; font-size:1.12rem;">Learner Submissions &amp; Integrity Log</h2>' +
          '<span class="field-meta">Tracks user scores, tab switches, and auto-submissions</span>' +
        '</div>' +
        (submissions.length === 0
          ? '<p class="field-hint">No user attempts recorded yet. Sign in to the User Portal to test a published quiz in fullscreen lock mode.</p>'
          : '<div class="portal-list">' +
              submissions.slice(0, 15).map(function (sub) {
                var flagged = sub.tabSwitches > 0 || sub.fullscreenExits > 0 || sub.autoSubmitted;
                var used = QuizApp.Store.getAttemptsUsed(sub.quizId, sub.username);
                var allowed = QuizApp.Store.getAllowedAttempts(sub.quizId, sub.username);
                var canGrantMore = used >= allowed;
                var nextAttemptNum = allowed + 1;
                return (
                  '<div class="portal-item-card">' +
                    '<div class="portal-item-main">' +
                      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                        '<strong>' + esc(sub.displayName) + '</strong>' +
                        '<span class="field-meta">(' + esc(sub.username) + ')</span>' +
                        '<span class="badge ' + (sub.percent >= 70 ? 'badge-success' : 'badge-neutral') + '">' + sub.score + '/' + sub.total + ' (' + sub.percent + '%)</span>' +
                        '<span class="badge badge-accent">Attempts: ' + used + ' / ' + allowed + '</span>' +
                        (flagged
                          ? '<span class="badge badge-danger">' +
                              (sub.autoSubmitted ? 'Auto-Submitted · ' : '') +
                              sub.tabSwitches + ' tab switch' + (sub.tabSwitches === 1 ? '' : 'es') +
                              (sub.fullscreenExits ? ' · ' + sub.fullscreenExits + ' FS exit' : '') +
                            '</span>'
                          : '<span class="badge badge-live">Clean Focus</span>') +
                      '</div>' +
                      '<div class="field-meta" style="margin-top:4px;">' + esc(sub.quizTitle) + ' · ' + esc(formatRelativeDate(sub.submittedAt)) + '</div>' +
                    '</div>' +
                    '<div class="portal-item-actions">' +
                      (canGrantMore
                        ? '<button type="button" class="btn btn-secondary btn-sm admin-grant-attempt-btn" data-grant-quiz="' + esc(sub.quizId) + '" data-grant-user="' + esc(sub.username) + '">' +
                            'Grant ' + (nextAttemptNum === 2 ? '2nd' : nextAttemptNum + 'th') + ' Attempt' +
                          '</button>'
                        : '<span class="badge badge-live">Next Attempt Ready</span>') +
                    '</div>' +
                  '</div>'
                );
              }).join('') +
            '</div>') +
      '</section>';

    container.querySelector('#admin-new-quiz-btn').addEventListener('click', handlers.onAdminCreateNew);
    container.querySelector('#toggle-admin-creds-btn').addEventListener('click', handlers.onToggleAdminCredsPanel);
    var closeCredsBtn = container.querySelector('#close-admin-creds-btn');
    if (closeCredsBtn) closeCredsBtn.addEventListener('click', handlers.onToggleAdminCredsPanel);
    var studioCredsForm = container.querySelector('#studio-admin-creds-form');
    if (studioCredsForm) {
      studioCredsForm.addEventListener('submit', function (e) {
        e.preventDefault();
        handlers.onChangeAdminCredsInStudio(
          container.querySelector('#studio-cur-pass').value,
          container.querySelector('#studio-new-user').value.trim(),
          container.querySelector('#studio-new-pass').value,
          container.querySelector('#studio-confirm-pass').value
        );
      });
    }
    var emptyCreate = container.querySelector('#empty-admin-create-btn');
    if (emptyCreate) emptyCreate.addEventListener('click', handlers.onAdminCreateNew);

    container.querySelectorAll('.admin-grant-attempt-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.onAdminGrantAttempt(
          btn.getAttribute('data-grant-quiz'),
          btn.getAttribute('data-grant-user')
        );
      });
    });

    container.querySelectorAll('.portal-item-card[data-quiz-id]').forEach(function (card) {
      var qid = card.getAttribute('data-quiz-id');
      card.querySelector('.admin-edit-btn').addEventListener('click', function () {
        handlers.onAdminEditQuiz(qid);
      });
      card.querySelector('.admin-preview-btn').addEventListener('click', function () {
        handlers.onAdminPreviewQuiz(qid);
      });
      card.querySelector('.admin-toggle-publish-btn').addEventListener('click', function () {
        handlers.onAdminTogglePublish(qid);
      });
      card.querySelector('.admin-delete-btn').addEventListener('click', function () {
        handlers.onAdminDeleteQuiz(qid);
      });
    });
  }

  function renderUserPortal(container, state, handlers) {
    var esc = QuizApp.Validation.escapeHtml;
    var published = (state.savedQuizzes || []).filter(function (q) {
      return q.status === 'published' && q.questions && q.questions.length > 0;
    });
    var userSubs = (state.submissions || []).filter(function (s) {
      return s.username === state.auth.username;
    });

    container.innerHTML =
      '<div class="page-intro">' +
        '<h1 class="page-title">Welcome, ' + esc(state.auth.displayName || state.auth.username) + '</h1>' +
        '<p class="page-subtitle">Select an available quiz below to begin your assessment.</p>' +
      '</div>' +

      '<div class="banner banner-warning" style="margin-bottom:20px;">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
          '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>' +
          '<path d="M7 11V7a5 5 0 0 1 10 0v4"></path>' +
        '</svg>' +
        '<div class="banner-content">' +
          '<div class="banner-title">Fullscreen &amp; No-Tab-Switch Exam Mode</div>' +
          '<p>Quizzes open automatically in <strong>fullscreen</strong>. Once started, switching browser tabs, minimizing, or leaving the window is prohibited and will trigger an automatic submission after repeated switches.</p>' +
        '</div>' +
      '</div>' +

      (published.length === 0
        ? '<div class="empty-state">' +
            '<h3>No published quizzes available</h3>' +
            '<p>Ask an Admin to create and publish a quiz in the Admin Portal first.</p>' +
          '</div>'
        : '<div class="portal-list">' +
            published.map(function (q) {
              var diffLabel = (q.difficulty || 'medium').charAt(0).toUpperCase() + (q.difficulty || 'medium').slice(1);
              var lastAttempt = userSubs.find(function (s) { return s.quizId === q.id; });
              var used = QuizApp.Store.getAttemptsUsed(q.id, state.auth.username);
              var allowed = QuizApp.Store.getAllowedAttempts(q.id, state.auth.username);
              var canAttempt = used < allowed;
              return (
                '<article class="card card-compact portal-item-card" data-user-quiz-id="' + esc(q.id) + '">' +
                  '<div class="portal-item-main">' +
                    '<h2 style="margin:0 0 6px; font-size:1.12rem;">' + esc(q.title) + '</h2>' +
                    '<div class="review-meta-row" style="margin-top:0;">' +
                      '<span class="badge badge-neutral">' + esc(diffLabel) + '</span>' +
                      '<span class="badge badge-accent">' + q.questions.length + ' Questions</span>' +
                      '<span class="badge badge-mock">Fullscreen Lock · Max ' + (q.maxTabSwitches || 2) + ' tab warnings</span>' +
                      (lastAttempt
                        ? '<span class="badge badge-success">Last Score: ' + lastAttempt.score + '/' + lastAttempt.total + ' (' + lastAttempt.percent + '%)</span>'
                        : '') +
                      (allowed > 1 && canAttempt
                        ? '<span class="badge badge-live">Attempt ' + (used + 1) + ' of ' + allowed + ' Granted by Admin</span>'
                        : '') +
                    '</div>' +
                  '</div>' +
                  '<div class="portal-item-actions">' +
                    (canAttempt
                      ? '<button type="button" class="btn btn-primary user-start-quiz-btn">Start Quiz (Fullscreen) →</button>'
                      : '<button type="button" class="btn btn-secondary" disabled>Completed · Ask Admin for 2nd Attempt</button>') +
                  '</div>' +
                '</article>'
              );
            }).join('') +
          '</div>');

    container.querySelectorAll('.portal-item-card[data-user-quiz-id]').forEach(function (card) {
      var qid = card.getAttribute('data-user-quiz-id');
      var startBtn = card.querySelector('.user-start-quiz-btn');
      if (startBtn) {
        startBtn.addEventListener('click', function () {
          handlers.onUserStartQuiz(qid);
        });
      }
    });
  }

  QuizApp.PortalViews = {
    renderLogin: renderLogin,
    renderAdminDashboard: renderAdminDashboard,
    renderUserPortal: renderUserPortal
  };
})(window);
