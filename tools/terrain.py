"""Terrain helpers: load SRTM-format .hgt tiles and trace what you can see from a point.

Everywhere is covered by a ~90 m grid. Where there are Environment Agency 2 m LiDAR
squares (any *DTM_2m.tif under LIDAR_DIR) those are used instead, tors and all.
Trees, buildings and masts are in neither.
"""
import numpy as np, os
from pyproj import Transformer
from scipy.ndimage import map_coordinates, spline_filter

TILES = os.environ.get("HGT_DIR", "/home/claude/dem/wm")
N = 1201
to_ll = Transformer.from_crs(27700, 4326, always_xy=True)
to_en = Transformer.from_crs(4326, 27700, always_xy=True)

LAT0, LAT1, LON0, LON1 = 52, 54, -4, -1      # tiles we need
def _load():
    rows = []
    for lat in range(LAT1 - 1, LAT0 - 1, -1):
        row = [np.fromfile(f"{TILES}/N{lat}W{-lon:03d}.hgt", ">i2").reshape(N, N)[:-1, :-1]
               for lon in range(LON0, LON1)]
        rows.append(np.hstack(row))
    z = np.vstack(rows).astype("f4")
    z[z < -100] = 0
    return z
RAW = _load()
Z = spline_filter(RAW, order=3)

def coarse(e, n):
    """Height from the 90 m survey, which covers everywhere."""
    lon, lat = to_ll.transform(e, n)
    r = (LAT1 - np.asarray(lat)) * (N - 1)
    c = (np.asarray(lon) - LON0) * (N - 1)
    return map_coordinates(Z, [np.atleast_1d(r), np.atleast_1d(c)], order=3, prefilter=False).reshape(np.shape(r))

def save(path, text):
    """Write a drawing or model where the site can load it: assets/x/y.svg becomes assets/x/y.js, which hands itself to put()."""
    site = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    key = os.path.relpath(path, site).replace(os.sep, "/")
    open(os.path.splitext(path)[0] + ".js", "w").write(f"put({key!r}, `{text}`);\n".replace("put('", 'put("').replace("', `", '", `'))

# ---- Environment Agency LiDAR, 2 m, wherever we have the squares ----
LIDAR = os.environ.get("LIDAR_DIR", "/home/claude/lidar")
CELL = 2.0

