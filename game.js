/* Команды: имя по умолчанию, персонаж и цвет */
const TEAMS = [
  { name: "Призраки", img: "ghost", color: "#FF3D68", text: "#fff" },
  { name: "Столбики", img: "stick", color: "#FFD748", text: "#3B1550" },
  { name: "Синие птицы", img: "bird", color: "#1C8CD4", text: "#fff" },
  { name: "Космоёлки", img: "triangle", color: "#5F2B7A", text: "#fff" }
];
/* Сколько лампочек предложить по умолчанию для 2, 3 и 4 команд */
const DEFAULT_GOAL = { 2: 8, 3: 6, 4: 5 };
const BULB_COLORS = ["#FFD748", "#FF6F8F", "#FFFFFF", "#6FE9F0"];
const SAVE_KEY = "algoritmika-new-year-quiz-2";

const $ = id => document.getElementById(id);
const screens = ["setup", "board", "question", "final"];
const names = TEAMS.map(t => t.name);

const TOPICS_IN_GAME = 4;
const chosen = new Set([0, 1, 2, 3]); // номера выбранных тем

/* results: { "тема-вопрос": номер команды или -1, если никто не ответил } */
let state = null;
let current = null;   // открытый вопрос { key, wasPlayed, pick }

/* ---------- Сохранение: игра переживёт случайное обновление страницы ---------- */
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* не страшно */ }
}
function load() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; }
}

/* ---------- Подсчёты ---------- */
const gameTopics = () => state.topics.map(i => TOPICS[i]);
const total = () => gameTopics().reduce((sum, t) => sum + t.questions.length, 0);
const played = () => Object.keys(state.results).length;
const score = team => Object.values(state.results).filter(r => r === team).length;
const isFull = team => score(team) >= state.goal;
const turnTeam = () => played() % state.teams.length;

function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

/* ---------- Мелкие помощники ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function mascot(team, className) {
  const img = el("img", className || "mascot");
  img.src = `img/${TEAMS[team].img}.svg`;
  img.alt = "";
  return img;
}
function show(id) {
  screens.forEach(s => { $(s).hidden = s !== id; });
}

/* ---------- Ёлка ---------- */
/* Сколько лампочек на каждом ярусе сверху вниз */
const ROWS = { 4: [1, 1, 2], 5: [1, 2, 2], 6: [1, 2, 3], 7: [1, 2, 4], 8: [1, 3, 4] };

function treeSVG(goal, lit, freshIndex) {
  const tiers = [
    { y: 78, half: 27 },
    { y: 141, half: 47 },
    { y: 208, half: 66 }
  ];
  const rows = ROWS[goal];
  let wires = "";
  const spots = [];
  tiers.forEach((t, r) => {
    const sag = 8 + r * 4;
    wires += `<path class="wire" d="M${100 - t.half} ${t.y - sag / 2}Q100 ${t.y + sag * 1.5} ${100 + t.half} ${t.y - sag / 2}"/>`;
    const n = rows[r], w = t.half * (n === 2 ? 0.5 : 0.76);
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      const real = (w * k) / t.half;
      spots.push({ x: 100 + w * k, y: t.y + sag / 2 - sag * real * real + 7 });
    }
  });
  spots.reverse(); // зажигаем снизу вверх
  const bulbs = spots.map((s, i) => {
    const on = i < lit;
    const color = BULB_COLORS[i % BULB_COLORS.length];
    return `<g class="bulb${on ? " on" : ""}${i === freshIndex ? " fresh" : ""}" style="--c:${color}" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})">
      <circle class="halo" r="17"/><rect x="-3.5" y="-13" width="7" height="6"/><circle class="glass" r="9"/></g>`;
  }).join("");
  const full = lit >= goal;
  return `<svg class="tree${full ? " full" : ""}" viewBox="0 0 200 262" role="img" aria-label="Горит лампочек: ${Math.min(lit, goal)} из ${goal}">
    <rect x="89" y="222" width="22" height="36" fill="#8A4B1F"/>
    <path fill="#0C7F73" d="M100 108L188 232H12Z"/>
    <path fill="#0F9586" d="M100 62L166 164H34Z"/>
    <path fill="#12A594" d="M100 22L146 98H54Z"/>
    ${wires}
    <path class="top" d="M100 4l5.6 11.8 13 1.7-9.5 8.9 2.4 12.8L100 33l-11.500 6.200 2.400-12.800-9.500-8.900 13-1.700z"/>
    ${bulbs}</svg>`;
}

/* ---------- Экран 1. Настройка ---------- */
function drawSetup() {
  const n = Number(document.querySelector("[name=n]:checked").value);
  const box = $("teamsSetup");
  box.replaceChildren();
  for (let i = 0; i < n; i++) {
    const card = el("label", "team-card");
    card.append(mascot(i));
    const input = el("input");
    input.type = "text";
    input.maxLength = 18;
    input.value = names[i];
    input.setAttribute("aria-label", `Название команды ${i + 1}`);
    input.addEventListener("input", () => { names[i] = input.value; });
    card.append(input);
    box.append(card);
  }
}

