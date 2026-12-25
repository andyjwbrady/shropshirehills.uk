(() => {
"use strict";
const { TOTAL, LEVELS, cluesLeft, cluesUsed, newQuiz, intact, viewOf, hillOf, named, right, isOver, score, eastNorth, wayTo, summary, shareText, DARE, taken, verdict, load, viewFile, drawSkyline, setSkyline, drawPanorama, shrink, makeModel, CUT, NEAR, drawMap, TOWNS } = Hills;
// The page: draws screens, listens to the player. The rules are in logic.js.

const $ = id => document.getElementById(id);
const TRIG = `<svg aria-hidden="true"><use href="#trig"/></svg>`;

/* ---- the saved quiz ----
   { level, games: { local: { quiz, best }, ... } }, so each level keeps its own place and best score.
   Storage can be missing or full, so the game must work without it. */
const KEY = "shropshirehills.v1";     // from before the rename; changing it would lose people's scores
let level = "local", games = {}, quiz, best;
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  if (old.games) ({ level, games } = old);
  else if (old.quiz) games.local = { quiz: old.quiz, best: old.of === TOTAL ? old.best : 0 };     // from before there were levels
} catch { /* play on */ }
if (!LEVELS[level]) level = "local";
const save = () => {
  games[level] = { quiz, best };
  try { localStorage.setItem(KEY, JSON.stringify({ level, games })); } catch { /* play on */ }
};
function setLevel(to) {
  level = to;
  ({ quiz = null, best = 0 } = games[level] || {});
  if (!intact(quiz)) quiz = newQuiz(null, level);
  quiz.level = level;
  quiz.clues ||= [];               // quizzes saved before clues existed
  best = Number(best) || 0;
  document.body.dataset.level = level;
}
setLevel(level);

/* ---- screens ---- */
function show(screen) {
  document.body.dataset.screen = screen;
  if (screen !== "home") hero?.stop();
  document.body.style.setProperty("--head", `${document.querySelector(".head").offsetHeight}px`);
  for (const id of ["home", "game", "results", "made"]) $(id).hidden = id !== screen;
  scrollTo(0, 0);
}

function showHome() {
  model?.stop();
  shutCounty();
  show("home");
  showLevel();
  showHero();
}

/* ---- the hill on the homepage ---- */
let hero;                             // undefined until it's tried; null if the browser can't
async function showHero() {
  if (hero === null) return drawPanorama($("hero"));
  if (hero?.open) return;
  let land;
  try { land = await landOf("caradoc"); } catch { return drawPanorama($("hero")); }
  if ($("home").hidden || hero?.open) return;
  const canvas = Object.assign(document.createElement("canvas"), { className: "model" });
  canvas.setAttribute("aria-hidden", "true");
  $("hero").replaceChildren(canvas);
  hero = makeModel(canvas, $("hero"), { idles: true, level: true, view: 24, margin: (W, H) => W < 700 ? [6, 14, 14] : [20, W * 0.11, 20], lost: () => { hero = undefined; if (!$("home").hidden) showHero(); } });
  if (!hero) return drawPanorama($("hero"));
  hero.start(land, 128);
  hero.show();
}

$("levels").innerHTML = Object.entries(LEVELS).map(([id, l]) => `<label><input type="radio" name="level" value="${id}"><span>${l.name}</span></label>`).join("");
$("levels").addEventListener("change", e => { setLevel(e.target.value); save(); showLevel(); });

let challenge = null;                 // the round in the link, if they came by one
function showLevel() {
  const dared = !!challenge;
  $("dare").textContent = dared ? `A mate got ${challenge.beat} out of ${TOTAL} on ${LEVELS[challenge.level].name}. Same hills, your go.`
    : location.hash.startsWith(`#${DARE}`) ? "That challenge is out of date, so you’ll have to make your own." : "";
  $("levels").parentElement.hidden = dared;
  $("decline").hidden = !dared;
  if (dared) { $("afresh").hidden = true; $("status").textContent = ""; $("play").textContent = "Start"; return; }
  const over = isOver(quiz), done = quiz.picks.length;
  $("levels").querySelector(`[value="${level}"]`).checked = true;
  $("afresh").hidden = !done || over;
  $("play").textContent = over ? "Have another go" : done ? "Continue" : "Start";
  $("status").textContent = done && !over ? `You’re on hill ${done + 1} of ${TOTAL}` : best ? `Your best: ${best} out of ${TOTAL}` : "";
}

/* ---- the block, and the other ways of looking at the hill ---- */
let model;                            // made the first time it's wanted; null if the browser can't
let look = "model";                   // model, map or skyline
const landOf = hill => load(`assets/models/${hill}.json`).then(JSON.parse);

/** Light up whichever view this is. */
function mark(name) {
  look = name;
  $("tools").querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === name));
  const drawn = name === "skyline";
  $("tools").hidden = model === null;
  $("skyline").hidden = !drawn;
  $("model").hidden = $("compass").hidden = $("size").hidden = $("turns").hidden = $("zooms").hidden = $("rides").hidden = drawn || !model;
  if (drawn) { $("pin").hidden = true; $("tip").hidden = true; }
}
function lookAt(name) {
  if (!model) name = "skyline";
  const was = look;
  mark(name);
  model?.land();
  if (name === "skyline") return setSkyline($("skyline"), viewAt(at), hillOf(viewAt(at)));
  if (name === "map") model.face(0, 89);
  else if (was === "map" || model.tilt > 60) model.face(viewAt(at).bearing, model.view);
  model.redraw();
}
$("tools").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (b) lookAt(b.dataset.view); });
// Touching any other control brings the helicopter in
const steer = (id, act) => $(id).addEventListener("click", () => { if (model) { model.land(); act(model); } });
steer("left", m => m.turn(45));
steer("right", m => m.turn(-45));
steer("north", m => m.face(0));
steer("in", m => m.pull(1.5));
steer("out", m => m.pull(1 / 1.5));
for (const [id, go] of [["heli", "fly"], ["runner", "run"]]) $(id).addEventListener("click", () => { if (!model) return; handled = true; $("tip").hidden = true; model.flying ? model.land() : model[go](); });
function flown(up, onFoot) {
  $("stage").classList.toggle("flying", up);
  $("stage").classList.toggle("running", up && !!onFoot);
  $("heli").setAttribute("aria-label", up ? "Land the helicopter" : "Helicopter tour");
  $("heli-word").textContent = up ? "Land" : "Helicopter";
  $("runner").setAttribute("aria-label", up ? "Stop running" : "Run up it");
  $("runner-word").textContent = up ? "Stop" : "Fell runner";
  said = ""; saidAt = 0; $("moan").hidden = true;
}
/** What the runner has to say about it. It's the real gradient. */
let said = "", saidAt = 0;
function ran({ slope, climbed, top }) {
  const now = performance.now(), say = top ? "The top. Act casual." : !said ? "Off we go." : slope < -0.05 ? "Downhill. Enjoy it." : slope < 0.1 ? "Nice and runnable." : slope < 0.2 ? "Legs have noticed." : slope < 0.33 ? "Hands on knees." : "This is just climbing.";
  if (say !== said && (top || now - saidAt > 2200)) { said = say; saidAt = now; $("moan-words").textContent = say; $("moan").hidden = false; }
  $("moan-up").textContent = `${Math.round(climbed)} m climbed`;
}

