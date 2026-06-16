/* ===========================================================
   Лексикон — логика игры (v0)
   Цель прототипа: выбрать карточку-слово и положить её
   в правильный ящик-категорию. Когда все карточки разложены —
   победа. Колоды и закрытых карт здесь пока нет (добавим позже).
   =========================================================== */

/* ---------- 1. Тексты интерфейса (два языка) ---------- */
const STRINGS = {
  ru: {
    logo: "Лексикон",
    langBtn: "EN",
    hint: "Выбери карточку, затем — ящик с нужной категорией.",
    statusIdle: "",
    pickFirst: "Сначала выбери карточку.",
    wrong: "Это слово из другой категории.",
    ok: "Точно!",
    winTitle: "Готово!",
    winText: "Все карточки разложены по ящикам.",
    again: "Ещё раз",
  },
  en: {
    logo: "Lexicon",
    langBtn: "RU",
    hint: "Pick a card, then the drawer with the right category.",
    statusIdle: "",
    pickFirst: "Pick a card first.",
    wrong: "That word belongs to another category.",
    ok: "Nice!",
    winTitle: "Done!",
    winText: "Every card is filed away.",
    again: "Play again",
  },
};

/* ---------- 2. Содержимое уровня (тоже на двух языках) ---------- */
const LEVEL = {
  categories: [
    { id: "fruit", label: { ru: "Фрукты", en: "Fruits" } },
    { id: "animal", label: { ru: "Животные", en: "Animals" } },
    { id: "transport", label: { ru: "Транспорт", en: "Transport" } },
  ],
  cards: [
    { word: { ru: "Яблоко", en: "Apple" }, category: "fruit" },
    { word: { ru: "Банан", en: "Banana" }, category: "fruit" },
    { word: { ru: "Груша", en: "Pear" }, category: "fruit" },
    { word: { ru: "Кошка", en: "Cat" }, category: "animal" },
    { word: { ru: "Собака", en: "Dog" }, category: "animal" },
    { word: { ru: "Лошадь", en: "Horse" }, category: "animal" },
    { word: { ru: "Поезд", en: "Train" }, category: "transport" },
    { word: { ru: "Самолёт", en: "Plane" }, category: "transport" },
    { word: { ru: "Корабль", en: "Ship" }, category: "transport" },
  ],
};

/* ---------- 3. Состояние игры ---------- */
let lang = "ru";          // текущий язык
let cards = [];           // карточки на столе: {id, word, category, filed}
let selectedId = null;    // id выбранной карточки (или null)
let statusTimer = null;   // таймер сброса сообщения статуса

/* ---------- 4. Короткие помощники для поиска по DOM ---------- */
const $ = (id) => document.getElementById(id);
const t = () => STRINGS[lang]; // тексты текущего языка

/* перемешать массив (алгоритм Фишера–Йетса) */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------- 5. Новая игра ---------- */
function newGame() {
  // делаем свежие карточки с уникальными id и перемешиваем порядок
  cards = LEVEL.cards.map((c, i) => ({
    id: "c" + i,
    word: c.word,
    category: c.category,
    filed: false,
  }));
  shuffle(cards);
  selectedId = null;
  $("win").classList.add("hidden");
  render();
}

/* ---------- 6. Отрисовка всего экрана ---------- */
function render() {
  // тексты интерфейса
  $("logo").textContent = t().logo;
  $("lang-toggle").textContent = t().langBtn;
  $("hint").textContent = t().hint;
  $("win-title").textContent = t().winTitle;
  $("win-text").textContent = t().winText;
  $("win-restart").textContent = t().again;

  renderDrawers();
  renderTableau();
}

/* Ящики-категории */
function renderDrawers() {
  const box = $("drawers");
  box.innerHTML = "";
  for (const cat of LEVEL.categories) {
    const total = cards.filter((c) => c.category === cat.id).length;
    const filed = cards.filter((c) => c.category === cat.id && c.filed).length;

    const el = document.createElement("button");
    el.type = "button";
    el.className = "drawer";
    el.dataset.id = cat.id;

    const label = document.createElement("span");
    label.className = "drawer-label";
    label.textContent = cat.label[lang];

    const count = document.createElement("span");
    count.className = "drawer-count";
    count.textContent = `${filed} / ${total}`;

    el.append(label, count);
    el.addEventListener("click", () => onDrawerClick(cat.id, el));
    box.appendChild(el);
  }
}

/* Карточки-слова на столе */
function renderTableau() {
  const box = $("tableau");
  box.innerHTML = "";
  for (const card of cards) {
    if (card.filed) continue; // разложенные не показываем
    const el = document.createElement("button");
    el.type = "button";
    el.className = "card" + (card.id === selectedId ? " is-selected" : "");
    el.dataset.id = card.id;
    el.textContent = card.word[lang];
    el.addEventListener("click", () => onCardClick(card.id));
    box.appendChild(el);
  }
}

/* ---------- 7. Обработчики кликов ---------- */
function onCardClick(id) {
  // повторный клик по той же карточке — снять выбор
  selectedId = selectedId === id ? null : id;
  setStatus(t().statusIdle);
  renderTableau();
}

function onDrawerClick(categoryId, drawerEl) {
  if (!selectedId) {
    setStatus(t().pickFirst);
    return;
  }
  const card = cards.find((c) => c.id === selectedId);

  if (card.category === categoryId) {
    // правильно — раскладываем карточку
    fileCard(card, drawerEl);
  } else {
    // ошибка — трясём ящик
    flash(drawerEl, "is-wrong");
    setStatus(t().wrong, "is-wrong");
  }
}

/* Положить карточку в ящик с анимацией */
function fileCard(card, drawerEl) {
  setStatus(t().ok, "is-ok");
  flash(drawerEl, "is-correct");

  // анимируем «отъезд» карточки, затем убираем её
  const cardEl = document.querySelector(`.card[data-id="${card.id}"]`);
  if (cardEl) cardEl.classList.add("is-filing");

  selectedId = null;
  setTimeout(() => {
    card.filed = true;
    render();
    if (cards.every((c) => c.filed)) showWin();
  }, 250);
}

/* ---------- 8. Мелкие утилиты ---------- */
function flash(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // перезапуск анимации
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
    }, 1400);
  }
}

function showWin() {
  $("win").classList.remove("hidden");
}

/* ---------- 9. Запуск ---------- */
$("lang-toggle").addEventListener("click", () => {
  lang = lang === "ru" ? "en" : "ru";
  render();
});
$("restart").addEventListener("click", newGame);
$("win-restart").addEventListener("click", newGame);

newGame();
