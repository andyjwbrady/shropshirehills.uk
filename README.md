# ShropshireHills.uk

A hill quiz. The game is **What’s that hill?** Static files, no build step. Works on GitHub Pages as it is.

| Where | What |
| --- | --- |
| `data/hills.js` | The hills: names, heights, grid references, clues, notes. Edit by hand. |
| `data/views.js` | Generated. Where each silhouette is seen from. |
| `assets/silhouettes/` | Generated. One SVG per view. |
| `js/logic.js` | The rules: choosing hills and options, clues, scoring. |
| `js/drawing.js` | The Skyline view: ruling, bearing scales, labels. |
| `js/model.js` | The blocks of land: each hill, and all of them together on the results. Plain WebGL. |
| `assets/models/` | Generated. The heights for each block, by `tools/make_models.py`. |
| `js/game.js` | The page: screens, saving, sharing. |
| `tools/` | Turns terrain data into silhouettes. |

To try it on your own computer, unzip it and double-click `index.html`. No server needed.

## The look

A terrain atlas. The block of land is the only loud thing on the page, so keep everything round it quiet.

- The serif (Libre Caslon Condensed) is for two moments: the question on the homepage, and a hill's name when it's revealed. Everything else is Cabin.
- Orange is for the one button that matters, wrong answers, and the contour that climbs the hill on the reveal. Olive is for right answers.
- Anything that looks like decoration is information. The lines down the cut sides are contours, carried on from the top. The arrow is north. The bar at the top is one division per hill: full if you got it, half if you missed.
- The hills are real shape under a real sun (south-west, 27 degrees up, shadows included). Colour comes from height and steepness, not from survey.
- Heights are stretched 2.5 times, and seven times on the results.
- Pinch, scroll or + and - to zoom, up to three times (`NEAR` in `js/model.js`). It closes in on the summit.
- In Skyline, ruled lines are distance and the ticks are compass bearings.
- `--ground` in `css/style.css` is what each block stands on. The 3D reads it, so it must be six-digit hex.
- The wordmark is cut to the skyline of the Wrekin from Cressage (`tools/make_mark.py`).
- `assets/social.jpg` is the picture people see when the link is shared. Keep it well under 300 KB or WhatsApp may ignore it. It's a screenshot of the homepage at 1200 x 630 with the controls hidden.

## Challenges

"Challenge a mate" puts the whole round in the link (`dare` and `taken` in `js/logic.js`), so there's no server. Adding, removing or
renaming a hill or view stops old links working. They get told, and can play a fresh round.

## The helicopter

`fly` in `js/model.js`. The camera leaves the block, circles the summit once, climbs over the top and comes back to wherever it left from.
`FLIGHT` is the route: how far out and how high, by time. It keeps clear of the ground by itself. The shadow it casts is in the right place for the sun.

## The fell runner

`fly(true)` in `js/model.js`. `wayUp` finds a route from a low edge of the block to the summit that goes round the steepest ground, and the
pace drops on the climbs. What the runner says comes from the real gradient (`ran` in `js/game.js`).

## Every time you change something

Change the version on the end of the file names in `index.html` (`?v=…`), all of them to the same new thing. Browsers keep old copies for a
while, and a new page with old styling loses buttons. It happened.

## Adding a hill

1. Add it to `data/hills.js`. If it's in `OTHERS`, take it out of there.
2. Add one or two viewpoints to `tools/views.json`: where you stand (`eye`), the nearest village (`place`, and `at` for its
   grid reference, which the clue measures from; don't use one that shares the hill's name), what you look at (`aim`),
   field of view in degrees, how far beyond the summit counts as background (`back`, metres), and the
   left and right crop on a phone.
3. `pip install numpy scipy pyproj contourpy rasterio opencv-python`, then `HGT_DIR=/path/to/tiles python3 tools/make_silhouettes.py`

10, 25, 13 and 17 are written into `index.html`, so change those if the numbers change.
`LEVELS` in `js/logic.js` sets how many easy, middling and hard hills make a round.
Quizzes in progress restart if a hill they use has gone.

A new hill also needs a radius in `tools/make_models.py`; run that too.

## Terrain data

The silhouettes come from 3 arc-second (about 90 m) `.hgt` tiles, N52 to N53 and W004 to W002,
from Viewfinder Panoramas by way of the `boothy91/wrist-nav-maps` GitHub releases. Checked against
published summit heights: within 1 to 13 m, furthest out on the narrow ridges. Check the source's terms
before doing anything commercial. Swapping every hill to LiDAR would remove the question.

On top of that sit Environment Agency LiDAR squares (LIDAR Composite DTM 2022, 2 m, Open Government
Licence v3, credited in "How to play"). Get them from https://environment.data.gov.uk/survey, unzip
them anywhere under one folder and set `LIDAR_DIR` to it. `tools/terrain.py` uses them wherever they
exist and eases into the coarse data where they stop. A hill's 3D model only gets the fine grid when
the squares cover all of it. So far: every hill but Corndon and the Breiddens, which need the Welsh data.
The first run after adding squares is slow: it keeps smoothed copies in `cache/` under `LIDAR_DIR`, about 75 MB a square.

Vertical scale is x2.5 throughout. The first 300 m of foreground is ignored.
Trees, buildings and masts are not in the data. Tors only show where there's LiDAR.

## Levels

Set in `LEVELS` in `js/logic.js`: names and how many easy, middling and hard hills each deals.
Easy (`visitor`) gets a map and the clue for free (`js/map.js`), Medium (`local`) gets four names and three
clues, Hard (`runner`) gets four names, no clues and the
less famous hills: `skip` lists the well-known ones it leaves out, as wrong answers too. Each level keeps its own place and best score.

After adding LiDAR squares, run `make_silhouettes.py`, `make_models.py` and `make_extras.py` (the relief
map and the before-and-after outlines), then update the counts on the "How it's made" page in `index.html`.
