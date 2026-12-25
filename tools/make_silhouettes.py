"""Trace every view in views.json from terrain data and write one SVG each.

    python3 tools/make_silhouettes.py

Nothing is drawn by hand. For each view we stand at a real grid reference, look
along the real bearing and record what the ground does. Rules, same for all:
  - vertical scale is stretched by VX, as old panoramas did
  - the first 300 m of foreground is ignored (hedges, sheds, your own feet)
  - ground well behind the hill goes on two more layers, 'mid' and 'far'
"""
import json, os, re, numpy as np, contourpy
from terrain import panorama, height, gridref, lidar_share, save, R_EFF

W, H, GROUND, VX = 1000, 600, 470, 2.5
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "silhouettes")

def nudge(e, n, r=200):
    """Step up to the best ground within a couple of hundred metres, as you would."""
    x = np.arange(-r, r + 1, 50.0)
    X, Y = np.meshgrid(e + x, n + x); z = height(X, Y)
    i = np.unravel_index(z.argmax(), z.shape)
    return float(X[i]), float(Y[i])

def simplify(p, tol):
    """Ramer-Douglas-Peucker."""
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        v = p[b] - p[a]; L = np.hypot(*v); q = p[a + 1:b] - p[a]
        dist = np.hypot(*q.T) if L == 0 else abs(v[0] * q[:, 1] - v[1] * q[:, 0]) / L
        i = int(dist.argmax())
        if dist[i] > tol: keep[a + 1 + i] = True; stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]

def path(p): return "M" + "L".join(f"{x:.1f} {y:.1f}".replace(".0 ", " ").removesuffix(".0") for x, y in p)
def shape(x, y, tol=.3): return path(simplify(np.column_stack([x, y]), tol)) + f"V{H}H0Z"

def compass(b):
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][round(b / 45) % 8]

