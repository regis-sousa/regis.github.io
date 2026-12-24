/* ==========================================================================
   Cinco — Motor Matemático do Solver PT-BR (15.125+ palavras)
   - Suporte exato a letras repetidas (padrão Wordle/Termo/Vogal)
   - Pesos de frequência real na língua portuguesa (ICF) para priorizar palavras comuns
   - Entropia de Shannon exata quando <= 140 candidatas
   ========================================================================== */

(function () {
  function normalizeWord(str) {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z]/g, '');
  }

  const RAW_WORDS = Array.isArray(window.CINCO_WORDS) ? window.CINCO_WORDS : [];
  const RAW_FREQ = typeof window.CINCO_FREQ === 'string' ? window.CINCO_FREQ : '';

  const DICTIONARY = RAW_WORDS.map((display, idx) => {
    const norm = normalizeWord(display);
    const freqTier = idx < RAW_FREQ.length ? (RAW_FREQ.charCodeAt(idx) - 48) : 0;
    return { display, norm, freqTier };
  }).filter((item) => item.norm.length === 5);

  function evaluatePattern(secret, guess) {
    const result = ['wrong', 'wrong', 'wrong', 'wrong', 'wrong'];
    const remaining = {};

    for (let i = 0; i < 5; i++) {
      if (guess[i] === secret[i]) {
        result[i] = 'correct';
      } else {
        remaining[secret[i]] = (remaining[secret[i]] || 0) + 1;
      }
    }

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

  function scoreByFrequency(candidates) {
    const posFreq = Array.from({ length: 5 }, () => ({}));
    const globalFreq = {};

    for (let i = 0; i < candidates.length; i++) {
      const w = candidates[i].norm;
      // Palavras mais comuns contribuem com peso maior na estatística posicional
      const weight = 1 + candidates[i].freqTier * 0.25;
      const seen = new Set();
      for (let p = 0; p < 5; p++) {
        const ch = w[p];
        posFreq[p][ch] = (posFreq[p][ch] || 0) + weight;
        if (!seen.has(ch)) {
          globalFreq[ch] = (globalFreq[ch] || 0) + weight;
          seen.add(ch);
        }
      }
    }

    let totalWeight = 0;
    for (let i = 0; i < candidates.length; i++) {
      totalWeight += 1 + candidates[i].freqTier * 0.25;
    }
    const denom = Math.max(1, totalWeight);

    return candidates.map((item) => {
      const w = item.norm;
      const seen = new Set();
      let score = 0;
      for (let p = 0; p < 5; p++) {
        const ch = w[p];
        score += ((posFreq[p][ch] || 0) / denom) * 1.45;
        if (!seen.has(ch)) {
          score += ((globalFreq[ch] || 0) / denom) * 2.1;
          seen.add(ch);
        }
      }
      // Bônus por diversidade de letras + familiaridade real na língua portuguesa
      score += seen.size * 0.42 + item.freqTier * 0.16;
      return { ...item, rawScore: score, isEntropy: false };
    });
  }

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
      // Leve bônus de familiaridade para desempatar a favor de palavras reais do cotidiano
      const combined = entropy + cand.freqTier * 0.045;
      return { ...cand, rawScore: combined, entropy, isEntropy: true };
    });
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleSlice(arr, count, seed) {
    const limit = Math.min(arr.length, count);
    if (limit <= 1) return;
    const rng = mulberry32(seed);
    for (let i = limit - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  }

  function solve(guesses, seed = 1) {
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
      scored = filtered.map((item) => ({ ...item, rawScore: 1 + item.freqTier * 0.1, isEntropy: false }));
    } else if (filtered.length <= 140) {
      scored = scoreByEntropy(filtered);
    } else {
      scored = scoreByFrequency(filtered);
    }

    scored.sort((a, b) => b.rawScore - a.rawScore);

    const maxScore = scored[0].rawScore || 1;

    // Randomiza a ordem dentro do grupo de palavras fortes para não repetir sempre a mesma sugestão
    if (validGuesses.length === 0) {
      // Na primeira jogada, embaralha o top 250 de ótimas palavras iniciais
      shuffleSlice(scored, 250, seed);
    } else if (scored.length > 4) {
      // Em jogadas seguintes, embaralha suavemente as palavras próximas ao topo (mesmo nível estratégico)
      const threshold = maxScore * 0.92;
      let topTierCount = 0;
      while (topTierCount < scored.length && topTierCount < 24 && scored[topTierCount].rawScore >= threshold) {
        topTierCount++;
      }
      if (topTierCount > 1) {
        shuffleSlice(scored, topTierCount, seed + validGuesses.length * 7919);
      }
    }

    const suggestions = scored.map((item) => {
      const confidence = Math.max(12, Math.min(99, Math.round((item.rawScore / maxScore) * 99)));
      return {
        display: item.display,
        norm: item.norm,
        freqTier: item.freqTier,
        score: item.rawScore,
        confidence,
        metricLabel: item.isEntropy
          ? `${item.entropy.toFixed(2)} bits`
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

  const DICTIONARY_SET = new Set(DICTIONARY.map((item) => item.norm));

  function hasWord(word) {
    return DICTIONARY_SET.has(normalizeWord(word));
  }

  function addWord(word, freqTier = 6) {
    const norm = normalizeWord(word);
    if (norm.length !== 5 || DICTIONARY_SET.has(norm)) return false;
    DICTIONARY_SET.add(norm);
    DICTIONARY.push({ display: norm, norm, freqTier });
    return true;
  }

  window.CincoSolver = {
    normalizeWord,
    evaluatePattern,
    solve,
    hasWord,
    addWord,
    getTotalWords: () => DICTIONARY.length
  };
})();