/** The block has moved: keep the arrow and the buttons honest. */
function turned(bearing, tilt, zoom) {
  $("out").disabled = zoom <= 1; $("in").disabled = zoom >= NEAR; $("stage").classList.toggle("near", zoom > 1.05);
  $("north").style.setProperty("--turn", `${-bearing}deg`);
  if (model?.gliding) return;                                     // on its way to the view they asked for
  if (look === "model" && tilt > 80) mark("map"); else if (look === "map" && tilt < 70) mark("model");
}

/** Room for the controls under the block, and for a label over it. */
const margin = (W, H) => W < 700 ? [46, 8, innerWidth > innerHeight ? 78 : 58] : [70, 40, 84];

async function showBlock(view, done) {
  const here = at;
  let land;
  try { land = await landOf(view.hill); } catch { land = null; }
  await new Promise(done => setTimeout(done, 30));                // let the page change first: cutting the block takes a moment
  if (here !== at || $("game").hidden) return;
  if (land && model === undefined) model = makeModel($("model"), $("stage"), { pin: $("pin"), zooms: true, flown, ran, turned, margin, lost: dropModel });
  if (!land || !model) return lookAt("skyline");
  mark("model");
  model.start(land, view.bearing);
  $("size").textContent = `${(land.radius * CUT / 500).toFixed(1).replace(".0", "")} km square`;
  $("tip").hidden = handled;
  if (done) model.known(); else model.rise();
}

