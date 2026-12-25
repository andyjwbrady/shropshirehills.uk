(() => {
"use strict";
const { eastNorth } = Hills;
// The little relief map on the easiest level: four hills, some towns, and the village in the clue.

const WEST = 291, SOUTH = 248, SPAN = 108;          // what assets/relief.webp covers, in km. Set in tools/make_extras.py
const TOWNS = [["Shrewsbury", "SJ 491 125"], ["Ludlow", "SO 512 746"], ["Church Stretton", "SO 453 936"], ["Telford", "SJ 699 084"], ["Bishop’s Castle", "SO 323 887"],
  ["Welshpool", "SJ 225 075"], ["Much Wenlock", "SO 624 998"], ["Bridgnorth", "SO 716 930"], ["Craven Arms", "SO 433 827"], ["Wem", "SJ 511 289"], ["Clun", "SO 301 808"]];

/** `hills` are {name, ref}. Give `found` (one of them) to draw the line from the village to it. */
function drawMap(box, view, hills, found) {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w) return;
  const place = view.place.split(",")[0], eye = eastNorth(view.at), at = hills.map(x => eastNorth(x.ref)), all = [eye, ...at];
  const mid = i => (Math.min(...all.map(p => p[i])) + Math.max(...all.map(p => p[i]))) / 2;
  const span = i => Math.max(...all.map(p => p[i])) - Math.min(...all.map(p => p[i]));
  const closest = Math.min((w - 110) / span(0), (h - 80) / span(1), w / 26);          // pixels to the km
  const within = (v, lo, size) => Math.min(Math.max(v, lo + size / 2), lo + SPAN - size / 2);
  const pen = document.createElement("canvas").getContext("2d");
  const names = [place, ...hills.map(x => x.name)];

  /** Everywhere a label could go round a point, best first. */
  const spotsFor = (text, x, y, size) => {
    pen.font = `600 ${size}px Cabin, sans-serif`;
    const l = pen.measureText(text).width, up = size * .46;
    return [[x + 11, y], [x - 11 - l, y], [x - l / 2, y - 18], [x - l / 2, y + 17], [x + 7, y - 14], [x + 7, y + 14], [x - 7 - l, y - 14], [x - 7 - l, y + 14],
      [x - l * .25, y - 18], [x - l * .75, y - 18], [x - l * .25, y + 17], [x - l * .75, y + 17]]
      .map(([a, b]) => ({ x: a, y: b + size * .32, box: [a - 2, b - up, a + l + 2, b + up] }));
  };
  const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const inside = b => b[0] > 2 && b[1] > 2 && b[2] < w - 2 && b[3] < h - 2;

  /** Set the map at one zoom and find somewhere for all five names, trying each everywhere it could go. */
  function layout(zoom, size) {
    const k = Math.max(w / SPAN, zoom), cx = within(mid(0), WEST, w / k), cy = within(mid(1), SOUTH, h / k);
    const X = e => w / 2 + (e - cx) * k, Y = n => h / 2 - (n - cy) * k;
    const marks = all.map(([e, n]) => [X(e) - 7, Y(n) - 7, X(e) + 7, Y(n) + 6]), taken = [[w - 22 - k * (k * 10 < 70 ? 10 : 5), h - 27, w, h]];
    const clear = b => inside(b) && ![...taken, ...marks].some(t => hits(b, t));
    const spots = names.map((t, i) => spotsFor(t, X(all[i][0]), Y(all[i][1]), size));
    const settle = i => {
      if (i === names.length) return [];
      for (const spot of spots[i]) {
        if (!clear(spot.box)) continue;
        taken.push(spot.box);
        const rest = settle(i + 1);
        if (rest) return [spot, ...rest];
        taken.pop();
      }
      return null;
    };
    return { k, X, Y, size, marks, taken, clear, spots, chosen: settle(0) };
  }
  let map;
  for (const [zoom, size] of [[1, 15], [.88, 15], [.76, 15], [.88, 14], [.76, 14], [.64, 14]]) if ((map = layout(closest * zoom, size)).chosen) break;
  const { k, X, Y, size, marks, taken, clear, spots } = map;
  const chosen = map.chosen || spots.map(s => { const spot = s.find(({ box }) => clear(box)) || s.find(({ box }) => inside(box)) || s[2]; taken.push(spot.box); return spot; });
  const write = (text, spot, size) => `<text x="${spot.x.toFixed(1)}" y="${spot.y.toFixed(1)}" font-size="${size}">${text}</text>`;
  const [ex, ey] = [X(eye[0]), Y(eye[1])];
  let out = `<g class="you"><circle cx="${ex}" cy="${ey}" r="5"/>${write(place, chosen[0], size)}</g>`;
  hills.forEach((hill, i) => {
    const x = X(at[i][0]), y = Y(at[i][1]);
    out += `<g class="${hill === found ? "found" : "top"}"><path d="M${x} ${y - 8}l8 13.5h-16z"/><circle cx="${x}" cy="${y + .5}" r="1.5"/>${write(hill.name, chosen[i + 1], size)}</g>`;
  });
  for (const [name, ref] of TOWNS) {
    const [e, n] = eastNorth(ref), x = X(e), y = Y(n);
    if (name === place || x < 4 || x > w - 4 || y < 4 || y > h - 4) continue;
    if (marks.some(m => x > m[0] - 3 && x < m[2] + 3 && y > m[1] - 3 && y < m[3] + 3)) continue;
    if (taken.some(t => x > t[0] - 3 && x < t[2] + 3 && y > t[1] - 3 && y < t[3] + 3)) continue;
    const spot = spotsFor(name, x, y, 13).slice(0, 4).find(({ box }) => clear(box));
    if (!spot) continue;
    taken.push(spot.box);
    out += `<g class="town"><circle cx="${x}" cy="${y}" r="2.2"/>${write(name, spot, 13)}</g>`;
  }
  const line = found ? `<path class="sight" d="M${ex} ${ey}L${X(eastNorth(found.ref)[0])} ${Y(eastNorth(found.ref)[1])}"/>` : "";
  const step = k * 10 < 70 ? 10 : 5, bar = k * step;
  const say = hills.map((x, i) => { const [de, dn] = [at[i][0] - eye[0], at[i][1] - eye[1]]; return `${x.name}, ${Math.abs(Math.round(de))} km ${de < 0 ? "west" : "east"} and ${Math.abs(Math.round(dn))} km ${dn < 0 ? "south" : "north"}`; }).join("; ");
  box.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="A map, north at the top. From ${place}: ${say}.">`
    + `<image href="assets/relief.webp" x="${X(WEST)}" y="${Y(SOUTH + SPAN)}" width="${SPAN * k}" height="${SPAN * k}" preserveAspectRatio="none"/>${line}${out}`
    + `<g class="scale"><path d="M${w - 12 - bar} ${h - 14}v5h${bar}v-5"/><text x="${w - 12 - bar / 2}" y="${h - 13}" text-anchor="middle" font-size="13">${step} km</text></g></svg>`;
}

Object.assign(Hills, { TOWNS, drawMap });
})();
