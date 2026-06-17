/* ===========================================================
   Лексикон — логика v2 (контент + неоднозначные слова)
   Что нового по сравнению с v1:
   - 4 категории (добавили «Жёлтое») и 12 слов;
   - НЕОДНОЗНАЧНЫЕ слова: у карты-слова может быть несколько
     подходящих категорий (напр. Банан — это и «Фрукты», и
     «Жёлтое»); раскладывать можно в любую из них;
   - счётчик ходов и прогресс «разложено X из N».
   =========================================================== */

/* ---------- 1. Тексты интерфейса (два языка) ---------- */
const STRINGS = {
  ru: {
    logo: "Лексикон",
    langBtn: "EN",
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

/* ---------- 2. Содержимое уровня ----------
   У слова поле cats — список подходящих категорий.
   Если категорий несколько — слово неоднозначное. */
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
  columnSizes: [4, 4, 4], // 3 колонки по 4 = 12 слов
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
let statusTimer = null;

/* ---------- 4. Помощники ---------- */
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

/* ---------- 5. Новая игра ---------- */
function newGame() {
  const words = LEVEL.words.map((x, i) => ({
    id: "w" + i, type: "word", cats: x.cats, word: x.w, faceUp: false,
  }));
  shuffle(words);

  // раздаём по колонкам; открыта только передняя (последняя) карта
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

  // короны (по одной на категорию) — в колоду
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

  $("win").classList.add("hidden");
  setStatus("");
  render();
}

/* ---------- 6. Доступ к выбранной карте ---------- */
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
    if (col.length) col[col.length - 1].faceUp = true;
  }
}

/* ---------- 7. Отрисовка ---------- */
function render() {
  $("logo").textContent = t().logo;
  $("lang-toggle").textContent = t().langBtn;
  $("hint").textContent = t().hint;
  $("win-title").textContent = t().winTitle;
  $("win-restart").textContent = t().again;
  renderScorebar();
  renderStock();
  renderWaste();
  renderFoundations();
  renderColumns();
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

/* ---------- 8. Обработчики ---------- */
function onStockClick() {
  if (stock.length) {
    const c = stock.pop();
    c.faceUp = true;
    waste.push(c);
    moves++;
    setStatus("");
  } else if (waste.length) {
    while (waste.length) {
      const c = waste.pop();
      c.faceUp = false;
      stock.push(c);
    }
    moves++;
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
      f.category = card.category;
      removeSelectedCard();
      selected = null;
      moves++;
      setStatus(t().unlocked, "is-ok");
      render();
      flashFoundation(i, "is-correct");
    } else {
      setStatus(t().needEmptySlot, "is-wrong");
      flashFoundation(i, "is-wrong");
    }
    return;
  }

  // карта-слово: подходит, если категория фундамента есть в списке cats
  if (f.category === null) {
    setStatus(t().onlyCrownUnlocks, "is-wrong");
    flashFoundation(i, "is-wrong");
  } else if (card.cats.includes(f.category)) {
    f.count++;
    filedWords++;
    moves++;
    removeSelectedCard();
    selected = null;
    setStatus(t().filed, "is-ok");
    render();
    flashFoundation(i, "is-correct");
    if (filedWords === totalWords) showWin();
  } else {
    setStatus(t().wrongCat, "is-wrong");
    flashFoundation(i, "is-wrong");
  }
}

/* ---------- 9. Мелкие утилиты ---------- */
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
}

/* ---------- 10. Запуск ---------- */
$("stock").addEventListener("click", onStockClick);
$("lang-toggle").addEventListener("click", () => {
  lang = lang === "ru" ? "en" : "ru";
  render();
});
$("restart").addEventListener("click", newGame);
$("win-restart").addEventListener("click", newGame);

newGame();
