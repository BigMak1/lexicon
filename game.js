/* ===========================================================
   Лексикон — логика v3 (оформление: анимации, звук, меню, иконка)
   Геймплей тот же, что в v2 (4 категории, неоднозначные слова,
   счётчик ходов). Добавлено:
   - стартовое меню (экран «Играть»);
   - звук (Web Audio) с кнопкой выключения;
   - анимация «полёта» карты в ящик и переворот при вскрытии.
   =========================================================== */

/* ---------- 1. Тексты интерфейса ---------- */
const STRINGS = {
  ru: {
    logo: "Лексикон",
    langBtn: "EN",
    play: "Играть",
    hint: "Открывай категории коронами и раскладывай слова. Некоторые слова подходят к нескольким категориям!",
    moves: "Ходы",
    progress: "Разложено",
    pickFirst: "Сначала выбери карту — в сбросе или переднюю в колонке.",
    needEmptySlot: "Корону клади на пустой фундамент.",
    onlyCrownUnlocks: "Категорию открывает карта-корона.",
    wrongCat: "Это слово не из этой категории.",
    unlocked: "Категория открыта!",
    filed: "Точно!",
    recycle: "Сброс вернулся в колоду.",
    empty: "Колода и сброс пусты.",
    winTitle: "Готово!",
    winText: (m) => `Все слова разложены за ${m} ходов.`,
    again: "Ещё раз",
  },
  en: {
    logo: "Lexicon",
    langBtn: "RU",
    play: "Play",
    hint: "Unlock categories with crowns and sort the words. Some words fit more than one category!",
    moves: "Moves",
    progress: "Sorted",
    pickFirst: "Pick a card first — the waste or a column's front card.",
    needEmptySlot: "Place a crown on an empty foundation.",
    onlyCrownUnlocks: "Only a crown card unlocks a category.",
    wrongCat: "That word isn't in this category.",
    unlocked: "Category unlocked!",
    filed: "Nice!",
    recycle: "The waste went back into the deck.",
    empty: "Deck and waste are empty.",
    winTitle: "Done!",
    winText: (m) => `All words sorted in ${m} moves.`,
    again: "Play again",
  },
};

/* ---------- 2. Содержимое уровня ---------- */
const LEVEL = {
  categories: [
    { id: "fruit", label: { ru: "Фрукты", en: "Fruits" } },
    { id: "animal", label: { ru: "Животные", en: "Animals" } },
    { id: "transport", label: { ru: "Транспорт", en: "Transport" } },
    { id: "yellow", label: { ru: "Жёлтое", en: "Yellow" } },
  ],
  words: [
    { w: { ru: "Яблоко", en: "Apple" }, cats: ["fruit"] },
    { w: { ru: "Груша", en: "Pear" }, cats: ["fruit"] },
    { w: { ru: "Банан", en: "Banana" }, cats: ["fruit", "yellow"] },
    { w: { ru: "Лимон", en: "Lemon" }, cats: ["fruit", "yellow"] },
    { w: { ru: "Кошка", en: "Cat" }, cats: ["animal"] },
    { w: { ru: "Собака", en: "Dog" }, cats: ["animal"] },
    { w: { ru: "Канарейка", en: "Canary" }, cats: ["animal", "yellow"] },
    { w: { ru: "Пчела", en: "Bee" }, cats: ["animal", "yellow"] },
    { w: { ru: "Поезд", en: "Train" }, cats: ["transport"] },
    { w: { ru: "Корабль", en: "Ship" }, cats: ["transport"] },
    { w: { ru: "Такси", en: "Taxi" }, cats: ["transport", "yellow"] },
    { w: { ru: "Солнце", en: "Sun" }, cats: ["yellow"] },
  ],
  columnSizes: [4, 4, 4],
};

/* ---------- 3. Состояние игры ---------- */
let lang = "ru";
let columns = [];
let stock = [];
let waste = [];
let foundations = [];
let selected = null;
let totalWords = 0, filedWords = 0;
let moves = 0;
let lastRevealedId = null;   // карта, которую только что вскрыли (для переворота)
let statusTimer = null;

/* ---------- 4. Звук (Web Audio) ---------- */
let audioCtx = null;
let muted = false;

function ensureAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function beep(freq, dur, type, vol) {
  if (muted || !audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type || "sine";
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(vol || 0.14, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.12));
  osc.connect(g); g.connect(audioCtx.destination);
  osc.start(now); osc.stop(now + (dur || 0.12) + 0.02);
}
const sndDraw = () => beep(330, 0.08, "triangle", 0.10);
const sndPlace = () => beep(660, 0.10, "sine", 0.15);
const sndWrong = () => beep(150, 0.18, "sawtooth", 0.10);
const sndWin = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, "sine", 0.16), i * 130));