def _lidar():
    """Where the 5 km squares are, and how far to trust them (0 to 1). Each square is kept on disk in
    three grains with a one-cell overlap, and only opened when something needs it."""
    import glob, cv2, rasterio
    from scipy.ndimage import distance_transform_edt
    files = {}
    for f in glob.glob(f"{LIDAR}/**/*DTM_2m.tif", recursive=True):
        with rasterio.open(f) as d: files[int(d.bounds.left) // 5000, int(d.bounds.bottom) // 5000] = f
    if not files: return None
    cache = os.path.join(LIDAR, "cache"); os.makedirs(cache, exist_ok=True)
    e0 = min(e for e, _ in files); n0 = min(n for _, n in files); e1 = max(e for e, _ in files) + 1; n1 = max(n for _, n in files) + 1
    have = np.zeros(((n1 - n0) * 250, (e1 - e0) * 250), bool)               # 20 m cells
    read = lambda key: rasterio.open(files[key]).read(1).astype("f4")
    for (e, n), f in files.items():
        z = read((e, n)); r = (n1 - n - 1) * 250; c = (e - e0) * 250
        have[r:r + 250, c:c + 250] = z[5::10, 5::10] > -50
        around = "".join("1" if (e + i, n + j) in files else "0" for i in (-1, 0, 1) for j in (-1, 0, 1))
        if os.path.exists(f"{cache}/{e}-{n}-{around}-soft.npy"): continue
        P = 40; z[z < -50] = np.nan; big = np.full((2500 + 2 * P,) * 2, np.nan, "f4"); big[P:-P, P:-P] = z
        for i in (-1, 0, 1):                                                 # a strip of each neighbour, so blurs match across the join
            for j in (-1, 0, 1):
                if (i or j) and (e + i, n + j) in files:
                    q = read((e + i, n + j)); q[q < -50] = np.nan
                    col = {-1: (slice(0, P), slice(-P, None)), 0: (slice(P, -P), slice(None)), 1: (slice(-P, None), slice(0, P))}[i]
                    row = {1: (slice(0, P), slice(-P, None)), 0: (slice(P, -P), slice(None)), -1: (slice(-P, None), slice(0, P))}[j]
                    big[row[0], col[0]] = q[row[1], col[1]]
        gaps = ~np.isfinite(big)
        if gaps.any(): big = big[tuple(distance_transform_edt(gaps, return_distances=False, return_indices=True))]
        for grain, sigma in (("fine", 0), ("mild", 2), ("soft", 9)):
            g = cv2.GaussianBlur(big, (0, 0), sigma) if sigma else big
            np.save(f"{cache}/{e}-{n}-{around}-{grain}.npy", g[P - 1:1 - P, P - 1:1 - P])
    trust = np.clip(distance_transform_edt(np.pad(have, 1))[1:-1, 1:-1] * 20 / 200, 0, 1).astype("f4")   # ease out over the last 200 m
    names = {(e, n): f"{cache}/{e}-{n}-" + "".join("1" if (e + i, n + j) in files else "0" for i in (-1, 0, 1) for j in (-1, 0, 1)) for e, n in files}
    return dict(e0=e0 * 5000, n1=n1 * 5000, trust=trust, names=names)
L = _lidar()

def _pick(grid, e, n, cell):
    r = (L["n1"] - n) / cell - .5; c = (e - L["e0"]) / cell - .5
    return map_coordinates(grid, [r.ravel(), c.ravel()], order=1, mode="constant", cval=0).reshape(e.shape)

_open = {}
def _ground(grain, e, n):
    """Heights from whichever squares these points fall in. Zero where there's no square."""
    out = np.zeros(e.size); x, y = e.ravel(), n.ravel(); te, tn = (x // 5000).astype(int), (y // 5000).astype(int)
    for key, name in L["names"].items():
        at = (te == key[0]) & (tn == key[1])
        if not at.any(): continue
        if (name, grain) not in _open: _open[name, grain] = np.load(f"{name}-{grain}.npy", mmap_mode="r")
        z = _open[name, grain]; r = (key[1] * 5000 + 5000 - y[at]) / CELL + .5; c = (x[at] - key[0] * 5000) / CELL + .5
        i, j = np.floor(r).astype(int), np.floor(c).astype(int); i, j = np.clip(i, 0, 2500), np.clip(j, 0, 2500); s, t = r - i, c - j
        out[at] = (z[i, j] * (1 - t) + z[i, j + 1] * t) * (1 - s) + (z[i + 1, j] * (1 - t) + z[i + 1, j + 1] * t) * s
    return out.reshape(e.shape)

def lidar_share(e, n):
    """How much of this ground the LiDAR covers, 0 to 1."""
    return 0. if L is None else float((_pick(L["trust"], e, n, 20.) > .5).mean())

def height(e, n, grain="fine"):
    """Terrain height in metres at British National Grid easting/northing.
    LiDAR if we have it, eased into the coarse survey where it stops. `grain` is
    fine (as surveyed), mild (for models) or soft (for contours, so walls don't kink them)."""
    e, n = np.broadcast_arrays(np.asarray(e, "f8"), np.asarray(n, "f8"))
    z = coarse(e, n)
    if L is None: return z
    w = _pick(L["trust"], np.atleast_1d(e), np.atleast_1d(n), 20.).reshape(e.shape)
    if not (w > 0).any(): return z
    f = _ground(grain, np.atleast_1d(e), np.atleast_1d(n)).reshape(e.shape)
    return z * (1 - w) + f * w

def gridref(ref):
    """'SO 477 953' -> (347700, 295300)"""
    sq = {"SJ": (3, 3), "SO": (3, 2), "SN": (2, 2), "SH": (2, 3), "SP": (4, 2), "SK": (4, 3)}[ref[:2]]
    d = ref[2:].replace(" ", ""); h = len(d) // 2; k = 10 ** (5 - h)
    return sq[0] * 100000 + int(d[:h]) * k, sq[1] * 100000 + int(d[h:]) * k

R_EFF = 6371000 / (1 - 0.13)   # earth radius with standard refraction

def panorama(eye, bearing, fov, cols=700, near=150, far=26000, step=30, eye_h=2.0):
    """Angles (radians) to the terrain along each ray. Returns az, dist, ang[col, dist]."""
    e0, n0 = eye
    az = np.radians(bearing + np.linspace(-fov / 2, fov / 2, cols))
    d = np.arange(near, far, step, dtype="f8")
    E = e0 + np.sin(az)[:, None] * d; Nn = n0 + np.cos(az)[:, None] * d
    h = height(E, Nn) - d ** 2 / (2 * R_EFF)
    h0 = float(height(np.array([e0]), np.array([n0]))[0]) + eye_h
    return az, d, np.arctan2(h - h0, d)
