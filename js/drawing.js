(() => {
"use strict";
// Puts the landscapes on the page: engraved ruling, bearing scales, labels.

const NS = "http://www.w3.org/2000/svg";
const wide = matchMedia("(min-width: 560px) and (min-aspect-ratio: 1/1)");
let ids = 0;

// index.html stamps its files with a version (?v=…), so nobody gets a new page with old files. The hills take the same one.
const STAMP = (document.currentScript?.src.match(/\?.*$/) || [""])[0];

/* Drawings and models arrive as little scripts, each calling put() with its contents. fetch() would
   be tidier, but browsers block it when the page is opened straight from a folder. */
const files = {}, arrived = {};
window.put = (path, text) => { arrived[path] = text; };
const load = path => (files[path] ||= new Promise((yes, no) => {
  const s = document.createElement("script");
  s.src = path.replace(/\.\w+$/, ".js") + STAMP;
  s.onload = () => { s.remove(); path in arrived ? yes(arrived[path].replace(/<desc>.*?<\/desc>/, "")) : no(new Error(path)); };
  s.onerror = () => { s.remove(); no(new Error(path)); };
  document.head.append(s);
}).catch(e => { delete files[path]; throw e; }));
const viewFile = view => `assets/silhouettes/${view.id}.svg`;

/** Crop a drawing and work out its scale. */
function crop(svg, box) {
  svg.setAttribute("viewBox", box.join(" "));
  svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
  const r = svg.getBoundingClientRect();
  return Math.max(r.width / box[2], r.height / box[3]) || 1;       // screen pixels per drawing unit
}

/** Distance as engravers did it: the further off, the finer the ruling. Each layer
 *  is paper first (to hide what's behind), then lines, then an inked skyline. */
function rule(svg, scale, layers) {
  svg.querySelectorAll(".back, .crest, defs").forEach(n => n.remove());
  const defs = svg.insertBefore(document.createElementNS(NS, "defs"), svg.firstChild);
  for (const [cls, gap, weight] of layers) {
    const path = svg.querySelector("." + cls);
    if (!path) continue;
    const id = `rule-${++ids}`, g = gap / scale;
    defs.insertAdjacentHTML("beforeend", `<pattern id="${id}" width="${g}" height="${g}" patternUnits="userSpaceOnUse"><path d="M0 ${g / 2}H${g}" stroke="#191a17" stroke-width="${weight / scale}"/></pattern>`);
    const back = path.cloneNode(), crest = path.cloneNode();
    back.setAttribute("class", "back"); back.removeAttribute("fill");
    crest.setAttribute("class", "crest"); crest.removeAttribute("fill");
    crest.setAttribute("d", path.getAttribute("d").split("V")[0]);       // the skyline only, not the sides
    path.before(back); path.after(crest);
    path.style.fill = `url(#${id})`;
  }
}

/** Ticks every 2 degrees, figures every 10, and compass points where they fall. */
function bearings(svg, from, degrees) {
  const w = svg.getBoundingClientRect().width, x = b => (b - from) / degrees * w;
  let ticks = "", text = "";
  for (let b = Math.ceil(from / 2) * 2; b <= from + degrees; b += 2) {
    const ten = b % 10 === 0;
    ticks += `M${x(b).toFixed(1)} 0v${ten ? 9 : 4}`;
    const at = x(b);
    if (ten && at > 16 && at < w - 16) text += `<text x="${at.toFixed(1)}" y="23">${(b + 360) % 360}\u00B0</text>`;
  }
  svg.innerHTML = `<path d="M0 .5H${w}${ticks}"/>${text}`;
}

/* ---- the skyline ---- */

/** The hill's outline from where you're standing. */
async function drawSkyline(box, view, hill) {
  const scene = box.querySelector(".scene");
  box.dataset.view = view.id;
  scene.textContent = "";
  let art;
  try { art = await load(viewFile(view)); } catch {
    if (box.dataset.view === view.id) scene.innerHTML = `<p class="lost">That hill’s lost in cloud. Check your connection and reload.</p>`;
    return;
  }
  if (box.dataset.view !== view.id) return;      // moved on while it loaded
  scene.innerHTML = art;
  scene.firstElementChild.setAttribute("role", "img");
  setSkyline(box, view, hill);
}

/** Everything that depends on size. Runs again on resize and on the reveal, when `box` is known. */
function setSkyline(box, view, hill) {
  const svg = box.querySelector(".scene > svg");
  if (!svg || !box.clientWidth) return;
  const known = box.classList.contains("known"), [l, r] = wide.matches ? [0, 1000] : view.crop, top = Math.max(180, view.pin[1] - 130), floor = 512;
  const s = crop(svg, [l, top, r - l, floor - top]);
  svg.setAttribute("aria-label", known ? `${hill.name}, with its contour lines drawn on` : "The outline of a hill");
  rule(svg, s, [["far", 4.5, .55], ["mid", 3, .8]]);
  svg.querySelector(".heights")?.setAttribute("style", `font-size:${13 / s}px;stroke-width:${5 / s}px`);
  svg.querySelectorAll(".heights text").forEach(t => {           // no room for one that lands on the bearing scale
    t.style.display = t.transform.baseVal[0].matrix.f > floor - 10 / s ? "none" : "";
  });
  const edge = box.getBoundingClientRect(), m = svg.getScreenCTM();
  const at = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x - edge.left, p.y - edge.top]; };
  const deg = v => view.bearing + (v / 1000 - .5) * view.fov, x0 = (0 - at(0, 0)[0]) / s, x1 = x0 + edge.width / s;
  bearings(box.querySelector(".bearings"), deg(x0), deg(x1) - deg(x0));

  box.querySelectorAll(".other").forEach(n => n.remove());
  if (!known) return;
  const taken = [];
  for (const [name, x, y] of [[hill.name, ...view.pin], ...view.also]) {
    const tag = Object.assign(document.createElement("span"), { className: "other", textContent: name });
    const [px, py] = at(x, y);
    box.append(tag);
    const half = tag.offsetWidth / 2;
    tag.style.left = `${Math.min(Math.max(px, half + 8), edge.width - half - 8)}px`; tag.style.top = `${py}px`;
    const q = tag.getBoundingClientRect();
    if (px < 8 || px > edge.width - 8 || taken.some(t => q.left < t.right + 6 && q.right > t.left - 6 && q.top < t.bottom && q.bottom > t.top)) tag.remove();
    else taken.push(q);
  }
}

/** For the homepage of a browser that can't do 3D: one sweep of country. */
async function drawPanorama(box) {
  try { box.innerHTML = await load("assets/panorama.svg"); } catch { return; }
  const svg = box.firstElementChild;
  crop(svg, wide.matches ? [1300, 240, 700, 190] : [1452, 240, 360, 190]);
  svg.setAttribute("aria-hidden", "true");
}

/* ---- a small one, for the results ---- */
function shrink(svg, view, missed) {
  const [l, r] = view.crop;
  svg.classList.add("view");
  svg.setAttribute("aria-hidden", "true");
  const s = crop(svg, [l, 215, r - l, 272]);
  if (missed) rule(svg, s, [["hill", 3.2, .8]]);
}

Object.assign(Hills, { load, viewFile, drawSkyline, setSkyline, drawPanorama, shrink });
})();
