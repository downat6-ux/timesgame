(() => {
  'use strict';

  const DURATION_MS = 60_000;
  const STORAGE_KEY = 'multiplication_1min_best_scores_v1';

  const DIFFICULTIES = {
    easy: { label: '기초 (구구단)', aMin: 2, aMax: 9, bMin: 2, bMax: 9 },
    medium: { label: '보통', aMin: 11, aMax: 29, bMin: 2, bMax: 9 },
    hard: { label: '어려움', aMin: 11, aMax: 99, bMin: 2, bMax: 9 },
    expert: { label: '고수', aMin: 11, aMax: 99, bMin: 11, bMax: 99 },
  };

  const screens = {
    start: document.getElementById('start-screen'),
    play: document.getElementById('play-screen'),
    result: document.getElementById('result-screen'),
  };

  const elements = {
    startBestScore: document.getElementById('start-best-score'),
    diffButtons: document.querySelectorAll('.diff-btn'),
    autoSubmitToggle: document.getElementById('auto-submit-toggle'),
    startBtn: document.getElementById('start-btn'),

    timerDisplay: document.getElementById('timer-display'),
    scoreDisplay: document.getElementById('score-display'),
    streakDisplay: document.getElementById('streak-display'),
    timeProgressBar: document.getElementById('time-progress-bar'),

    feedbackBadge: document.getElementById('feedback-badge'),
    factorA: document.getElementById('factor-a'),
    factorB: document.getElementById('factor-b'),
    answerForm: document.getElementById('answer-form'),
    answerInput: document.getElementById('answer-input'),
    skipBtn: document.getElementById('skip-btn'),
    quitBtn: document.getElementById('quit-btn'),
    numpadButtons: document.querySelectorAll('.num-btn'),

    finalScore: document.getElementById('final-score'),
    newRecordBadge: document.getElementById('new-record-badge'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statWrong: document.getElementById('stat-wrong'),
    statMaxStreak: document.getElementById('stat-max-streak'),
    statAvgTime: document.getElementById('stat-avg-time'),
    historySummary: document.getElementById('history-summary'),
    historyList: document.getElementById('history-list'),
    retryBtn: document.getElementById('retry-btn'),
    homeBtn: document.getElementById('home-btn'),
  };

  const state = {
    difficulty: 'easy',
    autoSubmit: true,
    isPlaying: false,
    startTime: 0,
    timerId: null,
    feedbackTimeoutId: null,
    currentProblem: null,
    previousProblemKey: null,
    correctCount: 0,
    wrongCount: 0,
    skipCount: 0,
    streak: 0,
    maxStreak: 0,
    history: [],
  };

  /**
   * localStorage에서 난이도별 최고 기록을 불러옵니다.
   */
  function loadBestScores() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  /**
   * 난이도별 최고 기록을 localStorage에 저장합니다.
   */
  function saveBestScore(difficulty, score) {
    const scores = loadBestScores();
    const prev = scores[difficulty] || 0;
    if (score > prev) {
      scores[difficulty] = score;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
      } catch {
        // 저장소 접근 불가 환경에서는 무시합니다.
      }
      return true;
    }
    return false;
  }

  function updateStartBestScore() {
    const scores = loadBestScores();
    const best = scores[state.difficulty] || 0;
    elements.startBestScore.textContent = `${best}개`;
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * 현재 난이도에 맞는 새 곱셈 문제를 생성합니다. (직전과 동일한 문제 방지)
   */
  function generateProblem() {
    const cfg = DIFFICULTIES[state.difficulty];
    let a = 0;
    let b = 0;
    let key = '';

    for (let attempt = 0; attempt < 10; attempt += 1) {
      a = randomInt(cfg.aMin, cfg.aMax);
      b = randomInt(cfg.bMin, cfg.bMax);
      // 보통/어려움 난이도에서는 피연산자 순서를 무작위로 섞어 다양성을 높입니다.
      if (state.difficulty !== 'easy' && state.difficulty !== 'expert' && Math.random() < 0.5) {
        [a, b] = [b, a];
      }
      key = `${a}x${b}`;
      if (key !== state.previousProblemKey) break;
    }

    state.previousProblemKey = key;
    state.currentProblem = { a, b, answer: a * b };
    elements.factorA.textContent = String(a);
    elements.factorB.textContent = String(b);
  }

  function showFeedback(type, message) {
    clearTimeout(state.feedbackTimeoutId);
    elements.feedbackBadge.className = `feedback-badge ${type}`;
    elements.feedbackBadge.textContent = message;

    elements.answerInput.classList.remove('flash-correct', 'flash-wrong');
    // 같은 애니메이션을 연속 재생하기 위해 reflow를 강제합니다.
    void elements.answerInput.offsetWidth;
    elements.answerInput.classList.add(type === 'correct' ? 'flash-correct' : 'flash-wrong');

    state.feedbackTimeoutId = setTimeout(() => {
      elements.feedbackBadge.className = 'feedback-badge';
      elements.feedbackBadge.textContent = '';
      elements.answerInput.classList.remove('flash-correct', 'flash-wrong');
    }, 550);
  }

  function updateHud() {
    elements.scoreDisplay.textContent = `${state.correctCount}개`;
    elements.streakDisplay.textContent = String(state.streak);
  }

  function recordAttempt(status, userAnswer = null) {
    const { a, b, answer } = state.currentProblem;
    state.history.push({ a, b, answer, userAnswer, status });
  }

  function advanceNextProblem() {
    elements.answerInput.value = '';
    generateProblem();
  }

  function handleCorrect() {
    state.correctCount += 1;
    state.streak += 1;
    if (state.streak > state.maxStreak) {
      state.maxStreak = state.streak;
    }
    recordAttempt('correct', state.currentProblem.answer);
    updateHud();
    showFeedback('correct', '정답! +1');
    advanceNextProblem();
  }

  function handleWrong(userAnswer) {
    state.wrongCount += 1;
    state.streak = 0;
    recordAttempt('wrong', userAnswer);
    updateHud();
    showFeedback('wrong', `오답 (정답: ${state.currentProblem.answer})`);
    advanceNextProblem();
  }

  function handleSkip() {
    if (!state.isPlaying) return;
    state.skipCount += 1;
    state.streak = 0;
    recordAttempt('skip', null);
    updateHud();
    showFeedback('wrong', `패스 (정답: ${state.currentProblem.answer})`);
    advanceNextProblem();
    elements.answerInput.focus();
  }

  function submitCurrentInput() {
    if (!state.isPlaying) return;
    const raw = elements.answerInput.value.trim();
    if (raw === '') return;

    const numeric = Number(raw);
    if (numeric === state.currentProblem.answer) {
      handleCorrect();
    } else {
      handleWrong(numeric);
    }
  }

  function handleInputChange() {
    if (!state.isPlaying) return;
    // 숫자 외 입력 제거
    const sanitized = elements.answerInput.value.replace(/\D/g, '');
    if (elements.answerInput.value !== sanitized) {
      elements.answerInput.value = sanitized;
    }

    if (state.autoSubmit && sanitized !== '') {
      if (Number(sanitized) === state.currentProblem.answer) {
        handleCorrect();
      }
    }
  }

  function updateTimer() {
    const elapsed = performance.now() - state.startTime;
    const remainingMs = Math.max(0, DURATION_MS - elapsed);
    const remainingSec = remainingMs / 1000;
    const ratio = (remainingMs / DURATION_MS) * 100;

    elements.timerDisplay.textContent = `${remainingSec.toFixed(1)}초`;
    elements.timeProgressBar.style.width = `${ratio}%`;

    const isUrgent = remainingSec <= 10;
    elements.timerDisplay.classList.toggle('urgent', isUrgent);
    elements.timeProgressBar.classList.toggle('urgent', isUrgent);

    if (remainingMs <= 0) {
      finishGame();
    }
  }

  function startGame() {
    clearInterval(state.timerId);
    clearTimeout(state.feedbackTimeoutId);

    state.autoSubmit = elements.autoSubmitToggle.checked;
    state.isPlaying = true;
    state.startTime = performance.now();
    state.correctCount = 0;
    state.wrongCount = 0;
    state.skipCount = 0;
    state.streak = 0;
    state.maxStreak = 0;
    state.history = [];
    state.previousProblemKey = null;

    elements.feedbackBadge.className = 'feedback-badge';
    elements.feedbackBadge.textContent = '';
    elements.answerInput.classList.remove('flash-correct', 'flash-wrong');
    elements.answerInput.value = '';
    elements.timerDisplay.classList.remove('urgent');
    elements.timeProgressBar.classList.remove('urgent');
    elements.timeProgressBar.style.width = '100%';
    elements.timerDisplay.textContent = '60.0초';

    updateHud();
    generateProblem();
    showScreen('play');
    elements.answerInput.focus();

    state.timerId = setInterval(updateTimer, 50);
  }

  function stopTimer() {
    state.isPlaying = false;
    clearInterval(state.timerId);
    state.timerId = null;
  }

  function finishGame() {
    stopTimer();
    const isNewRecord = saveBestScore(state.difficulty, state.correctCount);
    renderResults(isNewRecord);
    showScreen('result');
  }

  function quitToHome() {
    stopTimer();
    updateStartBestScore();
    showScreen('start');
  }

  function renderResults(isNewRecord) {
    const totalAttempted = state.correctCount + state.wrongCount;
    const accuracy = totalAttempted > 0
      ? Math.round((state.correctCount / totalAttempted) * 100)
      : 0;
    const avgTime = state.correctCount > 0
      ? `${(60 / state.correctCount).toFixed(2)}초`
      : '-';

    elements.finalScore.textContent = String(state.correctCount);
    elements.newRecordBadge.classList.toggle('hidden', !isNewRecord || state.correctCount === 0);
    elements.statAccuracy.textContent = `${accuracy}%`;
    elements.statWrong.textContent = `${state.wrongCount} / ${state.skipCount}`;
    elements.statMaxStreak.textContent = String(state.maxStreak);
    elements.statAvgTime.textContent = avgTime;

    const totalShown = state.history.length;
    elements.historySummary.textContent = `총 ${totalShown}문제 (정답 ${state.correctCount})`;
    elements.historyList.innerHTML = '';

    if (totalShown === 0) {
      const emptyEl = document.createElement('li');
      emptyEl.className = 'history-empty';
      emptyEl.textContent = '푼 문제가 없습니다.';
      elements.historyList.appendChild(emptyEl);
      return;
    }

    const fragment = document.createDocumentFragment();
    state.history.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = `history-item ${item.status}`;

      const left = document.createElement('span');
      left.textContent = `${index + 1}. ${item.a} × ${item.b} = ${item.answer}`;

      const right = document.createElement('span');
      if (item.status === 'correct') {
        right.textContent = '정답';
      } else if (item.status === 'wrong') {
        right.textContent = `입력: ${item.userAnswer}`;
      } else {
        right.textContent = '건너뜀';
      }

      li.append(left, right);
      fragment.appendChild(li);
    });

    elements.historyList.appendChild(fragment);
  }

  function bindEvents() {
    elements.diffButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        elements.diffButtons.forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        state.difficulty = btn.dataset.difficulty;
        updateStartBestScore();
      });
    });

    elements.startBtn.addEventListener('click', startGame);
    elements.retryBtn.addEventListener('click', startGame);
    elements.homeBtn.addEventListener('click', quitToHome);
    elements.quitBtn.addEventListener('click', quitToHome);
    elements.skipBtn.addEventListener('click', handleSkip);

    elements.answerInput.addEventListener('input', handleInputChange);
    elements.answerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submitCurrentInput();
    });

    elements.numpadButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state.isPlaying) return;
        const { num, action } = btn.dataset;
        if (num !== undefined) {
          elements.answerInput.value += num;
          handleInputChange();
        } else if (action === 'clear') {
          elements.answerInput.value = '';
        } else if (action === 'backspace') {
          elements.answerInput.value = elements.answerInput.value.slice(0, -1);
          handleInputChange();
        }
      });
    });
  }

  bindEvents();
  updateStartBestScore();
})();
