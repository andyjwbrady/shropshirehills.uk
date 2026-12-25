// The hills. One entry per playable hill; silhouettes live in views.js and join on `id`.
//
// Heights and grid references: Shropshire Hills National Landscape, "50 Shropshire
// Hills", unless `source` says otherwise. lat/lon converted from the grid reference.
// `level` is a hunch about how hard it is: 1 easy, 3 hard. logic.js deals a set number of each.
// `also` lists other names people use. The quiz doesn't need it while answers are picked, not typed.
//
// `clue` is what Medium players get if they ask. It mustn't name the hill. `note` is for afterwards.
//
// To add a hill: add it here, add a view to tools/views.json, run
// tools/make_silhouettes.py. The game picks it up.

var Hills = {};      // everything the scripts share

(() => {
"use strict";
const HILLS = [
  {
    id: "wrekin", name: "The Wrekin", also: ["Wrekin Hill"],
    height: 407, ref: "SJ 627 081", lat: 52.6693, lon: -2.5530,
    area: "East Shropshire, near Wellington", level: 1,
    clue: "A giant is said to have dumped it here on his way to flood Shrewsbury.",
    note: "The one people mean when they say they’re nearly home. There’s an Iron Age hillfort on top.",
  },
  {
    id: "brown-clee", name: "Brown Clee Hill", also: ["Brown Clee", "Abdon Burf", "Clee Burf"],
    height: 540, ref: "SO 593 867", lat: 52.4767, lon: -2.6007,
    area: "South Shropshire, between Ludlow and Bridgnorth", level: 2,
    clue: "Nowhere in Shropshire is higher.",
    note: "The highest ground in Shropshire. Two tops: Abdon Burf, and Clee Burf 30 metres below it.",
  },
  {
    id: "titterstone", name: "Titterstone Clee Hill", also: ["Titterstone Clee", "Titterstone", "Clee Hill"],
    height: 533, ref: "SO 591 779", lat: 52.3976, lon: -2.6025,
    area: "South Shropshire, above Ludlow", level: 1,
    clue: "There are radar domes on top, and old quarries all round them.",
    note: "Quarried for dhustone, then topped with radar domes. That notch in the skyline is the giveaway.",
  },
  {
    id: "caradoc", name: "Caer Caradoc", also: ["Caradoc", "Caer Caradoc Hill", "Caer Caradog"],
    height: 459, ref: "SO 477 953", lat: 52.5530, lon: -2.7728,
    area: "The Stretton Hills", level: 1,
    clue: "A British chieftain is said to have made his last stand against the Romans up here.",
    note: "Legend puts Caratacus’s last stand against the Romans up here. The hillfort is real. The rest is debated.",
  },
  {
    id: "long-mynd", name: "The Long Mynd", also: ["Long Mynd", "Pole Bank", "Longmynd", "The Mynd"],
    height: 516, ref: "SO 415 944", lat: 52.5443, lon: -2.8641,
    area: "West of Church Stretton", level: 2,
    clue: "Gliders take off from the top of it.",
    note: "The name means long mountain, which is fair. The top is Pole Bank; this is the southern end of the ridge.",
  },
  {
    id: "lawley", name: "The Lawley", also: ["Lawley", "Lawley Hill"],
    height: 377, ref: "SO 494 974", lat: 52.5721, lon: -2.7480,
    area: "The Stretton Hills", level: 2,
    clue: "It’s a long grass ridge, with the A49 running alongside.",
    note: "A long grass ridge beside the A49, and Caradoc’s quieter neighbour.",
  },
  {
    id: "hope-bowdler", name: "Hope Bowdler Hill", also: ["Hope Bowdler", "Willstone Hill"],
    height: 426, ref: "SO 479 940", lat: 52.5414, lon: -2.7696,
    area: "The Stretton Hills", level: 3,
    clue: "It has several tops, and some rocks called the Battle Stones.",
    note: "Several tops and no hurry to pick one. The Battle Stones are over on the Willstone side.",
  },
  {
    id: "corndon", name: "Corndon Hill", also: ["Corndon"],
    height: 513, ref: "SO 306 969", lat: 52.5655, lon: -3.0253,
    area: "Powys, just over the border", level: 2,
    clue: "It’s in Wales, with Shropshire on three sides of it.",
    note: "In Wales, with Shropshire on three sides of it. People were making stone axes here in the Stone Age.",
    source: "Shropshire Hills National Landscape; grid reference from Wikipedia",
  },
  {
    id: "ragleth", name: "Ragleth Hill", also: ["Ragleth"],
    height: 398, ref: "SO 454 921", lat: 52.5240, lon: -2.8062,
    area: "The Stretton Hills", level: 3,
    clue: "It looks across the valley at Little Stretton.",
    note: "Stands across the valley from Little Stretton. A ridge from the side, a pudding from the end.",
  },
  {
    id: "earls-hill", name: "Earl’s Hill", also: ["Earls Hill", "Pontesford Hill", "Earl’s and Pontesford Hill"],
    height: 319, ref: "SJ 409 048", lat: 52.6377, lon: -2.8748,
    area: "South-west of Shrewsbury", level: 2,
    clue: "It’s volcanic, and locals say it’s a sleeping dragon.",
    note: "Volcanic, and said locally to be a sleeping dragon. Shropshire Wildlife Trust’s first reserve, in 1964.",
    source: "Shropshire Hills National Landscape; The Wildlife Trusts",
  },
  {
    id: "breiddens", name: "The Breidden Hills",
    also: ["Breidden Hill", "The Breiddens", "Breidden", "Breiddin", "Rodney’s Pillar", "Moel y Golfa", "Middletown Hill"],
    height: 403, ref: "SJ 290 125", lat: 52.7055, lon: -3.0522,
    area: "Powys, between Shrewsbury and Welshpool", level: 1,
    clue: "It’s a cluster, and one top has a pillar to an admiral on it.",
    note: "A cluster, so any of them counts. Moel y Golfa is highest; the one with the cliff has Rodney’s Pillar on it.",
    source: "Wikipedia; SummitPost",
  },
  {
    id: "ercall", name: "The Ercall", also: ["Ercall"],
    height: 265, ref: "SJ 644 097", lat: 52.6838, lon: -2.5281,
    area: "East Shropshire, beside the Wrekin", level: 2,
    clue: "It lives in the shadow of a much more famous hill.",
    note: "The Wrekin’s small neighbour. That’s the big one, looming behind it. An old quarry here shows two very different ages of rock, one laid on the other.",
  },
  {
    id: "haughmond", name: "Haughmond Hill", also: ["Haughmond"],
    height: 153, ref: "SJ 542 134", lat: 52.7163, lon: -2.6794,
    area: "Just east of Shrewsbury", level: 2,
    clue: "Small, with an abbey at the bottom and probably a mention in Shakespeare.",
    note: "The smallest hill here, with an abbey at the bottom and a café. Probably the “bosky hill” in Henry IV, Part 1.",
    source: "Wikipedia; Forestry England",
  },
  {
    id: "grinshill", name: "Grinshill Hill", also: ["Grinshill"],
    height: 192, ref: "SJ 519 237", lat: 52.8087, lon: -2.7150,
    area: "North Shropshire, between Shrewsbury and Wem", level: 2,
    clue: "The door surround at 10 Downing Street is said to have come from here.",
    note: "Sandstone, and quarried for it. The door surround at 10 Downing Street is said to have come from here.",
    source: "WalkLakes; Komoot",
  },
  {
    id: "heath-mynd", name: "Heath Mynd", also: [],
    height: 452, ref: "SO 335 940", lat: 52.5398, lon: -2.9819,
    area: "South of the Stiperstones", level: 3,
    clue: "It’s round and heathery, and drops away on every side.",
    note: "A round, heathery hill that drops away on every side. That’s enough to make it a Marilyn, and not much else has.",
    source: "Shropshire Hills National Landscape; Wikipedia",
  },
  {
    id: "black-rhadley", name: "Black Rhadley", also: ["Black Rhadley Hill"],
    height: 402, ref: "SO 342 955", lat: 52.5533, lon: -2.9719,
    area: "South of the Stiperstones", level: 3,
    clue: "It’s the last bump on the end of a much rockier ridge.",
    note: "The last bump of the Stiperstones ridge before it gives up. Good heather.",
  },
  {
    id: "bury-ditches", name: "Bury Ditches", also: ["Sunnyhill"],
    height: 393, ref: "SO 327 838", lat: 52.4480, lon: -2.9917,
    area: "South-west Shropshire, near Clun", level: 3,
    clue: "There’s a big hillfort on top, hidden by trees.",
    note: "Named after the hillfort on top, which is a big one. Hidden in forestry until you’re nearly in it.",
  },
  {
    id: "callow", name: "Callow Hill", also: ["Flounders’ Folly"],
    height: 340, ref: "SO 460 850", lat: 52.4603, lon: -2.7962,
    area: "Above Craven Arms", level: 3,
    clue: "There’s an 80-foot tower on top, which we’ve had to leave off.",
    note: "The highest point of Wenlock Edge. In real life there’s an 80-foot tower on it, Flounders’ Folly, which rather gives it away.",
    source: "Shropshire Hills National Landscape; Wikipedia",
  },
  {
    id: "wart", name: "Wart Hill", also: [],
    height: 324, ref: "SO 400 847", lat: 52.4569, lon: -2.8844,
    area: "Between Craven Arms and the Long Mynd", level: 3,
    clue: "It’s small, steep and made of old volcano, with an Iron Age fort on top.",
    note: "Small, steep and unfortunately named. There’s an Iron Age fort at the top, and it’s made of old volcano.",
    source: "Shropshire Hills National Landscape; British Geological Survey",
  },
  {
    id: "stiperstones", name: "The Stiperstones", also: ["Stiperstones", "The Devil’s Chair", "Manstone Rock"],
    height: 536, ref: "SO 367 986", lat: 52.5815, lon: -2.9356,
    area: "Between Shrewsbury and Bishop’s Castle", level: 1,
    clue: "If it’s in cloud, the Devil is said to be sitting on it.",
    note: "Those are the tors: Manstone Rock is the top, and the Devil’s Chair is along the ridge. If it’s in cloud, he’s said to be sitting in it.",
  },
  {
    id: "helmeth", name: "Helmeth Hill", also: [],
    height: 344, ref: "SO 469 938", lat: 52.5395, lon: -2.7843,
    area: "The Stretton Hills", level: 3,
    clue: "It’s covered in trees, though you can’t see them here.",
    note: "The small wooded one in the gap between Caer Caradoc and Ragleth. The woods aren’t in the data, which is a shame, as they’re most of it.",
    source: "Shropshire Hills National Landscape; Woodland Trust",
  },
  {
    id: "stapeley", name: "Stapeley Hill", also: [],
    height: 403, ref: "SO 313 991", lat: 52.5853, lon: -3.0154,
    area: "By the Welsh border, near Priest Weston", level: 3,
    clue: "There’s a Bronze Age stone circle on it.",
    note: "The one with Mitchell’s Fold stone circle on it. Corndon next door gets the attention.",
  },
  {
    id: "norbury", name: "Norbury Hill", also: ["Linley Hill"],
    height: 411, ref: "SO 359 944", lat: 52.5437, lon: -2.9466,
    area: "Between the Long Mynd and the Stiperstones", level: 3,
    clue: "It goes by two names, and still gets overlooked.",
    note: "Also listed as Linley Hill. Overlooked on both sides, in both senses.",
    source: "Database of British and Irish Hills, by way of hilltopviews.org.uk",
  },
  {
    id: "hopesay", name: "Hopesay Hill", also: ["Hopesay Common"],
    height: 315, ref: "SO 402 838", lat: 52.4489, lon: -2.8813,
    area: "West of Craven Arms", level: 3,
    clue: "It’s a common, with sheep and ponies on it.",
    note: "A common with sheep, ponies and a National Trust sign. Wart Hill is next door, so it did well with the name.",
    source: "Shropshire Hills National Landscape; National Trust",
  },
  {
    id: "nipstone", name: "Nipstone Rock", also: [],
    height: 447, ref: "SO 357 970", lat: 52.5670, lon: -2.9501,
    area: "The south end of the Stiperstones", level: 3,
    clue: "It spent years lost in a conifer plantation.",
    note: "One of the Stiperstones tors, but off on its own. It spent years lost in a conifer plantation until they cut the trees down.",
    source: "Mapping Mountains survey; Wikipedia",
  },
];

// Real hills that only ever turn up as wrong answers. Keep to ones people have heard of.
const OTHERS = [
  ["Wenlock Edge", "SO 512 905"], ["Stow Hill", "SO 317 745"],
].map(([name, ref]) => ({ name, ref }));

Object.assign(Hills, { HILLS, OTHERS });
})();