/* Выбор тем: ровно четыре. Когда набрано, остальные недоступны, пока не снимут лишнюю */
function drawTopics() {
  const list = $("topicList");
  list.replaceChildren();
  TOPICS.forEach((topic, i) => {
    const label = el("label");
    const box = el("input");
    box.type = "checkbox";
    box.checked = chosen.has(i);
    box.addEventListener("change", () => {
      if (box.checked) chosen.add(i); else chosen.delete(i);
      updateTopics();
    });
    label.append(box, el("span", "", topic.title));
    list.append(label);
  });
  updateTopics();
}
function updateTopics() {
  const left = TOPICS_IN_GAME - chosen.size;
  $("topicList").querySelectorAll("input").forEach(b => { b.disabled = left === 0 && !b.checked; });
  $("topicsLabel").textContent = left === 0
    ? "Темы: выбраны 4. Чтобы взять другую, снимите лишнюю"
    : `Темы: выберите ещё ${left}`;
  $("start").disabled = left !== 0;
}

function startGame() {
  if (chosen.size !== TOPICS_IN_GAME) return;
  const n = Number(document.querySelector("[name=n]:checked").value);
  state = {
    teams: TEAMS.slice(0, n).map((t, i) => names[i].trim() || t.name),
    goal: Number(document.querySelector("[name=g]:checked").value),
    topics: [...chosen].sort((a, b) => a - b),
    results: {},
    first: null,   // кто первым зажёг всю ёлку
    over: false    // финал уже показывали
  };
  save();
  drawBoard();
  show("board");
}

/* ---------- Экран 2. Поле ---------- */
function drawBoard(freshTeam) {
  const grid = $("grid");
  grid.replaceChildren();
  gameTopics().forEach((topic, t) => {
    const row = el("div", "row");
    row.append(el("h2", "", topic.title));
    topic.questions.forEach((_, q) => {
      const key = `${t}-${q}`;
      const res = state.results[key];
      const card = el("button", "card", String(q + 1));
      card.type = "button";
      if (res === undefined) {
        card.setAttribute("aria-label", `${topic.title}, вопрос ${q + 1}`);
      } else {
        card.classList.add("done");
        card.replaceChildren();
        if (res >= 0) card.append(mascot(res));
        card.title = "Открыть ещё раз и исправить результат";
        card.setAttribute("aria-label", `Вопрос ${q + 1} сыгран: ${res >= 0 ? state.teams[res] : "никто не ответил"}`);
      }
      card.addEventListener("click", () => openQuestion(t, q));
      row.append(card);
    });
    grid.append(row);
  });

  const done = played() >= total();
  const turn = $("turn");
  turn.replaceChildren();
  if (done) {
    turn.textContent = "Все вопросы сыграны";
  } else {
    turn.append("Выбирает команда ", el("b", "", state.teams[turnTeam()]));
  }
  $("toFinal").hidden = !state.over;

  const forest = $("forest");
  forest.replaceChildren();
  forest.style.setProperty("--n", state.teams.length);
  state.teams.forEach((name, i) => {
    const s = score(i);
    const plot = el("section", "plot");
    if (!done && i === turnTeam()) plot.classList.add("active");
    const scene = el("div", "scene");
    scene.innerHTML = treeSVG(state.goal, s, i === freshTeam ? Math.min(s, state.goal) - 1 : -1);
    scene.prepend(mascot(i));
    plot.append(scene, el("h3", "", name));
    forest.append(plot);
  });
}

/* ---------- Экран 3. Вопрос ---------- */
function openQuestion(t, q) {
  const key = `${t}-${q}`;
  const wasPlayed = key in state.results;
  current = { key, wasPlayed, pick: wasPlayed ? state.results[key] : null };
  const topic = gameTopics()[t];
  const data = topic.questions[q];

  $("qTopic").textContent = topic.title;
  $("qText").textContent = data.q;
  $("qText").classList.toggle("long", data.q.length > 75 || !!data.code);
  $("qCode").hidden = !data.code;
  $("qCode").textContent = data.code || "";
  $("qLamps").hidden = !data.lamps;
  $("qLamps").replaceChildren(...(data.lamps || []).map(on => el("i", on ? "on" : "")));
  $("aText").textContent = data.a;
  $("aNote").textContent = data.note || "";
  $("qHost").src = `img/${TEAMS[wasPlayed ? Math.max(current.pick, 0) : turnTeam()].img}.svg`;

  const box = $("judgeTeams");
  box.replaceChildren();
  state.teams.forEach((name, i) => {
    const b = el("button", "pick", name);
    b.type = "button";
    b.style.setProperty("--c", TEAMS[i].color);
    b.style.setProperty("--t", TEAMS[i].text);
    b.addEventListener("click", () => pick(i));
    box.append(b);
  });
  const none = el("button", "pick none", "Никто");
  none.type = "button";
  none.addEventListener("click", () => pick(-1));
  box.append(none);

  reveal(wasPlayed);
  drawPick();
  show("question");
}

