(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function validateCreateConfig(config) {
    var errors = {};
    var sourceType =
      config.sourceType === 'text' ? 'text' : config.sourceType === 'file' ? 'file' : 'topic';

    if (sourceType === 'topic') {
      var topic = (config.topic || '').trim();
      if (!topic) {
        errors.sourceInput = 'Please enter a topic for your quiz (for example, "Photosynthesis" or "World War II").';
      } else if (topic.length < 2) {
        errors.sourceInput = 'Topic must be at least 2 characters long.';
      } else if (topic.length > 160) {
        errors.sourceInput = 'Keep the topic concise (under 160 characters), or switch to Paste Source Text for longer content.';
      }
    } else if (sourceType === 'file') {
      var docText = (config.documentText || '').trim();
      if (!config.uploadedFile && !docText) {
        errors.sourceInput = 'Please upload a document (.txt, .md, .docx, .pdf, .html, .csv, .rtf, .json) to generate questions from.';
      } else if (docText.length < 40) {
        errors.sourceInput = 'This document does not contain enough readable text (' + docText.length + ' characters). Please upload a richer file.';
      }
    } else {
      var text = (config.sourceText || '').trim();
      if (!text) {
        errors.sourceInput = 'Please paste source text (notes, an article excerpt, or study material) to generate questions from.';
      } else if (text.length < 40) {
        errors.sourceInput = 'Source text is too short (' + text.length + ' characters). Paste at least 40 characters so we can build meaningful questions.';
      } else if (text.length > 15000) {
        errors.sourceInput = 'Source text exceeds 15,000 characters. Please trim it to the key section you want quizzed.';
      }
    }

    var count = Number(config.questionCount);
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      errors.questionCount = 'Choose between 1 and 20 questions.';
    }

    if (['easy', 'medium', 'hard'].indexOf(config.difficulty) === -1) {
      errors.difficulty = 'Select a valid difficulty level.';
    }

    if (['multiple_choice', 'true_false', 'mix'].indexOf(config.questionType) === -1) {
      errors.questionType = 'Select a valid question type.';
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors: errors
    };
  }

  function validateQuestion(question) {
    var errors = [];
    if (!question || typeof question !== 'object') {
      return ['Invalid question object.'];
    }

    var prompt = (question.prompt || '').trim();
    if (!prompt) {
      errors.push('Question text cannot be empty.');
    }

    var options = Array.isArray(question.options) ? question.options : [];
    if (question.type === 'true_false') {
      if (options.length !== 2) {
        errors.push('True/False questions must have exactly 2 options.');
      }
    } else {
      if (options.length < 2) {
        errors.push('Multiple choice questions need at least 2 answer options.');
      }
    }

    var trimmedOptions = options.map(function (opt) {
      return String(opt == null ? '' : opt).trim();
    });

    if (trimmedOptions.some(function (opt) { return !opt; })) {
      errors.push('All answer options must have text.');
    }

    var normalized = trimmedOptions.map(function (opt) { return opt.toLowerCase(); });
    var uniqueCount = new Set(normalized.filter(Boolean)).size;
    if (uniqueCount < normalized.filter(Boolean).length) {
      errors.push('Answer options must be distinct.');
    }

    if (
      !Number.isInteger(question.correctIndex) ||
      question.correctIndex < 0 ||
      question.correctIndex >= options.length
    ) {
      errors.push('Select which option is the correct answer.');
    }

    if (!(question.explanation || '').trim()) {
      errors.push('Add a brief explanation so learners understand the answer.');
    }

    return errors;
  }

  function validateQuizQuestions(questions) {
    if (!Array.isArray(questions) || questions.length === 0) {
      return {
        isValid: false,
        quizError: 'A quiz must contain at least 1 question before you can start.',
        byQuestionId: {}
      };
    }

    var byQuestionId = {};
    var hasAnyError = false;

    questions.forEach(function (q) {
      var qErrors = validateQuestion(q);
      if (qErrors.length > 0) {
        byQuestionId[q.id] = qErrors;
        hasAnyError = true;
      }
    });

    return {
      isValid: !hasAnyError,
      quizError: hasAnyError ? 'Fix the highlighted question issues before starting the quiz.' : '',
      byQuestionId: byQuestionId
    };
  }

  function normalizeQuestion(raw, index) {
    var type = raw && raw.type === 'true_false' ? 'true_false' : 'multiple_choice';
    var options;

    if (type === 'true_false') {
      options = ['True', 'False'];
    } else {
      options = Array.isArray(raw && raw.options)
        ? raw.options.map(function (o) { return String(o == null ? '' : o).trim(); }).filter(Boolean).slice(0, 6)
        : [];
      while (options.length < 4) {
        options.push('Option ' + (options.length + 1));
      }
    }

    var correctIndex = Number(raw && raw.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
      correctIndex = 0;
    }

    return {
      id: (raw && raw.id) || ('q_' + Date.now() + '_' + index + '_' + Math.random().toString(36).slice(2, 6)),
      type: type,
      prompt: String((raw && raw.prompt) || '').trim(),
      options: options,
      correctIndex: correctIndex,
      hint: String((raw && raw.hint) || '').trim(),
      explanation: String((raw && raw.explanation) || '').trim()
    };
  }

  QuizApp.Validation = {
    escapeHtml: escapeHtml,
    validateCreateConfig: validateCreateConfig,
    validateQuestion: validateQuestion,
    validateQuizQuestions: validateQuizQuestions,
    normalizeQuestion: normalizeQuestion
  };
})(window);