/* ---------- 5. Помощники ---------- */
const $ = (id) => document.getElementById(id);
const t = () => STRINGS[lang];
const catLabel = (id) => {
  const c = LEVEL.categories.find((x) => x.id === id);
  return c ? c.label[lang] : id;
};
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- 6. Новая игра ---------- */
function newGame() {
  const words = LEVEL.words.map((x, i) => ({
    id: "w" + i, type: "word", cats: x.cats, word: x.w, faceUp: false,
  }));
  shuffle(words);

  columns = [];
  let k = 0;
  for (const size of LEVEL.columnSizes) {
    const col = [];
    for (let j = 0; j < size; j++) {
      const card = words[k++];
      card.faceUp = j === size - 1;
      col.push(card);
    }
    columns.push(col);
  }

  const crowns = LEVEL.categories.map((c, i) => ({
    id: "cr" + i, type: "crown", category: c.id, faceUp: true,
  }));
  shuffle(crowns);
  stock = crowns;
  waste = [];

  foundations = LEVEL.categories.map(() => ({ category: null, count: 0 }));
  selected = null;
  totalWords = words.length;
  filedWords = 0;
  moves = 0;
  lastRevealedId = null;

  $("win").classList.add("hidden");
  setStatus("");
  render();
}

/* ---------- 7. Доступ к выбранной карте ---------- */
function selectedCard() {
  if (!selected) return null;
  if (selected.src === "waste") return waste[waste.length - 1] || null;
  const col = columns[selected.col];
  return col[col.length - 1] || null;
}
function removeSelectedCard() {
  if (!selected) return;
  if (selected.src === "waste") {
    waste.pop();
  } else {
    const col = columns[selected.col];
    col.pop();
    if (col.length) {
      col[col.length - 1].faceUp = true;
      lastRevealedId = col[col.length - 1].id; // запомним для анимации переворота
    }
  }
}

/* ---------- 8. Отрисовка ---------- */
function render() {
  $("logo").textContent = t().logo;
  $("lang-toggle").textContent = t().langBtn;
  $("hint").textContent = t().hint;
  $("start-title").textContent = t().logo;
  $("start-text").textContent = t().hint;
  $("start-play").textContent = t().play;
  $("win-title").textContent = t().winTitle;
  $("win-restart").textContent = t().again;
  $("mute").textContent = muted ? "🔇" : "🔊";
  renderScorebar();
  renderStock();
  renderWaste();
  renderFoundations();
  renderColumns();
  lastRevealedId = null; // анимацию вскрытия показываем один раз
}

function renderScorebar() {
  $("scorebar").textContent =
    `${t().moves}: ${moves} · ${t().progress}: ${filedWords} / ${totalWords}`;
}

function renderStock() {
  const el = $("stock");
  el.innerHTML = "";
  if (stock.length) {
    el.className = "slot stock";
    const n = document.createElement("span");
    n.className = "stock-count";
    n.textContent = stock.length;
    el.appendChild(n);
  } else {
    el.className = "slot stock empty";
    const r = document.createElement("span");
    r.className = "recycle";
    r.textContent = "↻";
    el.appendChild(r);
  }
}

function renderWaste() {
  const el = $("waste");
  el.innerHTML = "";
  const top = waste[waste.length - 1];
  if (top) {
    el.appendChild(makeCardEl(top, selected && selected.src === "waste"));
    el.onclick = () => onCardClick({ src: "waste" });
    el.style.cursor = "pointer";
  } else {
    el.onclick = null;
    el.style.cursor = "default";
  }
}

function renderFoundations() {
  const box = $("foundations");
  box.innerHTML = "";
  foundations.forEach((f, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "foundation " + (f.category ? "unlocked" : "locked");
    if (f.category) {
      const lab = document.createElement("span");
      lab.className = "f-label";
      lab.textContent = catLabel(f.category);
      const cnt = document.createElement("span");
      cnt.className = "f-count";
      cnt.textContent = f.count;
      el.append(lab, cnt);
    } else {
      const lock = document.createElement("span");
      lock.className = "f-lock";
      lock.textContent = "👑";
      el.appendChild(lock);
    }
    el.addEventListener("click", () => onFoundationClick(i));
    box.appendChild(el);
  });
}

function renderColumns() {
  const box = $("columns");
  box.innerHTML = "";
  columns.forEach((col, ci) => {
    const colEl = document.createElement("div");
    colEl.className = "column" + (col.length === 0 ? " empty-col" : "");
    col.forEach((card, idx) => {
      const isFront = idx === col.length - 1;
      let cardEl;
      if (card.faceUp) {
        const sel =
          isFront && selected && selected.src === "col" && selected.col === ci;
        cardEl = makeCardEl(card, sel);
        if (card.id === lastRevealedId) cardEl.classList.add("flip-in");
        if (isFront) {
          cardEl.classList.add("playable");
          cardEl.addEventListener("click", () => onCardClick({ src: "col", col: ci }));
        }
      } else {
        cardEl = makeBackEl();
      }
      colEl.appendChild(cardEl);
    });
    box.appendChild(colEl);
  });
}

function makeCardEl(card, isSelected) {
  const el = document.createElement("div");
  if (card.type === "crown") {
    el.className = "card crown-card" + (isSelected ? " is-selected" : "");
    const cr = document.createElement("span");
    cr.className = "crown";
    cr.textContent = "👑";
    const lab = document.createElement("span");
    lab.className = "crown-label";
    lab.textContent = catLabel(card.category);
    el.append(cr, lab);
  } else {
    el.className = "card word-card" + (isSelected ? " is-selected" : "");
    el.textContent = card.word[lang];
  }
  return el;
}
function makeBackEl() {
  const el = document.createElement("div");
  el.className = "card back";
  return el;
}

