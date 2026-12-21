/* ==========================================================================
   Motor Matemático do Solver PT-BR
   - Suporte exato a letras repetidas (padrão Wordle/Termo)
   - Normalização de acentos com preservação da grafia original
   - Ranqueamento por Entropia de Shannon (<= 140 candidatas) + Frequência Posicional
   ========================================================================== */

(function () {
  function normalizeWord(str) {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z]/g, '');
  }

  // Corrigir eventuais grafias antigas na exibição (ex: fôrça -> força)
  const DISPLAY_FIXES = {
    'fôrça': 'força',
    'pêlo': 'pelo',
    'pêra': 'pera',
    'pólo': 'polo',
    'vôo': 'voo'
  };

  const RAW_WORDS = Array.isArray(window.TERMO_WORDS) ? window.TERMO_WORDS : [];

  const DICTIONARY = RAW_WORDS.map((raw) => {
    const display = DISPLAY_FIXES[raw] || raw;
    const norm = normalizeWord(display);
    // Verbos incomuns terminados em á/ê/ô (ex: "azulá", "avivá") recebem leve penalização
    const isRareVerbEnd = /[áêô]$/.test(display) && !['será', 'está', 'você', 'avô', 'robô', 'cipó', 'sofá', 'café'].includes(display);
    return { display, norm, isRareVerbEnd };
  }).filter((item) => item.norm.length === 5);

  /**
   * Calcula o padrão exato de feedback Wordle/Termo para (secret, guess).
   * Retorna array de 5 valores: 'correct' | 'present' | 'wrong'
   */
  function evaluatePattern(secret, guess) {
    const result = ['wrong', 'wrong', 'wrong', 'wrong', 'wrong'];
    const remaining = {};

    // Passo 1: letras na posição exata (verde)
    for (let i = 0; i < 5; i++) {
      if (guess[i] === secret[i]) {
        result[i] = 'correct';
      } else {
        remaining[secret[i]] = (remaining[secret[i]] || 0) + 1;
      }
    }

    // Passo 2: letras presentes em outra posição (amarelo)
    for (let i = 0; i < 5; i++) {
      if (result[i] === 'correct') continue;
      const ch = guess[i];
      if (remaining[ch] > 0) {
        result[i] = 'present';
        remaining[ch]--;
      }
    }

    return result;
  }

  function patternCode(secret, guess) {
    // Codifica o padrão em inteiro 0..242 (base 3) para cálculo rápido de entropia
    let c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0;
    const rem = new Int8Array(26);

    if (guess[0] === secret[0]) c0 = 2; else rem[secret.charCodeAt(0) - 97]++;
    if (guess[1] === secret[1]) c1 = 2; else rem[secret.charCodeAt(1) - 97]++;
    if (guess[2] === secret[2]) c2 = 2; else rem[secret.charCodeAt(2) - 97]++;
    if (guess[3] === secret[3]) c3 = 2; else rem[secret.charCodeAt(3) - 97]++;
    if (guess[4] === secret[4]) c4 = 2; else rem[secret.charCodeAt(4) - 97]++;

    if (c0 === 0) { const idx = guess.charCodeAt(0) - 97; if (rem[idx] > 0) { c0 = 1; rem[idx]--; } }
    if (c1 === 0) { const idx = guess.charCodeAt(1) - 97; if (rem[idx] > 0) { c1 = 1; rem[idx]--; } }
    if (c2 === 0) { const idx = guess.charCodeAt(2) - 97; if (rem[idx] > 0) { c2 = 1; rem[idx]--; } }
    if (c3 === 0) { const idx = guess.charCodeAt(3) - 97; if (rem[idx] > 0) { c3 = 1; rem[idx]--; } }
    if (c4 === 0) { const idx = guess.charCodeAt(4) - 97; if (rem[idx] > 0) { c4 = 1; rem[idx]--; } }

    return c0 * 81 + c1 * 27 + c2 * 9 + c3 * 3 + c4;
  }

  function matchesConstraints(wordNorm, guesses) {
    for (let g = 0; g < guesses.length; g++) {
      const { word, states } = guesses[g];
      const expected = evaluatePattern(wordNorm, word);
      for (let i = 0; i < 5; i++) {
        if (expected[i] !== states[i]) return false;
      }
    }
    return true;
  }

  /**
   * Calcula score posicional + diversidade de letras para o conjunto atual de candidatas
   */
  function scoreByFrequency(candidates) {
    const posFreq = Array.from({ length: 5 }, () => ({}));
    const globalFreq = {};

    for (let i = 0; i < candidates.length; i++) {
      const w = candidates[i].norm;
      const seen = new Set();
      for (let p = 0; p < 5; p++) {
        const ch = w[p];
        posFreq[p][ch] = (posFreq[p][ch] || 0) + 1;
        if (!seen.has(ch)) {
          globalFreq[ch] = (globalFreq[ch] || 0) + 1;
          seen.add(ch);
        }
      }
    }

    const total = Math.max(1, candidates.length);
    return candidates.map((item) => {
      const w = item.norm;
      const seen = new Set();
      let score = 0;
      for (let p = 0; p < 5; p++) {
        const ch = w[p];
        score += (posFreq[p][ch] || 0) / total * 1.4;
        if (!seen.has(ch)) {
          score += (globalFreq[ch] || 0) / total * 2.1;
          seen.add(ch);
        }
      }
      // Bônus para palavras com 5 letras distintas na fase inicial
      score += seen.size * 0.45;
      if (item.isRareVerbEnd) score -= 0.85;

      // Normaliza para exibição amigável (0..99)
      return { ...item, rawScore: score };
    });
  }

  /**
   * Entropia de Shannon exata quando há até 140 candidatas
   */
  function scoreByEntropy(candidates) {
    const n = candidates.length;
    const buckets = new Int16Array(243);
    const invN = 1 / n;

    return candidates.map((cand) => {
      buckets.fill(0);
      const guess = cand.norm;
      for (let j = 0; j < n; j++) {
        buckets[patternCode(candidates[j].norm, guess)]++;
      }
      let entropy = 0;
      for (let b = 0; b < 243; b++) {
        const count = buckets[b];
        if (count > 0) {
          const p = count * invN;
          entropy -= p * Math.log2(p);
        }
      }
      if (cand.isRareVerbEnd) entropy -= 0.15;
      return { ...cand, rawScore: entropy, isEntropy: true };
    });
  }

  function solve(guesses) {
    const validGuesses = guesses
      .map((g) => ({
        word: normalizeWord(g.word),
        states: g.states
      }))
      .filter((g) => g.word.length === 5 && g.states.every((s) => s === 'wrong' || s === 'present' || s === 'correct'));

    const filtered = validGuesses.length === 0
      ? DICTIONARY
      : DICTIONARY.filter((item) => matchesConstraints(item.norm, validGuesses));

    if (filtered.length === 0) {
      return {
        totalDictionary: DICTIONARY.length,
        remainingCount: 0,
        eliminatedPct: 100,
        best: null,
        suggestions: []
      };
    }

    let scored;
    if (filtered.length <= 2) {
      scored = filtered.map((item) => ({ ...item, rawScore: item.isRareVerbEnd ? 0.8 : 1.0, isEntropy: false }));
    } else if (filtered.length <= 140) {
      scored = scoreByEntropy(filtered);
    } else {
      scored = scoreByFrequency(filtered);
    }

    scored.sort((a, b) => b.rawScore - a.rawScore);

    // Se nenhuma tentativa foi feita ainda, garantir ótimas palavras iniciais PT-BR no topo
    const maxScore = scored[0].rawScore || 1;
    const suggestions = scored.map((item) => {
      const confidence = Math.max(12, Math.min(99, Math.round((item.rawScore / maxScore) * 99)));
      return {
        display: item.display,
        norm: item.norm,
        score: item.rawScore,
        confidence,
        metricLabel: item.isEntropy
          ? `${item.rawScore.toFixed(2)} bits`
          : `${confidence}% efic.`
      };
    });

    const eliminatedPct = validGuesses.length === 0
      ? 0
      : Math.min(99.9, ((DICTIONARY.length - filtered.length) / DICTIONARY.length) * 100);

    return {
      totalDictionary: DICTIONARY.length,
      remainingCount: filtered.length,
      eliminatedPct,
      best: suggestions[0] || null,
      suggestions
    };
  }

  window.TermoSolver = {
    normalizeWord,
    evaluatePattern,
    solve,
    getTotalWords: () => DICTIONARY.length
  };
})();