function reveal(on) {
  $("qAnswer").hidden = !on;
  $("showAnswer").hidden = on;
}

function pick(team) {
  current.pick = team;
  reveal(true);
  drawPick();
}

function drawPick() {
  const buttons = [...$("judgeTeams").children];
  buttons.forEach((b, i) => {
    const value = i < state.teams.length ? i : -1;
    b.setAttribute("aria-pressed", String(current.pick === value));
  });
  $("judgeTeams").classList.toggle("chosen", current.pick !== null);
  $("toBoard").textContent = current.pick === null ? "Закрыть" : "К полю";
  $("toBoard").classList.toggle("primary", current.pick !== null);
}

function closeQuestion() {
  const before = state.results[current.key];
  if (current.pick !== null) state.results[current.key] = current.pick;
  const changed = current.pick !== null && before !== current.pick;
  const team = changed && current.pick >= 0 && score(current.pick) <= state.goal ? current.pick : undefined;

  if (state.first !== null && !isFull(state.first)) { state.first = null; state.over = false; }
  if (state.first === null) {
    const full = state.teams.findIndex((_, i) => isFull(i));
    if (full >= 0) state.first = full;
  }
  current = null;
  const finish = !state.over && (state.first !== null || played() >= total());
  if (finish) state.over = true;
  save();
  drawBoard(team);
  show("board");
  if (finish) setTimeout(() => { if (state && !current && !$("board").hidden) openFinal(); }, 2200);
}

/* ---------- Экран 4. Финал ---------- */
function openFinal() {
  const scores = state.teams.map((_, i) => score(i));
  const best = Math.max(...scores);
  const winners = state.first !== null ? [state.first] : scores.flatMap((s, i) => (s === best ? [i] : []));

  $("finalTitle").textContent =
    best === 0 ? "С Новым годом!" :
    winners.length === 1 ? (state.first !== null
      ? `Ёлка горит! Победила команда «${state.teams[winners[0]]}»`
      : `Победила команда «${state.teams[winners[0]]}»`) :
    "Ничья! Победила дружба";

  const scene = $("finalScene");
  scene.replaceChildren();
  scene.classList.toggle("tie", winners.length > 1);
  state.teams.map((_, i) => i)
    .sort((a, b) => winners.includes(b) - winners.includes(a) || scores[b] - scores[a])
    .forEach(i => {
      const plot = el("section", "plot" + (best && winners.includes(i) ? " winner" : ""));
      const s = el("div", "scene");
      s.innerHTML = treeSVG(state.goal, scores[i], -1);
      s.prepend(mascot(i));
      plot.append(s, el("h3", "", state.teams[i]),
        el("p", "", `${scores[i]} ${plural(scores[i], "лампочка", "лампочки", "лампочек")}`));
      scene.append(plot);
    });
  ["heart", "square"].forEach(name => {
    const guest = el("img", "guest");
    guest.src = `img/${name}.svg`;
    guest.alt = "";
    scene.append(guest);
  });
  show("final");
}

function newGame() {
  state = null;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* не страшно */ }
  drawSetup();
  show("setup");
}

/* ---------- Кнопки ---------- */
$("teamCount").addEventListener("change", e => {
  document.querySelector(`[name=g][value="${DEFAULT_GOAL[e.target.value]}"]`).checked = true;
  drawSetup();
});
$("setupForm").addEventListener("submit", e => { e.preventDefault(); startGame(); });
$("showAnswer").addEventListener("click", () => reveal(true));
$("toBoard").addEventListener("click", closeQuestion);
$("toFinal").addEventListener("click", openFinal);
$("backToBoard").addEventListener("click", () => { drawBoard(); show("board"); });
$("again").addEventListener("click", newGame);
$("restart").addEventListener("click", () => $("confirm").showModal());
$("confirmNo").addEventListener("click", () => $("confirm").close());
$("confirmYes").addEventListener("click", () => { $("confirm").close(); newGame(); });

/* Клавиши на экране вопроса: 1–4 — команда, 0 — никто, пробел — ответ, Esc — к полю */
document.addEventListener("keydown", e => {
  if ($("question").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = Number(e.key);
  if (e.key >= "1" && e.key <= "4" && n <= state.teams.length) pick(n - 1);
  else if (e.key === "0") pick(-1);
  else if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); reveal(true); }
  else if (e.key === "Escape") closeQuestion();
});

/* ---------- Запуск ---------- */
state = load();
if (state && Array.isArray(state.teams) && ROWS[state.goal] && state.results &&
    Array.isArray(state.topics) && state.topics.every(i => TOPICS[i])) {
  drawBoard();
  show("board");
} else {
  state = null;
}
drawSetup();
drawTopics();
