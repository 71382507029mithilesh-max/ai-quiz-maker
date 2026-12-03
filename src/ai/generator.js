(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function sleep(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      var timer = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener(
          'abort',
          function () {
            clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          },
          { once: true }
        );
      }
    });
  }

  async function generateQuiz(config, settings, options) {
    var signal = options && options.signal;
    var onProgress = (options && options.onProgress) || function () {};
    var provider = settings && settings.provider ? settings.provider : 'mock';

    onProgress(0);

    var result;
    var generatorMeta;

    if (provider === 'gemini') {
      onProgress(1);
      result = await QuizApp.LiveProvider.callGemini(config, settings, signal);
      onProgress(2);
      generatorMeta = {
        mode: 'live',
        label: 'Live AI · Gemini (' + (settings.model || 'gemini-2.5-flash') + ')'
      };
    } else if (provider === 'openai') {
      onProgress(1);
      result = await QuizApp.LiveProvider.callOpenAICompatible(config, settings, signal);
      onProgress(2);
      generatorMeta = {
        mode: 'live',
        label: 'Live AI · ' + (settings.model || 'OpenAI-Compatible')
      };
    } else {
      await sleep(240, signal);
      onProgress(1);
      await sleep(260, signal);
      result = QuizApp.MockGenerator.generate(config);
      onProgress(2);
      await sleep(200, signal);
      generatorMeta = {
        mode: 'mock',
        label: 'Smart Mock Generator (Local)'
      };
    }

    return {
      id: 'quiz_' + Date.now(),
      title: result.title,
      difficulty: config.difficulty,
      questionType: config.questionType,
      sourceType: config.sourceType,
      generatorMeta: generatorMeta,
      questions: result.questions
    };
  }

  QuizApp.Generator = {
    generateQuiz: generateQuiz
  };
})(window);
