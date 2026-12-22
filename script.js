'use strict';

var THEMES = {
  khana: { label: 'Desi Khana', items: [
    ['🍛','Curry'],['🫓','Roti'],['🍚','Chawal'],['🥘','Biryani'],['🍵','Chai'],['🧆','Pakoda'],
    ['🥟','Momos'],['🍮','Kheer'],['🌶️','Mirchi'],['🧅','Pyaaz'],['🥭','Aam'],['🍋','Nimbu'] ] },
  janwar: { label: 'Janwar', items: [
    ['🦁','Sher'],['🐘','Haathi'],['🦚','Mor'],['🐯','Bagh'],['🦜','Tota'],['🐢','Kachhua'],
    ['🦋','Titli'],['🐬','Dolphin'],['🦉','Ullu'],['🐼','Panda'],['🦊','Lomdi'],['🐸','Mendhak'] ] },
  phal: { label: 'Phal-Sabzi', items: [
    ['🍎','Seb'],['🍌','Kela'],['🍇','Angoor'],['🍓','Strawberry'],['🍍','Ananas'],['🥕','Gaajar'],
    ['🍅','Tamatar'],['🥦','Broccoli'],['🍆','Baingan'],['🌽','Makka'],['🍉','Tarbooz'],['🥥','Nariyal'] ] },
  safar: { label: 'Safar', items: [
    ['✈️','Jahaz'],['🚂','Train'],['🛵','Scooty'],['🚲','Cycle'],['⛵','Naav'],['🏔️','Pahaad'],
    ['🏖️','Samundar'],['🗺️','Naksha'],['🧳','Bag'],['📸','Camera'],['🏕️','Tent'],['🌅','Sooraj'] ] }
};
var LEVELS = {
  easy:   { label: 'Aasan',   pairs: 6,  hints: 3 },
  medium: { label: 'Medium',  pairs: 8,  hints: 2 },
  hard:   { label: 'Mushkil', pairs: 12, hints: 2 }
};
var LS_KEY = 'jodidost-v1';

var state = {
  level: 'medium', theme: 'khana', daily: false,
  deck: [], first: null, lock: false, previewing: false,
  moves: 0, matches: 0, combo: 0, bestCombo: 0, score: 0,
  hintsLeft: 2, started: false, finished: false, elapsed: 0, timerId: null
};
var store = loadStore();

