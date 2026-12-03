(function (global) {
  'use strict';

  var QuizApp = (global.QuizApp = global.QuizApp || {});

  var TOPIC_BANKS = [
    {
      keywords: ['javascript', 'js', 'dom', 'async', 'promise', 'react', 'typescript', 'web'],
      title: 'JavaScript & Modern Web',
      questions: [
        {
          type: 'multiple_choice',
          difficulty: 'easy',
          prompt: 'Which keyword declares a block-scoped variable that cannot be reassigned?',
          options: ['const', 'var', 'let', 'static'],
          correctIndex: 0,
          hint: 'Think of the keyword named after "constant".',
          explanation: 'const creates a block-scoped binding that cannot be reassigned after initialization.'
        },
        {
          type: 'true_false',
          difficulty: 'easy',
          prompt: 'In JavaScript, Array.prototype.map() mutates the original array in place.',
          options: ['True', 'False'],
          correctIndex: 1,
          hint: 'Consider whether map() returns a brand-new array or changes the existing one.',
          explanation: 'False. map() is non-mutating and returns a new array containing the transformed elements.'
        },
        {
          type: 'multiple_choice',
          difficulty: 'medium',
          prompt: 'What does Promise.all([p1, p2]) do if p2 rejects before p1 resolves?',
          options: [
            'It immediately rejects with p2\'s rejection reason',
            'It waits for p1 and returns [result1, null]',
            'It retries p2 automatically once',
            'It resolves with only p1\'s value'
          ],
          correctIndex: 0,
          hint: 'Promise.all follows fail-fast behavior.',
          explanation: 'Promise.all() rejects immediately as soon as any input promise rejects, returning that first rejection reason.'
        },
        {
          type: 'multiple_choice',
          difficulty: 'hard',
          prompt: 'In the JavaScript event loop, which queue is drained completely before the next macrotask runs?',
          options: [
            'The microtask queue (e.g., Promise callbacks)',
            'The animation frame queue',
            'The setTimeout timer queue',
            'The network I/O polling queue'
          ],
          correctIndex: 0,
          hint: 'Promise .then() callbacks run sooner than setTimeout(..., 0).',
          explanation: 'After each macrotask, the runtime drains the entire microtask queue (including resolved Promise handlers) before starting the next macrotask.'
        },
        {
          type: 'true_false',
          difficulty: 'medium',
          prompt: 'Using === in JavaScript performs strict equality comparison without automatic type coercion.',
          options: ['True', 'False'],
          correctIndex: 0,
          hint: 'Compare == (loose) vs === (strict).',
          explanation: 'True. Strict equality (===) checks both value and type without converting operands first.'
        }
      ]
    },
    {
      keywords: ['photosynthesis', 'plant', 'chlorophyll', 'biology', 'cell', 'glucose'],
      title: 'Photosynthesis & Plant Biology',
      questions: [
        {
          type: 'multiple_choice',
          difficulty: 'easy',
          prompt: 'Which pigment captures light energy in plant chloroplasts during photosynthesis?',
          options: ['Chlorophyll', 'Hemoglobin', 'Melanin', 'Keratin'],
          correctIndex: 0,
          hint: 'It is the pigment responsible for giving leaves their green color.',
          explanation: 'Chlorophyll absorbs blue and red wavelengths of light to power photosynthesis and reflects green light.'
        },
        {
          type: 'true_false',
          difficulty: 'easy',
          prompt: 'Oxygen is released as a byproduct during the light-dependent reactions of photosynthesis.',
          options: ['True', 'False'],
          correctIndex: 0,
          hint: 'Think about what plants release into the atmosphere when splitting water molecules.',
          explanation: 'True. Splitting water molecules during the light-dependent reactions releases oxygen gas (O₂).'
        },
        {
          type: 'multiple_choice',
          difficulty: 'medium',
          prompt: 'Where inside the chloroplast does the Calvin cycle (light-independent stage) take place?',
          options: ['Stroma', 'Thylakoid lumen', 'Mitochondrial matrix', 'Nucleolus'],
          correctIndex: 0,
          hint: 'It is the fluid-filled space surrounding the thylakoid stacks.',
          explanation: 'The Calvin cycle occurs in the stroma of the chloroplast, using ATP and NADPH to fix carbon dioxide into sugars.'
        },
        {
          type: 'multiple_choice',
          difficulty: 'hard',
          prompt: 'Which enzyme catalyzes the initial carbon fixation step in the Calvin cycle?',
          options: ['RuBisCO', 'ATP synthase', 'Amylase', 'DNA polymerase'],
          correctIndex: 0,
          hint: 'Its full name starts with Ribulose-1,5-bisphosphate carboxylase-oxygenase.',
          explanation: 'RuBisCO attaches atmospheric CO₂ to RuBP to start the Calvin cycle.'
        },
        {
          type: 'true_false',
          difficulty: 'medium',
          prompt: 'Stomata on plant leaves close completely during photosynthesis to maximize CO₂ intake.',
          options: ['True', 'False'],
          correctIndex: 1,
          hint: 'How does carbon dioxide enter the leaf from the surrounding air?',
          explanation: 'False. Stomata must open to allow CO₂ to diffuse into the leaf, though they may close during drought to conserve water.'
        }
      ]
    },
    {
      keywords: ['space', 'planet', 'solar', 'astronomy', 'mars', 'sun', 'moon', 'galaxy'],
      title: 'Solar System & Astronomy',
      questions: [
        {
          type: 'multiple_choice',
          difficulty: 'easy',
          prompt: 'Which planet in our solar system is known as the "Red Planet" due to iron oxide on its surface?',
          options: ['Mars', 'Venus', 'Mercury', 'Jupiter'],
          correctIndex: 0,
          hint: 'It is the fourth planet from the Sun.',
          explanation: 'Mars gets its reddish appearance from iron oxide (rust) covering much of its rocky surface.'
        },
        {
          type: 'true_false',
          difficulty: 'easy',
          prompt: 'Venus is the hottest planet in the solar system despite Mercury being closer to the Sun.',
          options: ['True', 'False'],
          correctIndex: 0,
          hint: 'Think about the effect of a dense carbon dioxide atmosphere.',
          explanation: 'True. Venus has a thick CO₂ atmosphere that traps heat via a runaway greenhouse effect.'
        },
        {
          type: 'multiple_choice',
          difficulty: 'medium',
          prompt: 'What force primarily keeps planets orbiting around the Sun?',
          options: ['Gravity', 'Magnetism', 'Solar wind pressure', 'Nuclear fusion'],
          correctIndex: 0,
          hint: 'Isaac Newton formulated the universal law describing this attraction between masses.',
          explanation: 'Gravitational attraction between the Sun and each planet balances the planet\'s forward orbital momentum.'
        },
        {
          type: 'multiple_choice',
          difficulty: 'hard',
          prompt: 'Which moon of Saturn is notable for having a dense nitrogen atmosphere and liquid hydrocarbon lakes?',
          options: ['Titan', 'Europa', 'Ganymede', 'Phobos'],
          correctIndex: 0,
          hint: 'It is Saturn\'s largest moon.',
          explanation: 'Titan is the only known moon with a substantial atmosphere and stable liquid lakes (of methane and ethane) on its surface.'
        },
        {
          type: 'true_false',
          difficulty: 'medium',
          prompt: 'A light-year is a unit that measures time rather than distance.',
          options: ['True', 'False'],
          correctIndex: 1,
          hint: 'Consider how far light travels over one Earth year.',
          explanation: 'False. A light-year is a unit of distance—the distance light travels in a vacuum in one Julian year (~9.46 trillion km).'
        }
      ]
    }
  ];

  var STOPWORDS = new Set([
    'about', 'above', 'after', 'again', 'against', 'among', 'because', 'before', 'being',
    'below', 'between', 'could', 'during', 'every', 'first', 'found', 'great', 'however',
    'important', 'including', 'into', 'large', 'many', 'more', 'most', 'often', 'other',
    'several', 'should', 'since', 'small', 'some', 'such', 'than', 'that', 'their', 'them',
    'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'until', 'using',
    'very', 'water', 'where', 'which', 'while', 'with', 'within', 'without', 'would', 'years'
  ]);

  function pickTypes(questionType, count) {
    var types = [];
    for (var i = 0; i < count; i++) {
      if (questionType === 'multiple_choice' || questionType === 'true_false') {
        types.push(questionType);
      } else {
        types.push(i % 3 === 2 ? 'true_false' : 'multiple_choice');
      }
    }
    return types;
  }

  function shuffleWithCorrect(correctOption, distractors) {
    var uniqueDistractors = [];
    distractors.forEach(function (d) {
      var clean = String(d || '').trim();
      if (clean && clean.toLowerCase() !== correctOption.toLowerCase() && uniqueDistractors.indexOf(clean) === -1) {
        uniqueDistractors.push(clean);
      }
    });

    var fallbacks = [
      'None of the listed statements',
      'An unrelated secondary factor',
      'Only when external conditions reverse'
    ];
    while (uniqueDistractors.length < 3) {
      uniqueDistractors.push(fallbacks[uniqueDistractors.length]);
    }

    var options = [correctOption].concat(uniqueDistractors.slice(0, 3));
    var targetSlot = Math.floor(Math.random() * 4);
    var temp = options[0];
    options[0] = options[targetSlot];
    options[targetSlot] = temp;

    return { options: options, correctIndex: targetSlot };
  }

  function toProseForQuiz(rawText) {
    return String(rawText || '')
      .replace(/\r\n?/g, '\n')
      .replace(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+[.)]\s+/gm, '')
      .replace(/(\*\*|__)(.*?)\1/g, '$2')
      .replace(/(\*|_)(.*?)\1/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\t+/g, ', ')
      .trim();
  }

  function splitSentences(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .split(/(?<=[.!?])\s+|\n+/)
      .map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(function (s) { return s.length >= 24; });
  }

  function extractCandidateTerms(text) {
    var words = text.match(/[A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F-]{3,}/g) || [];
    var freq = {};
    words.forEach(function (w) {
      var lower = w.toLowerCase();
      if (!STOPWORDS.has(lower)) {
        freq[w] = (freq[w] || 0) + 1;
      }
    });
    return Object.keys(freq).sort(function (a, b) {
      return freq[b] - freq[a] || b.length - a.length;
    });
  }

  function capitalizeFirst(str) {
    var t = String(str || '').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  function trimTrailingPeriod(str) {
    return String(str || '').trim().replace(/[.!?]+$/, '');
  }

  function extractFactPatterns(sentences) {
    var definitions = [];
    sentences.forEach(function (s) {
      var defMatch = s.match(/^([A-Z\u00C0-\u024F][^,.]{2,48}?)\s+(is|are|refers to|means)\s+([^.!?]{12,120})[.!?]?$/);
      if (defMatch) {
        definitions.push({
          sentence: s,
          subject: defMatch[1].trim(),
          verb: defMatch[2].trim(),
          predicate: capitalizeFirst(trimTrailingPeriod(defMatch[3]))
        });
      }
    });
    return definitions;
  }

  function selectImportantSentences(sentences, terms) {
    if (sentences.length <= 1) return sentences;
    var topTerms = new Set(terms.slice(0, 12).map(function (t) { return t.toLowerCase(); }));

    var scored = sentences.map(function (s, idx) {
      var score = 0;
      var len = s.length;
      if (len >= 45 && len <= 190) score += 3;
      else if (len >= 30) score += 1;

      if (/\b(is|are|refers to|means|absorbs|converts|produces|releases|uses|helps|contains|creates|causes|enables|improves|reduces|automates)\b/i.test(s)) {
        score += 3;
      }
      if (/\d+/.test(s)) score += 1;

      var words = s.toLowerCase().match(/[a-z\u00C0-\u024F0-9-]{4,}/g) || [];
      words.forEach(function (w) {
        if (topTerms.has(w)) score += 2;
      });

      return { sentence: s, score: score, idx: idx };
    });

    scored.sort(function (a, b) {
      return b.score - a.score || a.idx - b.idx;
    });

    return scored.map(function (item) { return item.sentence; });
  }

  function buildFromSourceText(config) {
    var rawSource = config.sourceType === 'file' ? config.documentText : config.sourceText;
    var text = toProseForQuiz(rawSource);
    var rawSentences = splitSentences(text);
    if (rawSentences.length === 0) {
      rawSentences = [text];
    }
    var terms = extractCandidateTerms(text);
    var sentences = selectImportantSentences(rawSentences, terms);
    var definitions = extractFactPatterns(sentences);
    var types = pickTypes(config.questionType, config.questionCount);
    var questions = [];

    for (var i = 0; i < types.length; i++) {
      var sentence = sentences[i % sentences.length];
      var cleanSentence = capitalizeFirst(trimTrailingPeriod(sentence)) + '.';
      var qType = types[i];

      var sentenceTerms = (sentence.match(/[A-Za-z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F-]{4,}/g) || []).filter(function (w) {
        return !STOPWORDS.has(w.toLowerCase());
      });
      var keyTerm = sentenceTerms[0] || terms[i % Math.max(1, terms.length)] || 'concept';

      if (qType === 'true_false') {
        var makeFalse = i % 2 === 1;
        var statement = cleanSentence;
        var explanation = 'True. According to the document, ' + cleanSentence.charAt(0).toLowerCase() + cleanSentence.slice(1);
        var hint = 'Review the section discussing ' + keyTerm + '.';

        if (makeFalse) {
          var swapTerm = terms.find(function (t, tIdx) {
            return t.toLowerCase() !== keyTerm.toLowerCase() && (tIdx >= (i % Math.max(1, terms.length)));
          }) || terms.find(function (t) {
            return t.toLowerCase() !== keyTerm.toLowerCase();
          });

          if (swapTerm && sentence.indexOf(keyTerm) !== -1) {
            statement = capitalizeFirst(trimTrailingPeriod(sentence.replace(new RegExp('\\b' + keyTerm + '\\b'), swapTerm))) + '.';
            explanation = 'False. The material states "' + keyTerm + '" here rather than "' + swapTerm + '": ' + cleanSentence;
            hint = 'Double-check whether "' + swapTerm + '" actually plays that role in the material.';
          } else if (/\b(is|are|can|will|does)\b/i.test(cleanSentence)) {
            statement = cleanSentence.replace(/\b(is|are|can|will|does)\b/i, '$1 not');
            explanation = 'False. The source material states the opposite: ' + cleanSentence;
            hint = 'Check whether the statement reverses a fact from the material.';
          } else {
            makeFalse = false;
          }
        }

        questions.push({
          id: 'mock_txt_' + i,
          type: 'true_false',
          prompt: 'True or False: ' + statement,
          options: ['True', 'False'],
          correctIndex: makeFalse ? 1 : 0,
          hint: hint,
          explanation: explanation
        });
      } else {
        var defEntry = definitions[i];
        var actionMatch = !defEntry && sentence.match(/^([A-Z\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F -]{2,40}?)\s+(absorbs|converts|produces|releases|uses|helps|contains|creates|causes|enables|measures|describes)\s+([^.!?]{8,110})[.!?]?$/i);

        if (defEntry && definitions.length >= 2) {
          var otherDefs = definitions
            .filter(function (d) { return d.subject !== defEntry.subject; })
            .map(function (d) { return d.predicate; });
          var defShuffled = shuffleWithCorrect(defEntry.predicate, otherDefs);
          var promptWord = defEntry.verb === 'are' ? 'are' : 'is';

          questions.push({
            id: 'mock_txt_' + i,
            type: 'multiple_choice',
            prompt: 'According to the material, what ' + promptWord + ' ' + defEntry.subject + '?',
            options: defShuffled.options,
            correctIndex: defShuffled.correctIndex,
            hint: 'Think about how the material introduces ' + defEntry.subject + '.',
            explanation: defEntry.subject + ' ' + defEntry.verb + ' ' + defEntry.predicate.charAt(0).toLowerCase() + defEntry.predicate.slice(1) + '.'
          });
        } else if (actionMatch) {
          var subj = actionMatch[1].trim();
          var actVerb = actionMatch[2].trim().toLowerCase();
          var objPhrase = capitalizeFirst(trimTrailingPeriod(actionMatch[3]));
          var otherPredicates = sentences
            .filter(function (s) { return s !== sentence; })
            .map(function (s) { return capitalizeFirst(trimTrailingPeriod(s)); })
            .slice(0, 3);
          var actShuffled = shuffleWithCorrect(capitalizeFirst(actVerb) + ' ' + objPhrase.charAt(0).toLowerCase() + objPhrase.slice(1), otherPredicates);

          questions.push({
            id: 'mock_txt_' + i,
            type: 'multiple_choice',
            prompt: 'Based on the document, what does ' + subj + ' do?',
            options: actShuffled.options,
            correctIndex: actShuffled.correctIndex,
            hint: 'Focus on the role or action associated with ' + subj + '.',
            explanation: cleanSentence
          });
        } else {
          var blanked = trimTrailingPeriod(sentence.replace(new RegExp('\\b' + keyTerm + '\\b'), '______')) + '.';
          var mcPrompt = blanked === cleanSentence
            ? 'Which concept is directly described by this statement: "' + cleanSentence + '"'
            : 'Which term best completes this statement from the material? "' + blanked + '"';

          var distractors = terms.filter(function (t) {
            return t.toLowerCase() !== keyTerm.toLowerCase();
          });
          var shuffled = shuffleWithCorrect(keyTerm, distractors);

          questions.push({
            id: 'mock_txt_' + i,
            type: 'multiple_choice',
            prompt: mcPrompt,
            options: shuffled.options,
            correctIndex: shuffled.correctIndex,
            hint: 'Recall which concept fits naturally in that part of the material.',
            explanation: 'The correct term is "' + keyTerm + '": ' + cleanSentence
          });
        }
      }
    }

    var previewTitle = terms.slice(0, 3).join(', ');
    var fileLabel = config.sourceType === 'file' && config.uploadedFile ? config.uploadedFile.fileName : '';
    return {
      title: fileLabel
        ? 'Quiz from ' + fileLabel
        : previewTitle
          ? 'Source Text Quiz (' + previewTitle + ')'
          : 'Source Text Comprehension Quiz',
      questions: questions
    };
  }

  function buildDynamicTopicQuestion(topic, qType, difficulty, index) {
    var mcTemplates = [
      {
        prompt: 'When studying ' + topic + ', which approach best demonstrates real understanding rather than rote memorization?',
        correct: 'Applying key principles of ' + topic + ' to explain cause and effect in a new situation',
        distractors: [
          'Repeating isolated definitions without checking how concepts connect',
          'Ignoring exceptions and boundary cases in ' + topic,
          'Relying on guesses unrelated to ' + topic
        ],
        hint: 'Look for active application and reasoning rather than passive repetition.',
        explanation: 'True mastery of ' + topic + ' comes from connecting core ideas to real-world or unfamiliar situations.'
      },
      {
        prompt: 'Which habit is most helpful when evaluating claims or explanations about ' + topic + '?',
        correct: 'Checking whether the claim aligns with evidence and established principles of ' + topic,
        distractors: [
          'Accepting the shortest summary without checking its assumptions',
          'Treating coincidence as guaranteed cause in every situation',
          'Ignoring observations that challenge the initial claim'
        ],
        hint: 'Strong reasoning pairs verifiable evidence with the context of ' + topic + '.',
        explanation: 'Evaluating ' + topic + ' accurately means testing claims against solid evidence and context.'
      },
      {
        prompt: 'Why is breaking ' + topic + ' into smaller core parts useful when solving complex problems?',
        correct: 'It clarifies how each part influences the overall behavior of ' + topic,
        distractors: [
          'It removes the need to understand how parts work together',
          'It guarantees only a single outcome is ever possible',
          'It replaces careful testing with guesswork'
        ],
        hint: 'Think about how understanding individual components helps explain the whole.',
        explanation: 'Breaking ' + topic + ' down reveals dependencies and makes complex ideas easier to reason through.'
      },
      {
        prompt: 'What most often leads to misunderstandings when someone is learning ' + topic + '?',
        correct: 'Overgeneralizing a simple rule beyond the situations where it actually applies',
        distractors: [
          'Testing ideas against multiple clear examples',
          'Asking questions about exceptions and edge cases',
          'Reviewing explanations after practicing questions'
        ],
        hint: 'Think about what happens when simplified rules meet nuanced real-world situations.',
        explanation: 'Introductory rules in ' + topic + ' often have boundaries; applying them outside those boundaries causes errors.'
      }
    ];

    var tfTemplates = [
      {
        prompt: 'Understanding the foundational concepts of ' + topic + ' makes it easier to evaluate advanced examples accurately.',
        correctIndex: 0,
        hint: 'Advanced concepts usually build on core principles.',
        explanation: 'True. Mastering fundamentals in ' + topic + ' provides the mental framework needed for complex problems.'
      },
      {
        prompt: 'In ' + topic + ', memorizing final outcomes without understanding the underlying reasoning is sufficient for hard edge cases.',
        correctIndex: 1,
        hint: 'Can memorized answers adapt when conditions change?',
        explanation: 'False. Edge cases and unfamiliar variations in ' + topic + ' require understanding the underlying reasoning.'
      }
    ];

    if (qType === 'true_false') {
      var tf = tfTemplates[index % tfTemplates.length];
      return {
        id: 'mock_dyn_' + index,
        type: 'true_false',
        prompt: tf.prompt,
        options: ['True', 'False'],
        correctIndex: tf.correctIndex,
        hint: tf.hint,
        explanation: tf.explanation
      };
    }

    var mc = mcTemplates[index % mcTemplates.length];
    var shuffled = shuffleWithCorrect(mc.correct, mc.distractors);
    return {
      id: 'mock_dyn_' + index,
      type: 'multiple_choice',
      prompt: mc.prompt,
      options: shuffled.options,
      correctIndex: shuffled.correctIndex,
      hint: mc.hint,
      explanation: mc.explanation
    };
  }

  function buildFromTopic(config) {
    var topic = config.topic.trim();
    var lowerTopic = topic.toLowerCase();
    var matchedBank = TOPIC_BANKS.find(function (bank) {
      return bank.keywords.some(function (kw) {
        return lowerTopic.indexOf(kw) !== -1;
      });
    });

    var types = pickTypes(config.questionType, config.questionCount);
    var questions = [];
    var usedIndices = {};

    for (var i = 0; i < types.length; i++) {
      var wantedType = types[i];
      var picked = null;

      if (matchedBank) {
        // Prefer exact difficulty + type match, then type match
        var candidates = matchedBank.questions
          .map(function (q, idx) { return { q: q, idx: idx }; })
          .filter(function (entry) {
            return !usedIndices[entry.idx] && entry.q.type === wantedType;
          });

        var exactDiff = candidates.find(function (entry) {
          return entry.q.difficulty === config.difficulty;
        });

        var chosen = exactDiff || candidates[0];
        if (chosen) {
          usedIndices[chosen.idx] = true;
          picked = Object.assign({ id: 'mock_bank_' + i }, chosen.q);
        }
      }

      if (!picked) {
        picked = buildDynamicTopicQuestion(topic, wantedType, config.difficulty, i);
      }

      questions.push(picked);
    }

    return {
      title: matchedBank ? matchedBank.title + ' Quiz' : topic + ' Quiz',
      questions: questions
    };
  }

  function generateWithMock(config) {
    var result = (config.sourceType === 'text' || config.sourceType === 'file')
      ? buildFromSourceText(config)
      : buildFromTopic(config);

    return {
      title: result.title,
      questions: result.questions.map(QuizApp.Validation.normalizeQuestion)
    };
  }

  QuizApp.MockGenerator = {
    generate: generateWithMock
  };
})(window);
