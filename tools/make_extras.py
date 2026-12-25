"""The relief map behind the easiest level, and the two outlines on "How it's made".

    python3 tools/make_extras.py

Run it after adding LiDAR squares.
"""
import json, os, numpy as np, cv2
from scipy.ndimage import gaussian_filter
import terrain
from terrain import height, gridref, panorama
from make_silhouettes import nudge, simplify, path, VX, HERE

ASSETS = os.path.join(HERE, "..", "assets")
WEST, SOUTH, SPAN, CELL = 291, 248, 108, 120       # km, km, km, m. js/map.js has the first three too

def relief():
    n = SPAN * 1000 // CELL; g = (np.arange(n) + .5) * CELL
    E, N = np.meshgrid(WEST * 1000 + g, SOUTH * 1000 + g[::-1])
    z = gaussian_filter(height(E, N, "soft"), 1.2)
    gy, gx = np.gradient(z, CELL); gy = -gy                                    # lit from the north-west, as maps are
    s = 5; lit = (gx * s * .55 - gy * s * .55 + .63) / np.sqrt((gx * s) ** 2 + (gy * s) ** 2 + 1)
    t = np.clip((lit - .1) / .9, 0, 1)[..., None]
    paper, ink = np.array([242, 238, 225.]), np.array([112, 116, 88.])
    rgb = ink + (paper - ink) * np.clip(t * 1.35, 0, 1)
    cv2.imwrite(f"{ASSETS}/relief.webp", rgb[..., ::-1].astype("u1"), [cv2.IMWRITE_WEBP_QUALITY, 62])

def before_and_after():
    """The Stiperstones from Shelve, from both surveys, at the same scale."""
    v = next(v for v in json.load(open(f"{HERE}/views.json")) if v["id"] == "stiperstones-shelve")
    e, n = nudge(*gridref(v["eye"])); ax, ay = gridref(v["aim"]); b = np.degrees(np.arctan2(ax - e, ay - n)); fov = 26
    eye = float(height(np.array([e]), np.array([n]))[0]); k = 1000 / np.radians(fov) * VX; keep = terrain.L
    for name, lidar in (("coarse", None), ("fine", keep)):
        terrain.L = lidar
        az, d, ang = panorama((e, n), b, fov, cols=1001, near=300, step=4, far=6000)
        sky = ang.max(1)
        y = 260 - (sky - np.percentile(sky, 2)) * k
        p = simplify(np.column_stack([np.linspace(0, 1000, 1001), y]), .3)
        open(f"{ASSETS}/{name}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 165 1000 125"><path fill="#191a17" d="{path(p)}V290H0Z"/></svg>')
        print(name, len(p), "points, top", round(float(y.min())))
    terrain.L = keep

if __name__ == "__main__": relief(); before_and_after()
