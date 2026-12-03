(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  function buildPrompt(config) {
    var typeRule =
      config.questionType === 'multiple_choice'
        ? 'Every question MUST have type "multiple_choice" with exactly 4 distinct options.'
        : config.questionType === 'true_false'
          ? 'Every question MUST have type "true_false" with options ["True", "False"].'
          : 'Use a balanced mix of "multiple_choice" (4 distinct options) and "true_false" (options ["True", "False"]).';

    var docText = String(config.documentText || '').trim();
    if (docText.length > 24000) {
      docText = docText.slice(0, 24000) + '\n[Document truncated to key portion]';
    }
    var sourceBlock =
      config.sourceType === 'file'
        ? 'Identify the most important concepts and key points from this uploaded document' +
          (config.uploadedFile ? ' (' + config.uploadedFile.fileName + ')' : '') +
          ' and generate quiz questions strictly grounded in them:\n"""\n' + docText + '\n"""'
        : config.sourceType === 'text'
          ? 'Generate questions strictly grounded in this source text:\n"""\n' + config.sourceText.trim() + '\n"""'
          : 'Topic: "' + config.topic.trim() + '"';

    return [
      'You are an expert educational quiz author.',
      'Return ONLY valid JSON matching this exact shape (no markdown fences, no commentary):',
      '{',
      '  "title": "Concise quiz title",',
      '  "questions": [',
      '    {',
      '      "type": "multiple_choice" | "true_false",',
      '      "prompt": "Clear, unambiguous question text",',
      '      "options": ["Option A", "Option B", "Option C", "Option D"],',
      '      "correctIndex": 0,',
      '      "hint": "Helpful clue that nudges thinking without giving away the answer",',
      '      "explanation": "Brief 1-2 sentence explanation of why the answer is correct"',
      '    }',
      '  ]',
      '}',
      '',
      'Requirements:',
      '- Generate exactly ' + config.questionCount + ' questions.',
      '- Difficulty: ' + config.difficulty + '.',
      '- ' + typeRule,
      '- Write all questions, options, hints, and explanations in clear, natural, conversational human language (avoid raw formatting symbols, code-style key/value syntax, or difficulty tags like "[Medium]").',
      '- Match the human language of the provided topic or document.',
      '- ' + sourceBlock
    ].join('\n');
  }

  function extractJsonPayload(rawText) {
    var trimmed = String(rawText || '').trim();
    var fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      trimmed = fenceMatch[1].trim();
    }
    var firstBrace = trimmed.indexOf('{');
    var lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      trimmed = trimmed.slice(firstBrace, lastBrace + 1);
    }
    var parsed = JSON.parse(trimmed);
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error('The AI response did not include any quiz questions.');
    }
    return {
      title: String(parsed.title || 'Generated Quiz').trim(),
      questions: parsed.questions.map(QuizApp.Validation.normalizeQuestion)
    };
  }

  async function callGemini(config, settings, signal) {
    var model = (settings.model || 'gemini-2.5-flash').trim();
    var apiKey = (settings.apiKey || '').trim();
    if (!apiKey) {
      throw new Error('Gemini API key is missing. Open AI Settings to enter a key or switch to Mock Generator.');
    }

    var url =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent?key=' +
      encodeURIComponent(apiKey);

    var response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(config) }] }],
        generationConfig: {
          temperature: 0.5,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      var errBody = await response.text().catch(function () { return ''; });
      throw new Error('Gemini API returned ' + response.status + (errBody ? ': ' + errBody.slice(0, 180) : ''));
    }

    var data = await response.json();
    var candidateText =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0] &&
      data.candidates[0].content.parts[0].text;

    if (!candidateText) {
      throw new Error('Gemini returned an empty response.');
    }

    return extractJsonPayload(candidateText);
  }

  async function callOpenAICompatible(config, settings, signal) {
    var endpoint = (settings.endpoint || 'https://api.openai.com/v1/chat/completions').trim();
    var model = (settings.model || 'gpt-4o-mini').trim();
    var apiKey = (settings.apiKey || '').trim();

    if (!endpoint) {
      throw new Error('API endpoint URL is missing in AI Settings.');
    }

    var headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
      headers.Authorization = 'Bearer ' + apiKey;
    }

    var response = await fetch(endpoint, {
      method: 'POST',
      headers: headers,
      signal: signal,
      body: JSON.stringify({
        model: model,
        temperature: 0.5,
        messages: [
          { role: 'system', content: 'You generate structured educational quizzes in strict JSON format.' },
          { role: 'user', content: buildPrompt(config) }
        ]
      })
    });

    if (!response.ok) {
      var errBody = await response.text().catch(function () { return ''; });
      throw new Error('API request failed (' + response.status + ')' + (errBody ? ': ' + errBody.slice(0, 180) : ''));
    }

    var data = await response.json();
    var content =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content;

    if (!content) {
      throw new Error('The AI endpoint returned an empty message.');
    }

    return extractJsonPayload(content);
  }

  QuizApp.LiveProvider = {
    callGemini: callGemini,
    callOpenAICompatible: callOpenAICompatible
  };
})(window);