/** The browser took the 3D away. Start afresh. */
function dropModel() {
  model = undefined;
  $("model").replaceWith($("model").cloneNode());
  listen();
  if (!$("game").hidden) showBlock(viewAt(at), at < quiz.picks.length);
}

/** Once they've got the idea, stop telling them. */
let handled = false;
function listen() {
  for (const type of ["pointerdown", "keydown", "wheel"]) $("model").addEventListener(type, () => { handled = true; $("tip").hidden = true; }, { passive: true });
}
listen();

/* ---- a hill ---- */
let at = 0;
const viewAt = i => viewOf(quiz.questions[i].view);

function showHill(i) {
  model?.stop();
  shutCounty();
  at = i;
  show("game");
  $("count").textContent = `${i + 1} of ${TOTAL}`;
  $("count").setAttribute("aria-label", `Hill ${i + 1} of ${TOTAL}`);
  const view = viewAt(i);
  $("reveal").hidden = true;
  $("question").hidden = false;
  $("pin").hidden = true;
  $("skyline").classList.remove("known");
  listNames(quiz.questions[i].options);
  $("survey").open = false;
  drawProgress();
  drawClue();
  mark(model === null ? "skyline" : "model");
  drawSkyline($("skyline"), view, hillOf(view));
  showBlock(view);
  const next = quiz.questions[i + 1] && viewAt(i + 1);            // fetched now, so there's no wait
  if (next) { load(viewFile(next)).catch(() => {}); load(`assets/models/${next.hill}.json`).catch(() => {}); }
  $("ask").focus({ preventScroll: true });
}

const listNames = names => { $("names").innerHTML = names.map((name, i) => `<li><button type="button"><i aria-hidden="true">${i + 1}</i><span>${name}</span></button></li>`).join(""); };

/** "6 km west of Ludlow", from the nearest town. */
function nearTown(hill) {
  const [e, n] = eastNorth(hill.ref), far = ([, ref]) => { const [x, y] = eastNorth(ref); return Math.hypot(x - e, y - n); };
  const town = [...TOWNS].sort((a, b) => far(a) - far(b))[0], { km, point } = wayTo({ ref: town[1] }, hill);
  return `${km}\u00A0km ${point} of ${town[0]}`;
}

function drawClue() {
  const view = viewAt(at), hill = hillOf(view), { km, point } = wayTo({ ref: view.at }, hill), shown = level === "visitor" || quiz.clues.includes(at), left = cluesLeft(quiz), done = at < quiz.picks.length;
  $("where").textContent = !shown || done ? "" : level === "visitor" ? `It’s about ${km}\u00A0km ${point} of ${view.place.split(",")[0]}.` : `${hill.clue} About ${nearTown(hill)}.`;
  $("hint").hidden = level !== "local" || shown || done;
  $("restart").hidden = !quiz.picks.length || isOver(quiz);      // nothing to restart yet, or the score's waiting
  $("map").hidden = level !== "visitor";
  if (level === "visitor") showMap();
  $("clue").hidden = !left;
  $("clues-left").textContent = left ? `${left} ${left === 1 ? "clue" : "clues"} left` : "No clues left";
}

function showMap() {
  const hill = hillOf(viewAt(at));
  drawMap($("map"), viewAt(at), quiz.questions[at].options.map(named), at < quiz.picks.length ? hill : null);
}

/** Where this drawing came from, for people who want to know. */
async function drawSurvey(view, hill) {
  const here = at;
  $("survey-words").textContent = `${view.laser > 95 ? "From an airborne laser survey, with a height every two metres." : view.laser < 5 ? "From the coarser survey, with a height about every 90 metres, so the crags are smoothed off." : `${view.laser}% of this outline is from an airborne laser survey, with a height every two metres. The rest is coarser, about every 90.`} You’re at ${view.eye} with your eyes two metres off the ground. The outline is the highest thing in each of 501 directions, checked every six metres for 30 kilometres.`;
  try {
    const land = await landOf(view.hill);
    if (here !== at) return;
    $("survey-words").textContent += ` The block is cut from a square of ${(land.size ** 2).toLocaleString("en-GB")} heights, and stretched to two and a half times as tall.`;
  } catch { /* leave that line off */ }
}