function loadStore() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) { var p = JSON.parse(raw); if (p && p.best && p.history) return p; }
  } catch (e) { /* ignore */ }
  return { best: {}, history: [], played: 0, won: 0, sound: true, peek: true, level: 'medium', theme: 'khana' };
}
function saveStore() { try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }
function $(id) { return document.getElementById(id); }
function fmtTime(sec) { var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

function seededRandom(seedText) {
  var h = 2166136261;
  for (var i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () {
    h += 0x6D2B79F5; var t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rand) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

/* ---------- sound ---------- */
var audioCtx = null;
function beep(freq, dur, delay) {
  if (!store.sound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    var o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.14, audioCtx.currentTime + (delay || 0));
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (delay || 0) + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(audioCtx.currentTime + (delay || 0)); o.stop(audioCtx.currentTime + (delay || 0) + dur + 0.02);
  } catch (e) { /* ignore */ }
}
function soundFlip() { beep(520, 0.09); }
function soundMatch(combo) { beep(660 + combo * 60, 0.14); beep(880 + combo * 60, 0.18, 0.09); }
function soundWrong() { beep(210, 0.16); }
function soundWin() { [523, 659, 784, 1047].forEach(function (f, i) { beep(f, 0.22, i * 0.13); }); }

/* ---------- toast ---------- */
var toastTimer = null;
function toast(msg) {
  var t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
}

/* ---------- game ---------- */
function newGame(opts) {
  opts = opts || {};
  state.daily = !!opts.daily;
  if (state.daily) {
    var keys = Object.keys(THEMES);
    var dayNum = Math.floor(Date.now() / 86400000);
    state.level = 'medium';
    state.theme = keys[dayNum % keys.length];
    syncControls();
  }
  clearInterval(state.timerId);
  var pairs = LEVELS[state.level].pairs;
  var rand = state.daily ? seededRandom('jodidost-' + todayKey()) : Math.random;
  var chosen = shuffle(THEMES[state.theme].items, rand).slice(0, pairs);
  var deck = [];
  chosen.forEach(function (item, idx) {
    deck.push({ pair: idx, emoji: item[0], name: item[1], matched: false });
    deck.push({ pair: idx, emoji: item[0], name: item[1], matched: false });
  });
  state.deck = shuffle(deck, rand);
  state.first = null; state.lock = false; state.previewing = false;
  state.moves = 0; state.matches = 0; state.combo = 0; state.bestCombo = 0; state.score = 0;
  state.hintsLeft = LEVELS[state.level].hints;
  state.started = false; state.finished = false; state.elapsed = 0;
  renderBoard();
  updateHud();
  setStatus(state.daily
    ? '📅 Aaj ka challenge — ' + THEMES[state.theme].label + ' theme. Sabke liye ek hi board hai!'
    : 'Pehla card palto — jhalak yaad hai na?');
  if (store.peek) preview(2000);
}

function renderBoard() {
  var board = $('board');
  board.className = 'board ' + state.level;
  board.innerHTML = '';
  state.deck.forEach(function (card, i) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-btn deal';
    btn.style.animationDelay = (i * 35) + 'ms';
    btn.dataset.index = i;
    btn.setAttribute('aria-label', 'Card ' + (i + 1) + ', band hai');
    btn.innerHTML =
      '<span class="card-inner">' +
        '<span class="card-face card-back" aria-hidden="true">✦</span>' +
        '<span class="card-face card-front"><span class="emoji">' + card.emoji + '</span>' +
        '<span class="name">' + card.name + '</span></span>' +
      '</span>';
    btn.addEventListener('click', function () { flipCard(i); });
    board.appendChild(btn);
  });
}
function cardEl(i) { return $('board').children[i]; }

function preview(ms) {
  if (state.finished) return;
  state.previewing = true; state.lock = true;
  state.deck.forEach(function (c, i) { if (!c.matched) cardEl(i).classList.add('flipped'); });
  setTimeout(function () {
    state.deck.forEach(function (c, i) {
      if (!c.matched && i !== state.first) cardEl(i).classList.remove('flipped');
    });
    state.previewing = false;
    if (!state.finished) state.lock = false;
  }, ms);
}

function startTimer() {
  if (state.started) return;
  state.started = true;
  store.played++; saveStore(); renderStats(false);
  state.timerId = setInterval(function () {
    state.elapsed++;
    $('hudTime').textContent = fmtTime(state.elapsed);
  }, 1000);
}

function flipCard(i) {
  if (state.lock || state.previewing || state.finished) return;
  var card = state.deck[i];
  if (card.matched || i === state.first) return;
  startTimer();
  soundFlip();
  cardEl(i).classList.add('flipped');
  cardEl(i).setAttribute('aria-label', 'Card ' + (i + 1) + ': ' + card.name);
  if (state.first === null) { state.first = i; return; }

  var a = state.first, b = i;
  state.first = null;
  state.moves++;
  if (state.deck[a].pair === state.deck[b].pair) {
    state.deck[a].matched = true; state.deck[b].matched = true;
    state.matches++; state.combo++;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    var gained = 100 + (state.combo - 1) * 25;
    state.score += gained;
    [a, b].forEach(function (idx) {
      cardEl(idx).classList.add('matched');
      cardEl(idx).setAttribute('aria-label', state.deck[idx].name + ' — jodi mil gayi');
    });
    soundMatch(state.combo);
    setStatus(state.combo > 1
      ? '🔥 Combo ×' + state.combo + '! ' + state.deck[b].name + ' ki jodi +' + gained + ' points'
      : '✅ ' + state.deck[b].name + ' ki jodi mil gayi! +' + gained + ' points');
    popHud('hudCombo'); popHud('hudScore');
    updateHud();
    if (state.matches === LEVELS[state.level].pairs) finishGame();
  } else {
    state.combo = 0;
    state.score = Math.max(0, state.score - 10);
    state.lock = true;
    soundWrong();
    setStatus('🙈 ' + state.deck[a].name + ' aur ' + state.deck[b].name + ' — jodi nahi bani. Jagah yaad rakho!');
    [a, b].forEach(function (idx) { cardEl(idx).classList.add('wrong'); });
    updateHud();
    setTimeout(function () {
      [a, b].forEach(function (idx) {
        cardEl(idx).classList.remove('flipped', 'wrong');
        cardEl(idx).setAttribute('aria-label', 'Card ' + (idx + 1) + ', band hai');
      });
      state.lock = false;
    }, 850);
  }
}

function finishGame() {
  state.finished = true;
  clearInterval(state.timerId);
  var pairs = LEVELS[state.level].pairs;
  var timeBonus = Math.max(0, pairs * 90 - state.elapsed * 2);
  state.score += timeBonus;
  var accuracy = state.moves ? Math.round((state.matches / state.moves) * 100) : 100;
  var ratio = state.moves / pairs;
  var stars = ratio <= 1.5 ? 3 : (ratio <= 2.2 ? 2 : 1);
  soundWin();
  updateHud();

  store.won++;
  var prevBest = store.best[state.level];
  var isRecord = !prevBest || state.score > prevBest.score;
  if (isRecord) store.best[state.level] = { score: state.score, time: state.elapsed, moves: state.moves, date: todayKey() };
  store.history.unshift({
    level: LEVELS[state.level].label, theme: THEMES[state.theme].label,
    score: state.score, time: state.elapsed, moves: state.moves,
    daily: state.daily, date: todayKey()
  });
  store.history = store.history.slice(0, 8);
  saveStore();
  renderStats(false); renderBest(); renderHistory();

  $('winScore').textContent = state.score;
  $('winTime').textContent = fmtTime(state.elapsed);
  $('winMoves').textContent = state.moves;
  $('winAccuracy').textContent = accuracy + '%';
  $('winStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('winTitle').textContent = state.daily ? 'Aaj ka challenge pura! 🏆' : 'Saari jodi mil gayi!';
  $('winNote').textContent =
    (isRecord ? '🏆 Naya best record! ' : '') +
    'Time bonus +' + timeBonus + ' · Sabse bada combo ×' + state.bestCombo +
    (stars === 3 ? ' · Yaadash toh kamaal ki hai!' : stars === 2 ? ' · Bahut badhiya khela!' : ' · Ho gaya! Agli baar kam moves mein try karo.');
  showConfetti();
  setTimeout(function () { $('winOverlay').hidden = false; $('againBtn').focus(); }, 650);
}

function showConfetti() {
  var box = $('confetti'); box.innerHTML = '';
  var colors = ['#7c2d3e', '#e9a426', '#177e70', '#c05621', '#f2c14e'];
  for (var i = 0; i < 42; i++) {
    var p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = (1.6 + Math.random() * 1.6) + 's';
    p.style.animationDelay = (Math.random() * 0.5) + 's';
    p.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
    box.appendChild(p);
  }
}

function useHint() {
  if (state.finished || state.lock || state.previewing) return;
  if (state.hintsLeft <= 0) { toast('Hints khatm ho gaye! Ab yaadash ka sahara lo 🧠'); return; }
  var seen = {};
  var pairIdx = null;
  for (var i = 0; i < state.deck.length; i++) {
    var c = state.deck[i];
    if (c.matched || i === state.first) continue;
    if (seen[c.pair] !== undefined) { pairIdx = [seen[c.pair], i]; break; }
    seen[c.pair] = i;
  }
  if (!pairIdx) { toast('Hint ki zaroorat nahi — bas aakhri jodi bachi hai!'); return; }
  state.hintsLeft--;
  state.score = Math.max(0, state.score - 30);
  pairIdx.forEach(function (idx) { cardEl(idx).classList.add('hint-glow'); });
  setStatus('💡 Chamakne wale do cards ek jodi hain — jagah yaad kar lo!');
  beep(980, 0.15);
  setTimeout(function () {
    pairIdx.forEach(function (idx) { cardEl(idx).classList.remove('hint-glow'); });
  }, 1400);
  updateHud();
}

function usePeek() {
  if (state.finished || state.previewing || state.lock) return;
  state.score = Math.max(0, state.score - 50);
  setStatus('👀 Ek jhalak — dhyaan se dekho! (−50 points)');
  preview(1500);
  updateHud();
}

/* ---------- HUD / panels ---------- */
function setStatus(msg) { $('statusText').textContent = msg; }
function popHud(id) {
  var el = $(id).parentElement;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function updateHud() {
  var pairs = LEVELS[state.level].pairs;
  $('hudTime').textContent = fmtTime(state.elapsed);
  $('hudMoves').textContent = state.moves;
  $('hudMatches').textContent = state.matches + '/' + pairs;
  $('hudCombo').textContent = '×' + state.combo;
  $('hudScore').textContent = state.score;
  $('hintCount').textContent = state.hintsLeft;
  $('hintBtn').disabled = state.hintsLeft <= 0;
  var pct = Math.round((state.matches / pairs) * 100);
  $('progressFill').style.width = pct + '%';
  $('progressBar').setAttribute('aria-valuenow', pct);
}
function countUp(el, target) {
  var start = null;
  function step(ts) {
    if (!start) start = ts;
    var p = Math.min(1, (ts - start) / 800);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function bestOverall() {
  var best = 0;
  Object.keys(store.best).forEach(function (k) { best = Math.max(best, store.best[k].score); });
  return best;
}
function renderStats(animate) {
  var vals = [[$('statPlayed'), store.played], [$('statWon'), store.won], [$('statBest'), bestOverall()]];
  vals.forEach(function (v) { if (animate) countUp(v[0], v[1]); else v[0].textContent = v[1]; });
}
function renderBest() {
  var html = '';
  Object.keys(LEVELS).forEach(function (key) {
    var b = store.best[key];
    html += '<div class="best-row"><span>' + LEVELS[key].label + '</span>' +
      (b ? '<span><b>' + b.score + ' pts</b> <span class="muted">· ' + fmtTime(b.time) + ' · ' + b.moves + ' moves</span></span>'
         : '<span class="muted">abhi koi record nahi</span>') + '</div>';
  });
  $('bestList').innerHTML = html;
}
function renderHistory() {
  if (!store.history.length) {
    $('historyList').innerHTML = '<div class="empty"><span class="big">🃏</span>Abhi tak koi game pura nahi hua.<br>Pehli jodi milao, history yahin dikhegi!</div>';
    return;
  }
  $('historyList').innerHTML = store.history.map(function (h) {
    return '<div class="history-row"><span>' + (h.daily ? '📅 ' : '') + h.level + ' · ' + h.theme +
      '</span><span><b>' + h.score + ' pts</b> <span class="muted">· ' + fmtTime(h.time) + ' · ' + h.moves + ' moves</span></span></div>';
  }).join('');
}

/* ---------- controls ---------- */
function syncControls() {
  document.querySelectorAll('#levelGroup button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.level === state.level);
    b.setAttribute('aria-pressed', b.dataset.level === state.level);
  });
  document.querySelectorAll('#themeGroup button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.theme === state.theme);
    b.setAttribute('aria-pressed', b.dataset.theme === state.theme);
  });
}
function syncSoundBtn() {
  $('soundBtn').textContent = store.sound ? '🔊 Sound on' : '🔇 Sound off';
  $('soundBtn').setAttribute('aria-pressed', store.sound);
}

document.querySelectorAll('#levelGroup button').forEach(function (b) {
  b.addEventListener('click', function () {
    state.level = b.dataset.level; store.level = state.level; saveStore();
    syncControls(); newGame();
    toast(LEVELS[state.level].label + ' level — ' + LEVELS[state.level].pairs + ' jodi dhundni hain!');
  });
});
document.querySelectorAll('#themeGroup button').forEach(function (b) {
  b.addEventListener('click', function () {
    state.theme = b.dataset.theme; store.theme = state.theme; saveStore();
    syncControls(); newGame();
  });
});
$('peekToggle').addEventListener('change', function (e) {
  store.peek = e.target.checked; saveStore();
});
$('newGameBtn').addEventListener('click', function () { newGame(); toast('Naya game — cards phir se bant gaye 🔀'); });
$('hintBtn').addEventListener('click', useHint);
$('peekBtn').addEventListener('click', usePeek);
$('dailyBtn').addEventListener('click', function () {
  newGame({ daily: true });
  document.querySelector('.game').scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast('📅 Aaj ka challenge shuru!');
});
$('soundBtn').addEventListener('click', function () {
  store.sound = !store.sound; saveStore(); syncSoundBtn();
  if (store.sound) beep(700, 0.1);
});
$('againBtn').addEventListener('click', function () {
  $('winOverlay').hidden = true;
  newGame({ daily: state.daily });
});
$('closeWinBtn').addEventListener('click', function () { $('winOverlay').hidden = true; });
$('winOverlay').addEventListener('click', function (e) {
  if (e.target === $('winOverlay')) $('winOverlay').hidden = true;
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') $('winOverlay').hidden = true;
});
$('shareBtn').addEventListener('click', function () {
  var text = '🃏 MemoryMatch Memory Match' + (state.daily ? ' — Aaj ka challenge' : '') +
    '\n⭐ Score: ' + state.score + ' · ⏱️ ' + fmtTime(state.elapsed) +
    ' · 👆 ' + state.moves + ' moves · 🔥 Best combo ×' + state.bestCombo +
    '\nMera score tod ke dikhao: https://siddhesh3586.github.io/memory-game/';
  if (navigator.share) {
    navigator.share({ title: 'MemoryMatch — Memory Match', text: text }).catch(function () { /* user cancelled */ });
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(function () { toast('Score copy ho gaya — dost ko bhejo! 📤'); });
  } else {
    toast('Share nahi ho paya — score upar dikh raha hai!');
  }
});

/* ---------- init ---------- */
state.level = LEVELS[store.level] ? store.level : 'medium';
state.theme = THEMES[store.theme] ? store.theme : 'khana';
$('peekToggle').checked = store.peek !== false;
syncControls(); syncSoundBtn();
renderStats(true); renderBest(); renderHistory();
newGame();