/* ---------- 9. Анимация «полёта» карты в ящик ---------- */
function getSelectedDomEl() {
  if (!selected) return null;
  if (selected.src === "waste") return document.querySelector("#waste .card");
  const col = document.querySelectorAll(".column")[selected.col];
  if (!col) return null;
  const cards = col.querySelectorAll(".card");
  return cards[cards.length - 1] || null;
}
function captureFly() {
  const el = getSelectedDomEl();
  if (!el) return null;
  return { rect: el.getBoundingClientRect(), clone: el.cloneNode(true) };
}
function animateFly(fly, foundationIndex) {
  if (!fly || !fly.clone) return;
  const fEl = document.querySelectorAll(".foundation")[foundationIndex];
  if (!fEl) return;
  const f = fEl.getBoundingClientRect();
  const { rect, clone } = fly;
  clone.classList.add("fly-card");
  clone.style.left = rect.left + "px";
  clone.style.top = rect.top + "px";
  clone.style.width = rect.width + "px";
  clone.style.height = rect.height + "px";
  document.body.appendChild(clone);
  requestAnimationFrame(() => {
    const dx = (f.left + f.width / 2) - (rect.left + rect.width / 2);
    const dy = (f.top + f.height / 2) - (rect.top + rect.height / 2);
    clone.style.transform = `translate(${dx}px, ${dy}px) scale(0.45)`;
    clone.style.opacity = "0.1";
  });
  setTimeout(() => clone.remove(), 320);
}

/* ---------- 10. Обработчики ---------- */
function onStockClick() {
  if (stock.length) {
    const c = stock.pop();
    c.faceUp = true;
    waste.push(c);
    moves++;
    sndDraw();
    setStatus("");
  } else if (waste.length) {
    while (waste.length) {
      const c = waste.pop();
      c.faceUp = false;
      stock.push(c);
    }
    moves++;
    sndDraw();
    setStatus(t().recycle);
  } else {
    setStatus(t().empty);
  }
  selected = null;
  render();
}

function onCardClick(sel) {
  if (selected && selected.src === sel.src && selected.col === sel.col) {
    selected = null;
  } else {
    selected = sel;
  }
  setStatus("");
  render();
}

function onFoundationClick(i) {
  const card = selectedCard();
  if (!card) {
    setStatus(t().pickFirst);
    return;
  }
  const f = foundations[i];

  if (card.type === "crown") {
    if (f.category === null) {
      const fly = captureFly();
      f.category = card.category;
      removeSelectedCard();
      selected = null;
      moves++;
      setStatus(t().unlocked, "is-ok");
      render();
      animateFly(fly, i);
      flashFoundation(i, "is-correct");
      sndPlace();
    } else {
      setStatus(t().needEmptySlot, "is-wrong");
      flashFoundation(i, "is-wrong");
      sndWrong();
    }
    return;
  }

  // карта-слово: подходит, если категория фундамента есть в списке cats
  if (f.category === null) {
    setStatus(t().onlyCrownUnlocks, "is-wrong");
    flashFoundation(i, "is-wrong");
    sndWrong();
  } else if (card.cats.includes(f.category)) {
    const fly = captureFly();
    f.count++;
    filedWords++;
    moves++;
    removeSelectedCard();
    selected = null;
    setStatus(t().filed, "is-ok");
    render();
    animateFly(fly, i);
    flashFoundation(i, "is-correct");
    sndPlace();
    if (filedWords === totalWords) showWin();
  } else {
    setStatus(t().wrongCat, "is-wrong");
    flashFoundation(i, "is-wrong");
    sndWrong();
  }
}

/* ---------- 11. Утилиты ---------- */
function flashFoundation(i, cls) {
  const el = document.querySelectorAll(".foundation")[i];
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 400);
}

function setStatus(text, kind) {
  const s = $("status");
  s.textContent = text;
  s.className = "status" + (kind ? " " + kind : "");
  clearTimeout(statusTimer);
  if (text) {
    statusTimer = setTimeout(() => {
      s.textContent = "";
      s.className = "status";
    }, 1500);
  }
}

function showWin() {
  $("win-text").textContent = t().winText(moves);
  $("win").classList.remove("hidden");
  sndWin();
}

/* ---------- 12. Запуск ---------- */
$("stock").addEventListener("click", onStockClick);
$("lang-toggle").addEventListener("click", () => {
  lang = lang === "ru" ? "en" : "ru";
  render();
});
$("restart").addEventListener("click", newGame);
$("win-restart").addEventListener("click", newGame);
$("mute").addEventListener("click", () => {
  muted = !muted;
  ensureAudio();
  $("mute").textContent = muted ? "🔇" : "🔊";
});
$("start-play").addEventListener("click", () => {
  ensureAudio(); // первый жест пользователя разблокирует звук
  $("start").classList.add("hidden");
});

newGame();
