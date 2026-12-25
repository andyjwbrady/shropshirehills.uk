"""Cut a round block of land for each hill, for the model you can spin.

    python3 tools/make_models.py

Heights are in decimetres on a square grid, row by row from the south-west. Hills wholly
covered by LiDAR get a finer grid, saved as the step from each height to the next.
The summit is in the middle, so the hill turns on its own top."""
import json, os, re, numpy as np
from scipy.ndimage import gaussian_filter
from terrain import height, gridref, lidar_share, save
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "assets", "models")
# metres from the summit to the rim: enough to hold the whole hill, little enough to leave its neighbours out
RADIUS = {"wrekin": 2100, "brown-clee": 3600, "titterstone": 3300, "caradoc": 1650, "long-mynd": 5000, "lawley": 1500,
          "hope-bowdler": 1450, "corndon": 1900, "ragleth": 1250, "earls-hill": 1100, "breiddens": 2900, "ercall": 1100,
          "haughmond": 1250, "grinshill": 1200, "heath-mynd": 1400, "black-rhadley": 1100, "bury-ditches": 1400, "callow": 1700, "wart": 1100, "stiperstones": 1650,
          "helmeth": 1000, "stapeley": 1400, "norbury": 990, "hopesay": 1000, "nipstone": 640}
SIZE = {"stiperstones": 385, "long-mynd": 385, "brown-clee": 385, "titterstone": 385}      # points across: tors and ten-kilometre hills want more than 261
TORS = {"stiperstones", "nipstone"}
AIM = {"breiddens": "SJ 294 134"}      # a cluster, so turn it about its middle

if __name__ == "__main__":
    js = open(os.path.join(HERE, "..", "data", "hills.js")).read()
    for hid, ref in re.findall(r'id: "([^"]+)".*?ref: "([^"]+)"', js, re.S):
        e, n = gridref(AIM.get(hid, ref)); R = RADIUS.get(hid, 2000)
        if hid not in AIM:
            g = np.arange(-120, 121, 20.); X, Y = np.meshgrid(e + g, n + g); z = height(X, Y)
            i = np.unravel_index(z.argmax(), z.shape); e, n = X[i], Y[i]
        g = np.linspace(-.8 * R, .8 * R, 60); X, Y = np.meshgrid(e + g, n + g)      # the block the site cuts: CUT in js/model.js
        if lidar_share(X, Y) > .95:
            size = SIZE.get(hid, 261); g = np.linspace(-R, R, size); X, Y = np.meshgrid(e + g, n + g)
            z = height(X, Y, "soft" if R > 4000 else "mild")
            if hid in TORS:                                        # keep the tops of the tors, which are thinner than the grid
                z = np.max([z] + [height(X + i, Y + j) for i in (-3, 0, 3) for j in (-3, 0, 3)], axis=0)
            h = np.round(z * 10).astype(int).ravel()
            save(f"{OUT}/{hid}.json", json.dumps({"radius": R, "size": size, "fine": True, "steps": np.diff(h, prepend=0).tolist()}, separators=(",", ":")))
            print(f"{hid:14} {size}x{size}  {h.min()/10:.0f} to {h.max()/10:.0f} m  LiDAR"); continue
        size = int(2 * np.ceil(R / max(50, R / 48))) + 1
        g = np.linspace(-R, R, size); X, Y = np.meshgrid(e + g, n + g)
        z = height(X, Y); step = g[1] - g[0]
        dy, dx = np.gradient(z, step); slope = np.hypot(dx, dy)
        calm = np.clip((slope - .04) / .08, 0, 1)                  # settle the survey's jitter on flat ground, leave the hill alone
        z = calm * z + (1 - calm) * gaussian_filter(z, 110 / step)
        z = gaussian_filter(z, 36 / step)                          # finer than the survey can see, so only its own grain goes
        h = np.round(z * 10).astype(int)
        top = {} if hid not in AIM else {"top": [int((i / (size - 1) * 2 - 1) * R) for i in np.unravel_index(h.argmax(), h.shape)[::-1]]}      # the block is centred on the group, so say where the summit is
        save(f"{OUT}/{hid}.json", json.dumps({"radius": R, "size": size, **top, "heights": h.ravel().tolist()}, separators=(",", ":")))
        print(f"{hid:14} {size}x{size}  {h.min()/10:.0f} to {h.max()/10:.0f} m")

    # The whole lot, for the results: big enough to hold every hill in the quiz
    e, n, R, size = 347500, 301000, 32000, 241
    g = np.linspace(-R, R, size); X, Y = np.meshgrid(e + g, n + g)
    z = gaussian_filter(height(X, Y), 1.15)
    save(f"{OUT}/county.json", json.dumps({"radius": R, "size": size, "centre": [e, n], "heights": np.round(z).astype(int).ravel().tolist(), "unit": 1}, separators=(",", ":")))