def ref6(e, n):
    sq = {(3, 3): "SJ", (3, 2): "SO"}[int(e // 1e5), int(n // 1e5)]
    return f"{sq} {int(e % 1e5) // 100:03d} {int(n % 1e5) // 100:03d}"

def known_hills():
    """Every hill named in data/hills.js, so a view can say what else is in it."""
    js = open(os.path.join(HERE, "..", "data", "hills.js")).read()
    return re.findall(r'name: "([^"]+)".*?ref: "([^"]+)"', js, re.S) + re.findall(r'\["([^"]+)", "(S[JO] \d+ \d+)"\]', js)

def in_view(eye, bearing, fov, sky, reach=25000):
    """(name, column, distance) for each known hill whose top shows on the skyline."""
    e, n = eye; h0 = float(height(e, n)) + 2; out = []
    for name, ref in known_hills():
        he, hn = gridref(ref); D = np.hypot(he - e, hn - n)
        q = (np.degrees(np.arctan2(he - e, hn - n)) - bearing + 180) % 360 - 180
        if abs(q) > fov / 2 or D > reach: continue
        g = np.arange(-150, 151, 50.); X, Y = np.meshgrid(he + g, hn + g)
        a = np.arctan2(height(X, Y).max() - D * D / (2 * R_EFF) - h0, D)
        c = int((q / fov + .5) * (len(sky) - 1)); lo = max(0, c - 8); hi = min(len(sky), c + 9)
        if a > sky[lo:hi].max() - .005: out.append((name, lo + int(sky[lo:hi].argmax()), D))
    return out

def render(v):
    ex, ny = nudge(*gridref(v["eye"]), v.get("nudge", 200)); ax, ay = gridref(v["aim"])
    bearing = np.degrees(np.arctan2(ax - ex, ay - ny)) % 360
    D = np.hypot(ax - ex, ay - ny)
    az, d, ang = panorama((ex, ny), bearing, v["fov"], cols=W // 2 + 1, near=300, step=6, far=30000)
    x = np.linspace(0, W, len(az)); k = W / np.radians(v["fov"]) * VX
    is_near = d < D + v["back"]
    near = ang[:, is_near]; sky = near.max(1); full = ang.max(1)
    base = np.percentile(sky, 4)
    Y = lambda a: GROUND - (a - base) * k

    # height of the visible ground behind every pixel -> contour lines in perspective
    rows = np.arange(0, H + 1, 2.0); theta = base + (GROUND - rows) / k
    E = ex + np.sin(az)[:, None] * d[is_near]; Nn = ny + np.cos(az)[:, None] * d[is_near]
    Zs = height(E, Nn, 'soft')
    dd = d[is_near]; near = np.arctan2(Zs - dd ** 2 / (2 * R_EFF) - float(height(ex, ny)) - 2, dd)   # contours on the smoothed ground
    cum = np.maximum.accumulate(near, axis=1)
    elev = np.full((len(rows), len(az)), np.nan); dist = elev.copy()
    dn = d[is_near]
    for c in range(len(az)):
        i = np.searchsorted(cum[c], theta); ok = (i < len(dn)) & (i > 0); i = i[ok]
        # slide between the two samples either side, unless there's a hidden dip between them
        g = near[c, i] - near[c, i - 1]
        f = np.where((near[c, i - 1] >= cum[c, i - 1] - 1e-12) & (g > 0), (theta[ok] - near[c, i - 1]) / np.maximum(g, 1e-12), 1)
        elev[ok, c] = Zs[c, i - 1] + f * (Zs[c, i] - Zs[c, i - 1]); dist[ok, c] = dn[i - 1] + f * (dn[i] - dn[i - 1])
    jump = np.zeros_like(elev, bool); lg = np.log(dist)
    jv = abs(np.diff(lg, axis=0)) > .06; jump[1:] |= jv; jump[:-1] |= jv
    fg = dist < v.get('fg', .55) * D                      # leave the foreground solid black
    elev[jump | fg] = np.nan
    gen = contourpy.contour_generator(x, rows, np.ma.masked_invalid(elev))
    thin, thick, marks = [], [], {}
    for lv in range(20, 560, 20):
        for l in gen.lines(lv):
            if np.hypot(*np.diff(l, axis=0).T).sum() > 40:
                (thick if lv % 100 == 0 else thin).append(path(simplify(l, .45)))
                if lv % 100 == 0 and np.ptp(l[:, 0]) > 200 and np.ptp(l[:, 0]) > marks.get(lv, (0,))[0]:
                    if l[0, 0] > l[-1, 0]: l = l[::-1]
                    i = int(len(l) * .36); a, b = l[max(0, i - 12)], l[min(len(l) - 1, i + 12)]
                    marks[lv] = (np.ptp(l[:, 0]), *l[i], np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0])))
    # ridgelines: where the ground drops out of sight in front of something further off
    ridge = []
    pad = np.where(np.isfinite(lg), lg, 99.)
    r = np.zeros_like(elev); r[:-1] = (pad[:-1] - pad[1:] > .06) & (pad[:-1] < 50) & (dist[:-1] > .7 * D)
    ys, xs = np.nonzero(r); order = np.lexsort((ys, xs)); live = []
    for j in order:
        px, py = x[xs[j]], rows[ys[j]] + 1
        best = min((t for t in live if 0 < px - t[-1][0] <= 6 and abs(t[-1][1] - py) < 9), key=lambda t: abs(t[-1][1] - py), default=None)
        if best is not None: best.append((px, py))
        else: live.append([(px, py)])
    def smooth(t):
        t = np.array(t); w = 13; y = np.pad(t[:, 1], w // 2, mode="edge")
        t[:, 1] = np.convolve(y, np.ones(w) / w, "valid"); return t
    ridge = [path(simplify(smooth(t), .4)) for t in live if t[-1][0] - t[0][0] > 90]

    # the summit: highest visible bit of skyline near where we aimed, or the given summit
    sx, sy = gridref(v.get("summit") or v["aim"])
    sb = (np.degrees(np.arctan2(sx - ex, sy - ny)) - bearing + 180) % 360 - 180
    sc = int(np.clip((sb / v["fov"] + .5) * (len(az) - 1), 0, len(az) - 1))
    lo, hi = max(0, sc - 22), min(len(az), sc + 23); top = lo + int(sky[lo:hi].argmax())

    if v.get("summit", 1) is None: top = int(sky.argmax())      # true top out of sight: point at the highest bit you can see

    crest = d[is_near][ang[:, is_near].argmax(1)]                     # how far off the skyline is, in each direction
    laser = round(100 * lidar_share(ex + np.sin(az) * crest, ny + np.cos(az) * crest))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
           f'<desc>{v["hill"]}: seen from {ref6(ex, ny)}, near {v["place"]}, looking {compass(bearing)} ({bearing:.0f} degrees), '
           f'{D/1000:.1f} km away. Traced from {f"{laser}% 2 m LiDAR, the rest a 90 m terrain model"}, vertical scale x{VX:g}.</desc>')
    mid = ang[:, d < D + v["back"] + 6000].max(1)
    if ((full - mid) * k > 1).any(): svg += f'<path class="far" fill="#d5d1c1" d="{shape(x, Y(full))}"/>'
    if ((mid - sky) * k > 1).any(): svg += f'<path class="mid" fill="#b9b5a6" d="{shape(x, Y(mid))}"/>'
    svg += (f'<path class="hill" fill="#191a17" d="{shape(x, Y(sky))}"/>'
            f'<g class="lines" fill="none" stroke="#f3efe3" stroke-linejoin="round" stroke-linecap="round">'
            f'<path stroke-width="1" d="{"".join(thin)}"/><path stroke-width="2" d="{"".join(thick)}"/>'
            f'<path stroke-width="2.4" d="{"".join(ridge)}"/></g><g class="heights">'
            + "".join(f'<text transform="translate({px:.0f} {py:.0f}) rotate({t:.0f})">{lv}</text>' for lv, (_, px, py, t) in marks.items())
            + '</g></svg>')
    save(f'{OUT}/{v["id"]}.svg', svg)
    return dict(id=v["id"], hill=v["hill"], place=v["place"], eye=ref6(ex, ny), at=v["at"], laser=laser, looking=compass(bearing),
                bearing=round(float(bearing), 1), fov=v["fov"], km=round(D / 1000, 1), summit=None if v.get("summit", 1) is None else [round(float(x[top])), round(float(Y(sky[top])))], crop=v["crop"],
                pin=[round(float(x[top])), round(float(Y(sky[top])))],
                also=[[n, round(float(x[c])), round(float(Y(full[c])))] for n, c, dd in in_view((ex, ny), bearing, v["fov"], full)
                      if dd > D + v["back"]])

