(() => {
"use strict";
const { HILLS, OTHERS, VIEWS } = Hills;
// The rules, with no page in sight. Everything here can be run in Node.

/* Three ways to play, all with four names to pick from. `deal` is hills per quiz, by how hard they are (1 easy, 3 hard). Each must add up to TOTAL.
   visitor: told roughly where the hill is, with a map. Solvable by anybody, from anywhere
   local:   four names and three clues
   runner:  no clues, and the hills fewer people know. `skip` leaves out the famous ones, as wrong answers too */
const LEVELS = {
  visitor: { name: "Easy", deal: { 1: 4, 2: 6, 3: 0 } },
  local: { name: "Medium", deal: { 1: 2, 2: 4, 3: 4 } },
  runner: { name: "Hard", deal: { 1: 0, 2: 3, 3: 7 }, skip: ["brown-clee", "long-mynd", "lawley"] },
};
const TOTAL = 10;
const OPTIONS = 4;
const CLUES = 3;      // per quiz, not per hill

const viewOf = id => VIEWS.find(v => v.id === id);
const hillOf = view => HILLS.find(h => h.id === view.hill);
const named = name => [...HILLS, ...OTHERS].find(h => h.name === name);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** A fresh quiz. Hills you didn't get last time come first, so two rounds see nearly
 *  everything, and any repeats swap to their other viewpoint. It opens on the easiest it's got. */
function newQuiz(last = null, level = "local") {
  const seen = new Set(last?.questions.map(q => q.view)), met = new Set([...seen].map(id => viewOf(id).hill));
  const { deal, skip = [] } = LEVELS[level], pool = HILLS.filter(h => deal[h.level] && !skip.includes(h.id));
  const deck = shuffle(pool).sort((a, b) => met.has(a.id) - met.has(b.id));
  const hills = Object.entries(deal).flatMap(([level, n]) => deck.filter(h => h.level === +level).slice(0, n));
  const kind = hills[0];      // they come out easiest first
  return {
    level,
    picks: [],
    clues: [],               // which questions had the location shown
    questions: [kind, ...shuffle(hills.filter(h => h !== kind))].map(h => {
      const views = shuffle(VIEWS.filter(v => v.hill === h.id));
      const view = views.find(v => !seen.has(v.id)) || views[0];
      return { view: view.id, options: level === "visitor" ? spreadFor(view, h) : optionsFor(h, level === "runner" ? pool : HILLS) };
    }),
  };
}

/** The right answer and three wrong ones. Hills that are only ever wrong turn up no more often than the rest. */
function optionsFor(hill, pool) {
  const wrong = shuffle([...pool, ...OTHERS].filter(h => h !== hill)).slice(0, OPTIONS - 1);
  return shuffle([hill, ...wrong]).map(h => h.name);
}

/** For the map: wrong answers in a different direction from the village, and none on top of each other. */
function spreadFor(view, hill) {
  const eye = eastNorth(view.at), chosen = [hill];
  const way = h => { const [e, n] = eastNorth(h.ref); return Math.atan2(e - eye[0], n - eye[1]) * 180 / Math.PI; };
  const off = h => { const a = way(h) - way(hill); return Math.abs((a + 540) % 360 - 180); };
  const gap = (a, b) => { const [p, q] = [eastNorth(a.ref), eastNorth(b.ref)]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const fits = h => { const n = [view.at, h.ref, ...chosen.map(c => c.ref)].map(r => eastNorth(r)[1]); return Math.max(...n) - Math.min(...n) < 34; };      // or the map gets too small to read
  // From a village out on the edge most hills lie the same way, so settle for less of an angle if need be.
  for (const least of [40, 25, 12]) for (const h of shuffle([...HILLS, ...OTHERS])) if (chosen.length < OPTIONS && off(h) > least && chosen.every(c => gap(c, h) > 6) && fits(h)) chosen.push(h);
  return shuffle(chosen).map(h => h.name);
}

/** Is a saved quiz still playable? It won't be if the hills have changed since. */
const intact = q => !!q && Array.isArray(q.picks) && Array.isArray(q.questions) && q.questions.length === TOTAL
  && q.questions.every(x => viewOf(x.view) && Array.isArray(x.options) && x.options.includes(hillOf(viewOf(x.view)).name) && x.options.every(named));

const right = (quiz, i) => quiz.picks[i] === hillOf(viewOf(quiz.questions[i].view)).name;
const isOver = quiz => quiz.picks.length >= quiz.questions.length;
const cluesLeft = quiz => CLUES - quiz.clues.length;
const score = quiz => quiz.picks.filter((_, i) => right(quiz, i)).length;

/* ---- how far out ---- */

function eastNorth(ref) {
  const [sq, e, n] = ref.split(" ");
  return [300 + e / 10, (sq === "SJ" ? 300 : 200) + n / 10];
}
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/** Distance (km) and direction from one hill to another. */
function wayTo(from, to) {
  const [e1, n1] = eastNorth(from.ref), [e2, n2] = eastNorth(to.ref);
  const angle = Math.atan2(e2 - e1, n2 - n1) * 180 / Math.PI;
  return { km: Math.max(1, Math.round(Math.hypot(e2 - e1, n2 - n1))), point: POINTS[(Math.round(angle / 45) + 8) % 8] };
}

/* ---- the result ---- */

function summary(got) {
  if (got === TOTAL) return "The lot. Do you live up there?";
  if (got === 0) return "None. In fairness, it was probably foggy.";
  const share = got / TOTAL;
  if (share > .8) return "Very good. One or two got away in the cloud.";
  if (share > .6) return "Solid. You own a map and have opened it.";
  if (share > .35) return "Not bad. You’ve definitely driven past some hills.";
  return "Everybody starts somewhere, usually the bottom.";
}

const cluesUsed = quiz => ["no clues", "one clue", "two clues", "three clues"][quiz.clues.length];

const shareText = quiz => [
  `What’s that hill? ${score(quiz)}/${TOTAL}${{ visitor: " on easy", runner: " on hard" }[quiz.level] || `, ${cluesUsed(quiz)}`}`,
  quiz.picks.map((_, i) => right(quiz, i) ? "\u25B2" : "\u25B3").join(""),
  `Same 10 hills. Beat that: https://shropshirehills.uk/#${dare(quiz)}`,
].join("\n");

/* ---- challenging a mate ----
   The whole round goes in the link: level, score to beat, then a view and four answers for each hill,
   one character apiece. They're positions in the lists, so two characters at the front say which version
   of the lists they came from. Add or move a hill and old links stop working, politely. */
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", DARE = "beat-";
const ALL = [...HILLS, ...OTHERS].map(h => h.name), KINDS = Object.keys(LEVELS);
const edition = (() => {
  let n = 7;
  for (const c of [...VIEWS.map(v => v.id), ...ALL].join()) n = (n * 31 + c.charCodeAt(0)) % 3844;
  return DIGITS[Math.floor(n / 62)] + DIGITS[n % 62];
})();
const dare = quiz => DARE + edition + [KINDS.indexOf(quiz.level), score(quiz), ...quiz.questions.flatMap(q => [VIEWS.findIndex(v => v.id === q.view), ...q.options.map(o => ALL.indexOf(o))])].map(n => DIGITS[n]).join("");

/** The round in a link, ready to play, with the score to `beat`. Null if it isn't one or doesn't add up. */
function taken(hash) {
  const code = hash.replace(/^#/, "");
  if (!code.startsWith(DARE + edition)) return null;
  const [kind, beat, ...rest] = [...code.slice(DARE.length + 2)].map(c => DIGITS.indexOf(c)), each = OPTIONS + 1;
  if (rest.length !== TOTAL * each || !KINDS[kind] || !(beat >= 0 && beat <= TOTAL)) return null;
  const questions = Array.from({ length: TOTAL }, (_, i) => ({ view: VIEWS[rest[i * each]]?.id, options: rest.slice(i * each + 1, (i + 1) * each).map(n => ALL[n]) }));
  const quiz = { level: KINDS[kind], picks: [], clues: [], questions, beat };
  return intact(quiz) && questions.every(q => new Set(q.options).size === OPTIONS) ? quiz : null;
}

/** How it went against whoever sent it. */
const verdict = (got, beat) => got > beat ? `You win, ${got} to ${beat}. Try to be gracious.` : got === beat ? `A draw, ${got} all. Nobody’s happy.` : `They win, ${beat} to ${got}. Best not to mention it.`;

Object.assign(Hills, { LEVELS, TOTAL, OPTIONS, CLUES, viewOf, hillOf, named, newQuiz, intact, right, isOver, cluesLeft, score, eastNorth, wayTo, summary, cluesUsed, shareText, DARE, taken, verdict });
})();
