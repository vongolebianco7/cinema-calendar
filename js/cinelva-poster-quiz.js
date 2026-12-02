(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CinelvaPosterQuiz = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const POINTS_PER_POSTER = 10;
  const REVEAL_STEPS = 9;

  function pickQuestions(candidates, count, random) {
    const source = (Array.isArray(candidates) ? candidates : []).filter(movie =>
      movie && typeof movie.title === 'string' && movie.title.trim() &&
      typeof movie.poster === 'string' && /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//.test(movie.poster)
    );
    const size = Math.max(0, Math.min(source.length, Math.floor(Number(count) || 0)));
    const shuffled = source.slice();
    const rand = typeof random === 'function' ? random : Math.random;
    for (let i = shuffled.length - 1; i > 0; i--) {
      const value = Number(rand());
      const index = Math.min(i, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * (i + 1))));
      [shuffled[i], shuffled[index]] = [shuffled[index], shuffled[i]];
    }
    return shuffled.slice(0, size);
  }

  function normalizeTitle(value) {
    return String(value || '').normalize('NFKC').toLocaleLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, '');
  }

  const TITLE_ALIASES = new Map([
    [278, ['The Shawshank Redemption']],
    [129, ['Spirited Away']],
    [157336, ['Interstellar']],
    [361743, ['Top Gun: Maverick']],
    [238, ['The Godfather']],
    [496243, ['Parasite']],
    [771, ['Home Alone']],
    [597, ['Titanic']],
    [105, ['Back to the Future']],
    [601, ['E.T.', 'ET', 'イーティー', 'E.T. The Extra-Terrestrial']]
  ]);

  // Looser key used only for suggestions: katakana→hiragana, long-vowel mark dropped.
  function looseKey(value) {
    return normalizeTitle(value)
      .replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/ー/g, '');
  }

  function editDistance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let min = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev[j - 2] + 1);
        min = Math.min(min, row[j]);
      }
      if (min > limit) return limit + 1;
      prev = row;
    }
    return prev[b.length];
  }

  // 0 = no match; higher is better. Tolerates typos once the query is long enough.
  function matchRank(query, title) {
    const t = looseKey(title);
    if (!t || !query) return 0;
    if (t === query) return 100;
    if (t.startsWith(query)) return 80;
    if (t.includes(query)) return 60;
    if (query.length >= 3) {
      const limit = query.length >= 7 ? 2 : 1;
      for (let len = query.length - 1; len <= query.length + 1; len++) {
        for (let i = 0; i + len <= t.length; i++) {
          if (editDistance(query, t.slice(i, i + len), limit) <= limit) return 40;
        }
      }
    }
    return 0;
  }

  function matchesAnswer(answer, movie) {
    const normalized = normalizeTitle(answer);
    if (!movie || normalized === '') return false;
    const aliases = TITLE_ALIASES.get(Number(movie.tmdbId)) || [];
    return [movie.title, ...aliases].some(title => normalizeTitle(title) === normalized);
  }

  function movieSuggestions(payload, query) {
    const normalizedQuery = looseKey(query);
    if (!normalizedQuery) return [];
    const rows = [
      ...(Array.isArray(payload?.movies) ? payload.movies : []),
      ...(Array.isArray(payload?.external) ? payload.external : [])
    ];
    const matches = [];
    const seen = new Set();
    for (const movie of rows) {
      if (!movie || typeof movie.title !== 'string' || !movie.title.trim()) continue;
      const id = Number(movie.tmdbId || movie.id);
      const aliases = Number.isSafeInteger(id) ? TITLE_ALIASES.get(id) || [] : [];
      const originalTitle = String(movie.original_title || movie.originalTitle || '').trim();
      const rank = Math.max(...[movie.title, originalTitle, ...aliases].map(title => matchRank(normalizedQuery, title)));
      if (!rank) continue;
      const year = String(movie.year || movie.release_date || movie.date || '').slice(0, 4);
      const titleKey = normalizeTitle(movie.title.trim());
      const fallbackIdentity = Number.isSafeInteger(id) && id > 0 ? 'id:' + id : normalizeTitle(originalTitle);
      const key = titleKey + '|' + (year || fallbackIdentity);
      const originalKey = originalTitle ? normalizeTitle(originalTitle) + '|' + (year || fallbackIdentity) : '';
      if (seen.has(key) || (originalKey && seen.has(originalKey))) continue;
      seen.add(key);
      if (originalKey) seen.add(originalKey);
      matches.push({
        id: Number.isSafeInteger(id) && id > 0 ? id : null,
        title: movie.title.trim(),
        originalTitle,
        year,
        rank,
        votes: Number(movie.votes) || 0
      });
    }
    return matches.sort((a, b) => b.rank - a.rank || b.votes - a.votes || a.title.length - b.title.length);
  }

  function scoreForAnswer(revealCount, wrongCount) {
    const reveals = Math.max(0, Math.min(REVEAL_STEPS, Math.floor(Number(revealCount) || 0)));
    const wrong = Math.max(0, Math.floor(Number(wrongCount) || 0));
    return Math.max(0, POINTS_PER_POSTER - reveals - wrong);
  }

  function mount(container, candidates, options) {
    if (!container || !container.ownerDocument) return null;
    const opts = options || {};
    const count = Math.max(1, Math.floor(Number(opts.count) || 5));
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const questions = pickQuestions(candidates, count, random);
    const doc = container.ownerDocument;
    const el = (tag, className, label) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (label !== undefined) node.textContent = label;
      return node;
    };
    const button = (className, label) => {
      const node = el('button', className, label);
      node.type = 'button';
      return node;
    };

    if (!questions.length) {
      container.textContent = 'ポスターを読み込めませんでした。時間をおいて再度お試しください。';
      return null;
    }

    let questionIndex = 0;
    let totalScore = 0;
    let correctCount = 0;
    let revealCount = 0;
    let wrongCount = 0;
    let answered = false;
    let suggestionTimer = null;
    let suggestionController = null;
    let suggestionSequence = 0;
    let composing = false;
    let revealSpotOrder = [];
    let revealSpotIndex = 0;
    const suggestionCache = new Map();
    let movieSearchApiPromise = null;

    function getMovieSearchApi() {
      if (!movieSearchApiPromise) {
        movieSearchApiPromise = fetch('/data/backend.json', { cache: 'force-cache' })
          .then(response => {
            if (!response.ok) throw new Error('Movie API configuration unavailable');
            return response.json();
          })
          .then(config => {
            const baseUrl = String(config && config.base_url || '').replace(/\/+$/, '');
            if (!config || config.enabled !== true || !/^https?:\/\//i.test(baseUrl)) {
              throw new Error('Movie API is not configured');
            }
            return baseUrl + '/api/movies';
          });
      }
      return movieSearchApiPromise;
    }

    getMovieSearchApi().catch(() => {});
    const top = el('div', 'posterQuizTop');
    const counter = el('span', 'posterQuizCounter');
    const scoreLabel = el('span', 'posterQuizScore');
    const progress = el('div', 'posterQuizProgress');
    const progressBar = el('span');
    progress.append(progressBar);
    top.append(counter, scoreLabel, progress);

    const content = el('div', 'posterQuizContent');
    const figure = el('figure', 'posterFrame');
    figure.dataset.complete = 'false';
    figure.dataset.ready = 'false';
    const image = el('img', 'posterImage');
    image.alt = 'ぼかされた映画ポスター';
    const revealLayer = el('div', 'posterRevealLayer');
    revealLayer.setAttribute('aria-hidden', 'true');
    image.loading = 'eager';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.draggable = false;
    // Long-press / right-click on the blurred poster must not expose the original image before the answer.
    figure.addEventListener('contextmenu', event => { if (figure.dataset.complete !== 'true') event.preventDefault(); });
    figure.addEventListener('dragstart', event => { if (figure.dataset.complete !== 'true') event.preventDefault(); });
    const unavailable = el('span', 'posterUnavailable', 'ポスターを表示できません');
    unavailable.hidden = true;
    figure.append(image, revealLayer, unavailable);

    const controls = el('div', 'posterQuizControls');
    const eyebrow = el('span', 'posterQuizEyebrow', 'MOVIE POSTER QUIZ');
    const prompt = el('h2', 'posterQuizPrompt', 'この映画、わかる？');
    const scoreNote = el('p', 'posterQuizNote', '早く当てるほど高得点。');
    const potentialScore = el('p', 'posterPotentialScore');
    potentialScore.setAttribute('aria-live', 'polite');
    const feedback = el('p', 'posterFeedback', 'ポスターの一部から映画を当ててください。');
    feedback.setAttribute('aria-live', 'polite');
    const answerReveal = el('div', 'posterAnswerReveal');
    answerReveal.hidden = true;
    const answerRevealLabel = el('span', 'posterAnswerRevealLabel', '正解作品');
    const answerRevealTitle = el('strong', 'posterAnswerRevealTitle');
    const answerRevealYear = el('span', 'posterAnswerRevealYear');
    answerReveal.append(answerRevealLabel, answerRevealTitle, answerRevealYear);

    const reveal = button('posterQuizButton revealButton', 'もう少し見せる（-1点）');
    reveal.setAttribute('aria-label', 'もう少し見せる。正解時の得点が1点下がります');
    const form = el('form', 'posterAnswerForm');
    const input = el('input', 'answerInput');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = '映画タイトルを入力すると候補が出ます';
    input.setAttribute('aria-label', '映画タイトル');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'posterAnswerSuggestions');
    input.setAttribute('aria-expanded', 'false');
    const suggestions = el('div', 'posterAnswerSuggestions');
    suggestions.id = 'posterAnswerSuggestions';
    suggestions.setAttribute('role', 'listbox');
    suggestions.hidden = true;
    const submit = el('button', 'posterQuizButton answerButton', '答える');
    submit.type = 'submit';
    const hint = el('p', 'posterAnswerHint', '🔍 タイトルの一部を入力すると、下に候補が表示されます。');
    form.append(input, submit, suggestions, hint);

    const skip = button('posterQuizButton skipButton', 'わからない（0点）');
    skip.hidden = true;
    const next = button('posterQuizButton nextButton', '次の問題');
    next.hidden = true;
    const actions = el('div', 'posterQuizActions');
    actions.append(reveal, skip, next);
    controls.append(eyebrow, prompt, scoreNote, potentialScore, feedback, answerReveal, actions, form);
    content.append(figure, controls);

    const attribution = el('p', 'posterQuizAttribution');
    const attributionLink = el('a', '', 'ポスター画像：TMDB');
    attributionLink.href = 'https://www.themoviedb.org/';
    attributionLink.target = '_blank';
    attributionLink.rel = 'noopener noreferrer';
    attribution.append(attributionLink);
    container.replaceChildren(top, content, attribution);

    function updateTop() {
      counter.textContent = (questionIndex + 1) + ' / ' + questions.length + ' 問';
      scoreLabel.textContent = totalScore + ' / ' + (questions.length * POINTS_PER_POSTER) + ' 点';
      progressBar.style.width = (questionIndex / questions.length * 100) + '%';
    }

    function updatePotentialScore() {
      potentialScore.textContent = '今正解すると ' + scoreForAnswer(revealCount, wrongCount) + ' 点';
      reveal.textContent = revealCount >= REVEAL_STEPS
        ? 'これ以上見せられません'
        : 'もう少し見せる（-1点）';
      reveal.setAttribute('aria-label', revealCount >= REVEAL_STEPS
        ? 'これ以上ポスターを見せられません'
        : 'もう少し見せる。正解時の得点が1点下がります');
    }

    const revealSpots = [[18, 20], [50, 18], [82, 25], [27, 44], [69, 49], [17, 72], [48, 78], [84, 80], [50, 48], [78, 66]];
    function addRevealSpot(movie) {
      const [x, y] = revealSpotOrder[revealSpotIndex] || revealSpots[revealSpotIndex % revealSpots.length];
      revealSpotIndex++;
      const spot = el('span', 'posterRevealSpot');
      spot.setAttribute('aria-hidden', 'true');
      spot.style.setProperty('--poster-spot-x', x + '%');
      spot.style.setProperty('--poster-spot-y', y + '%');
      spot.style.backgroundImage = 'url("' + movie.poster.replace(/["\\]/g, '\\$&') + '")';
      spot.dataset.loaded = 'true';
      revealLayer.append(spot);
      figure.dataset.spots = String(revealLayer.childElementCount);
    }

    function shuffleRevealSpots() {
      revealSpotOrder = revealSpots.map(spot => spot.slice());
      for (let i = revealSpotOrder.length - 1; i > 0; i--) {
        const value = Number(random());
        const index = Math.min(i, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * (i + 1))));
        [revealSpotOrder[i], revealSpotOrder[index]] = [revealSpotOrder[index], revealSpotOrder[i]];
      }
    }

    function hideSuggestions() {
      suggestions.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function showSuggestions(payload, term, state) {
      if (answered || input.value.trim() !== term) return;
      suggestions.replaceChildren();
      const movies = movieSuggestions(payload, term).slice(0, 8);
      for (const movie of movies) {
        const option = button('posterAnswerSuggestion', '');
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const title = el('span', '', movie.title);
        option.append(title);
        if (movie.year || movie.originalTitle) {
          const detail = [movie.year, movie.originalTitle && movie.originalTitle !== movie.title ? movie.originalTitle : ''].filter(Boolean).join(' · ');
          option.append(el('small', '', detail));
        }
        option.addEventListener('mousedown', event => event.preventDefault());
        option.addEventListener('click', () => {
          input.value = movie.title;
          hideSuggestions();
          input.focus();
        });
        suggestions.append(option);
      }
      if (state === 'pending') {
        suggestions.append(el('p', 'posterAnswerSuggestionNote', movies.length ? 'ほかの候補を検索中…' : '候補を検索中…'));
      } else if (!movies.length) {
        suggestions.append(el('p', 'posterAnswerSuggestionNote', state === 'fallback'
          ? '候補が見つかりません。タイトルをそのまま入力できます。'
          : '候補がありません。タイトルをそのまま入力できます。'));
      }
      suggestions.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function searchVariants(term) {
      const variants = [term];
      const letters = term.normalize('NFKC').replace(/[\s.．・]/g, '');
      if (/^[a-z]{2,4}$/i.test(letters)) variants.push(letters.split('').join('.') + '.');
      return variants;
    }

    function updateSuggestions() {
      clearTimeout(suggestionTimer);
      suggestionController?.abort();
      const term = input.value.trim();
      const key = normalizeTitle(term);
      const sequence = ++suggestionSequence;
      suggestions.replaceChildren();
      hideSuggestions();
      if (answered || !key) return;
      const local = { movies: candidates };
      if (suggestionCache.has(key)) {
        showSuggestions({ movies: [...suggestionCache.get(key).movies, ...candidates] }, term, 'done');
        return;
      }
      const cachedPrefix = [...suggestionCache.entries()]
        .filter(([cachedKey]) => cachedKey.length < key.length && key.startsWith(cachedKey))
        .sort((a, b) => b[0].length - a[0].length)[0];
      // Show something immediately: quiz pool + any earlier server result, then merge the server answer.
      showSuggestions({ movies: [...(cachedPrefix ? cachedPrefix[1].movies : []), ...local.movies] }, term, 'pending');
      suggestionTimer = setTimeout(async () => {
        const controller = new AbortController();
        suggestionController = controller;
        try {
          const api = await getMovieSearchApi();
          const responses = await Promise.all(searchVariants(term).map(variant =>
            fetch(api + '?q=' + encodeURIComponent(variant) + '&limit=30', { signal: controller.signal })
              .then(response => { if (!response.ok) throw new Error('Movie search unavailable'); return response.json(); })));
          const payload = { movies: responses.flatMap(item => [...(item.movies || []), ...(item.external || [])]) };
          if (suggestionCache.size >= 30) suggestionCache.delete(suggestionCache.keys().next().value);
          suggestionCache.set(key, payload);
          if (sequence === suggestionSequence) showSuggestions({ movies: [...payload.movies, ...candidates] }, term, 'done');
        } catch (error) {
          if (!error || error.name !== 'AbortError') {
            if (sequence === suggestionSequence) showSuggestions(local, term, 'fallback');
          }
        }
      }, 60);
    }

    function renderQuestion() {
      const movie = questions[questionIndex];
      revealCount = 0;
      wrongCount = 0;
      answered = false;
      figure.dataset.complete = 'false';
      figure.dataset.ready = 'false';
      revealLayer.replaceChildren();
      revealLayer.hidden = false;
      figure.dataset.spots = '0';
      figure.classList.remove('posterLoadFailed');
      image.hidden = false;
      image.src = movie.poster;
      shuffleRevealSpots();
      revealSpotIndex = 0;
      addRevealSpot(movie);
      image.alt = 'ぼかされた映画ポスターの全体';
      feedback.textContent = 'ポスターの一部から映画を当ててください。';
      feedback.className = 'posterFeedback';
      input.value = '';
      answerReveal.hidden = true;
      answerRevealTitle.textContent = '';
      answerRevealYear.textContent = '';
      suggestions.replaceChildren();
      hideSuggestions();
      suggestionController?.abort();
      input.disabled = false;
      submit.disabled = false;
      form.hidden = false;
      reveal.hidden = false;
      reveal.disabled = false;
      potentialScore.hidden = false;
      skip.hidden = false;
      next.hidden = true;
      next.textContent = questionIndex === questions.length - 1 ? '結果を見る' : '次の問題';
      updatePotentialScore();
      updateTop();
    }

    function finishQuestion(correct) {
      if (answered) return;
      answered = true;
      const movie = questions[questionIndex];
      if (correct) {
        const earned = scoreForAnswer(revealCount, wrongCount);
        correctCount++;
        totalScore += earned;
        figure.dataset.complete = 'true';
        image.alt = '正解した映画のポスター';
        feedback.textContent = '正解！ +' + earned + '点';
        feedback.className = 'posterFeedback isCorrect';
      } else {
        figure.dataset.complete = 'true';
        image.alt = 'スキップした映画のポスター';
        feedback.textContent = 'スキップしました。『' + movie.title + '』です。0点';
        feedback.className = 'posterFeedback';
      }
      answerRevealTitle.textContent = movie.title;
      answerRevealYear.textContent = movie.year ? movie.year + '年公開' : '';
      answerReveal.hidden = false;
      form.hidden = true;
      potentialScore.hidden = true;
      hideSuggestions();
      suggestionController?.abort();
      reveal.hidden = true;
      skip.hidden = true;
      next.hidden = false;
      updateTop();
    }

    function showResults() {
      const maxScore = questions.length * POINTS_PER_POSTER;
      const rate = maxScore ? totalScore / maxScore : 0;
      const rank = rate >= 0.9
        ? { title: '映画博士', message: 'ポスターの細部から名作を見抜く、圧巻の映画知識です。' }
        : rate >= 0.7
          ? { title: '映画通', message: '名作の記憶とひらめきが光っています。' }
          : rate >= 0.4
            ? { title: '映画好き', message: '映画愛は十分。次はヒントを減らして上を目指しましょう。' }
            : { title: '名画開拓中', message: 'ここから名作を知っていく楽しみが待っています。' };
      const shareText = 'Cinelva ポスタークイズ：' + totalScore + ' / ' + maxScore + '点、' +
        correctCount + ' / ' + questions.length + '問正解。あなたは「' + rank.title + '」！';
      container.replaceChildren();
      const result = el('section', 'posterQuizResult');
      const label = el('span', 'posterQuizEyebrow', 'RESULT');
      const heading = el('h2', '', 'あなたは「' + rank.title + '」');
      const rankNote = el('p', 'posterQuizRankNote', rank.message);
      const correct = el('p', 'posterQuizCorrectCount', correctCount + ' / ' + questions.length + ' 問正解');
      const total = el('p', 'posterQuizResultScore', totalScore + ' / ' + maxScore + ' 点');
      const share = button('posterQuizButton shareButton', '結果をシェア');
      const restart = button('posterQuizTextButton restartButton', 'もう一度遊ぶ');
      const status = el('p', 'posterFeedback');
      status.setAttribute('aria-live', 'polite');
      share.addEventListener('click', async () => {
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            await navigator.share({ text: shareText });
          } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
            await navigator.clipboard.writeText(shareText);
            status.textContent = '結果をコピーしました。';
          } else {
            status.textContent = shareText;
          }
        } catch (error) {
          if (!error || error.name !== 'AbortError') status.textContent = '共有できませんでした。';
        }
      });
      restart.addEventListener('click', () => mount(container, candidates, opts));
      result.append(label, heading, rankNote, total, correct, share, restart, status);
      container.append(result);
    }

    input.addEventListener('compositionstart', () => {
      composing = true;
      clearTimeout(suggestionTimer);
      suggestionController?.abort();
    });
    input.addEventListener('compositionend', () => {
      composing = false;
      updateSuggestions();
    });
    input.addEventListener('input', () => {
      if (!composing) updateSuggestions();
    });

    reveal.addEventListener('click', () => {
      if (answered || revealCount >= REVEAL_STEPS) return;
      revealCount++;
      addRevealSpot(questions[questionIndex]);
      if (revealCount === REVEAL_STEPS) reveal.disabled = true;
      updatePotentialScore();
      feedback.textContent = 'タイトルを入力してください。';
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (answered) return;
      const movie = questions[questionIndex];
      if (matchesAnswer(input.value, movie)) {
        finishQuestion(true);
        return;
      }
      wrongCount++;
      updatePotentialScore();
      feedback.textContent = '不正解。入力を直して再回答できます。';
      feedback.className = 'posterFeedback isError';
    });

    next.addEventListener('click', () => {
      questionIndex++;
      if (questionIndex >= questions.length) {
        showResults();
        return;
      }
      renderQuestion();
    });

    skip.addEventListener('click', () => finishQuestion(false));
    image.addEventListener('error', () => {
      figure.classList.add('posterLoadFailed');
      unavailable.hidden = false;
      image.hidden = true;
      revealLayer.hidden = true;
      reveal.hidden = true;
      skip.hidden = false;
    });
    image.addEventListener('load', () => {
      image.hidden = false;
      unavailable.hidden = true;
      figure.classList.remove('posterLoadFailed');
      figure.dataset.ready = 'true';
    });
    getMovieSearchApi().catch(() => {});
    renderQuestion();
    return { questions, get score() { return totalScore; }, get correctCount() { return correctCount; } };
  }

  return { POINTS_PER_POSTER, pickQuestions, normalizeTitle, matchesAnswer, movieSuggestions, scoreForAnswer, mount };
});