function drawProgress() {
  $("progress").innerHTML = quiz.questions.map((_, i) =>
    `<li class="${i < quiz.picks.length ? (right(quiz, i) ? "got" : "missed") : i === at ? "now" : ""}"></li>`).join("");
}

let turning = 0;
function pick(name) {
  if (at < quiz.picks.length) return;
  quiz.picks[at] = name;
  if (isOver(quiz)) best = Math.max(best, score(quiz));
  save();

  const view = viewAt(at), hill = hillOf(view), got = right(quiz, at), here = at;
  drawProgress();
  // First the row you picked owns up, while the contours climb the hill. Then the name.
  $("hint").hidden = true;
  for (const b of $("names").querySelectorAll("button")) {
    const said = b.lastElementChild.textContent;
    b.disabled = true;
    b.className = said === hill.name ? "right" : said === name ? "wrong" : "";
  }
  $("skyline").classList.add("known");
  $("tip").hidden = true;
  $("pin").textContent = `${hill.height}\u00A0m`;
  if (look === "skyline") { setSkyline($("skyline"), view, hill); model?.known(); mark("skyline"); }
  else { mark("model"); model?.survey(view.bearing); }
  clearTimeout(turning);
  turning = setTimeout(() => { if (here === at && !$("game").hidden) reveal(view, hill, name, got); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 750);
}

function reveal(view, hill, name, got) {
  $("verdict").className = `verdict ${got ? "got" : "missed"}`;
  $("verdict").textContent = got ? "That’s the one" : "Not that one. This is";
  $("name").textContent = hill.name;
  const facts = [["Height", `${hill.height}\u00A0m`], ["Grid reference", hill.ref], ["Where", hill.area], ["Skyline from", `Near ${view.place}, ${view.km}\u00A0km away, looking ${view.looking}`]];
  if (!got) { const { km, point } = wayTo(hill, named(name)); facts.push(["You said", `${name}, ${km}\u00A0km ${point} of here`]); }
  $("figures").innerHTML = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  $("words").textContent = hill.note;
  drawSurvey(view, hill);
  $("next").textContent = isOver(quiz) ? "See how you did" : "Next hill";
  $("question").hidden = true;
  $("reveal").hidden = false;
  drawClue();
  scrollTo(0, 0);
  $("name").focus({ preventScroll: true });
}

async function showResults() {
  model?.stop();
  const q = quiz, got = score(q);
  show("results");
  $("score").innerHTML = `${got} <small>out of 10</small>`;
  $("summary").textContent = q.beat === undefined ? summary(got) : verdict(got, q.beat);
  const used = cluesUsed(q);
  $("best").textContent = `${level === "local" ? `${used[0].toUpperCase()}${used.slice(1)} used.` : `${LEVELS[level].name} level.`}${got < best ? ` Your best is ${best}.` : ""}`;
  $("share-note").textContent = "";
  $("share-text").hidden = true;
  $("score").focus({ preventScroll: true });
  const views = q.questions.map(x => viewOf(x.view));
  const art = await Promise.all(views.map(v => load(viewFile(v)).catch(() => "<svg></svg>")));
  if (q !== quiz) return;
  $("range").innerHTML = views.map((v, i) => `<li class="${right(q, i) ? "got" : "missed"}">${art[i]}<p><small>${right(q, i) ? "Got it" : "Missed it"}</small>${hillOf(v).name}</p></li>`).join("");
  $("range").querySelectorAll("li > svg").forEach((svg, i) => shrink(svg, views[i], !right(q, i)));
  showCounty(q, views);
}

/* ---- the finale: all of it at once, with your ten flagged ---- */
let county = null, countyTurn = 0;
function shutCounty() {
  countyTurn++;
  county?.stop();
  county = null;
  $("county").hidden = true;
}
async function showCounty(q, views) {
  shutCounty();
  const turn = countyTurn;
  let land;
  try { land = JSON.parse(await load("assets/models/county.json")); } catch { return; }
  if (turn !== countyTurn || $("results").hidden) return;
  $("county").hidden = false;
  const canvas = $("county-model").cloneNode();                  // a new one each time, so there's nothing to tidy up
  $("county").querySelectorAll(".flag, .pole").forEach(n => n.remove());
  $("county-model").replaceWith(canvas);
  const flags = views.map((v, i) => {
    const hill = hillOf(v), [e, n] = eastNorth(hill.ref);
    const el = Object.assign(document.createElement("span"), { className: `flag ${right(q, i) ? "got" : "missed"}`, innerHTML: `<b>${hill.name.replace("Clee Hill", "Clee").replace("Breidden Hills", "Breiddens").replace("Grinshill Hill", "Grinshill")}</b>${TRIG}` });
    $("county").append(el);
    return { el, x: e * 1000 - land.centre[0], y: n * 1000 - land.centre[1] };
  });
  county = makeModel(canvas, $("county"), { flags, stretch: 7, gap: 50, cells: 240, view: 34, wild: 0.75, margin: [34, 4, 34], idles: true, lost: shutCounty });
  if (!county) { $("county").hidden = true; return; }
  county.start(land, -60);
  county.show();
}

/* ---- playing ---- */
$("names").addEventListener("click", e => { const b = e.target.closest("button:enabled"); if (b) pick(b.lastElementChild.textContent); });
// 1 to 4 on the keyboard
addEventListener("keydown", e => {
  if ($("game").hidden || $("question").hidden || $("how").open || e.ctrlKey || e.metaKey || e.altKey) return;
  $("names").querySelectorAll("button:enabled")[+e.key - 1]?.click();
});
$("clue").addEventListener("click", () => {
  if (!cluesLeft(quiz)) return;
  quiz.clues.push(at);
  save();
  drawClue();
});
$("next").addEventListener("click", () => isOver(quiz) ? showResults() : showHill(quiz.picks.length));

function goAgain() {
  quiz = newQuiz(quiz, level);
  save();
  if (location.hash === "#quiz") route(); else location.hash = "quiz";
}
for (const id of ["again", "afresh", "restart"]) $(id).addEventListener("click", goAgain);
$("play").addEventListener("click", e => {
  if (challenge) accept(); else if (isOver(quiz)) { e.preventDefault(); goAgain(); }
});
/** Take on a mate's round. If they'd already started it, carry on from there. */
function accept() {
  const theirs = challenge, same = q => q && q.beat === theirs.beat && JSON.stringify(q.questions) === JSON.stringify(theirs.questions);
  setLevel(theirs.level);
  if (!same(quiz) || isOver(quiz)) quiz = theirs;
  save();
}

// Dragging the skyline picks the block up instead
let grab = null;
$("skyline").addEventListener("pointerdown", e => { if (model) grab = { id: e.pointerId, x: e.clientX }; });
addEventListener("pointermove", e => {
  if (!grab || e.pointerId !== grab.id || Math.abs(e.clientX - grab.x) < 8) return;
  grab = null;
  lookAt("model");
  $("model").dispatchEvent(new PointerEvent("pointerdown", { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY }));
});
for (const end of ["pointerup", "pointercancel"]) addEventListener(end, e => {
  grab = null;
  if (e.target !== $("model")) $("model").dispatchEvent(new PointerEvent("pointerup", { pointerId: e.pointerId }));
});

/* ---- sharing ---- */
$("share").addEventListener("click", async () => {
  const text = shareText(quiz);
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    $("share-note").textContent = "Copied. Now paste it to a mate.";
  } catch {
    const box = $("share-text");
    box.value = text; box.hidden = false; box.focus(); box.select();
    $("share-note").textContent = "Copy this and send it to a mate.";
  }
});

/* ---- how to play ---- */
$("open-how").addEventListener("click", () => $("how").showModal());
$("how").addEventListener("click", e => { if (e.target === $("how") || e.target.id === "to-made") $("how").close(); });

/* ---- getting about ---- */
function showMade() { model?.stop(); shutCounty(); show("made"); $("made-title").focus({ preventScroll: true }); }
function route() {
  challenge = taken(location.hash);
  if (location.hash === "#made") showMade();
  else if (location.hash !== "#quiz") showHome();
  else if (isOver(quiz)) showResults();
  else showHill(quiz.picks.length);
}
addEventListener("hashchange", route);
let wait;
addEventListener("resize", () => {
  clearTimeout(wait);
  wait = setTimeout(() => {
    if (!$("home").hidden) hero === null ? drawPanorama($("hero")) : hero?.redraw();
    if (model?.open) model.redraw();
    county?.redraw();
    if (!$("game").hidden) setSkyline($("skyline"), viewAt(at), hillOf(viewAt(at)));
    if (!$("map").hidden && !$("game").hidden) showMap();
  }, 120);
});
document.fonts?.ready.then(() => dispatchEvent(new Event("resize")));   // labels are placed by their width
route();
})();