def render_panorama(p):
    """The homepage view: one wide sweep in four distances."""
    WP = 2400; e, n = nudge(*gridref(p["eye"]), p["nudge"]); k = WP / np.radians(p["fov"]) * p["stretch"]
    az, d, ang = panorama((e, n), p["bearing"], p["fov"], cols=1201, near=400, step=20, far=30000)
    x = np.linspace(0, WP, len(az)); full = ang.max(1); base = np.percentile(full, 3); Y = lambda a: 400 - (a - base) * k
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WP} 500"><desc>From {ref6(e, n)}, vertical scale x{p["stretch"]}</desc>'
    for cls, lim, tint in (("d4", 1e6, "#d5d1c1"), ("d3", 14000, "#b9b5a6"), ("d2", 8500, "#5a5a50"), ("d1", 5200, "#191a17")):
        svg += f'<path class="{cls}" fill="{tint}" d="{path(simplify(np.column_stack([x, Y(ang[:, d < lim].max(1))]), .3))}V500H0Z"/>'
    save(os.path.join(OUT, "..", "panorama.svg"), svg + "</svg>")
    return dict(eye=ref6(e, n), place=p["place"], bearing=p["bearing"], fov=p["fov"], stretch=p["stretch"],
                peaks=[[nm, round(float(x[c])), round(float(Y(full[c])))] for nm, c, _ in in_view((e, n), p["bearing"], p["fov"], full)])

if __name__ == "__main__":
    views = [render(v) for v in json.load(open(f"{HERE}/views.json"))]
    with open(f"{HERE}/../data/views.js", "w") as f:
        f.write("// Generated by tools/make_silhouettes.py from tools/views.json. Edit that, not this.\n"
                "// `eye` is where you stand, `at` is the village it's named after, `laser` is how much of the hill's outline came from LiDAR, per cent.\n// `summit` is the true top, `pin` where the label points (they differ when the\n// top is out of sight) and `crop` the left/right edges on a phone,\n// both in the drawing's own 1000 x 600 units.\n(() => {\nconst VIEWS = [\n")
        f.writelines("  " + json.dumps(v) + ",\n" for v in views); f.write("];\n\n// The homepage view. Peaks are [name, x, y] in a 2400 x 500 drawing.\n"
                "const PANORAMA = " + json.dumps(render_panorama(json.load(open(f"{HERE}/panorama.json")))) + ";\n\nObject.assign(Hills, { VIEWS, PANORAMA });\n})();\n")
