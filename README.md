# Gradepot web (private preview)

Eight pages made of one light. A single WebGL 2 canvas stays behind every page. The light starts as a globe and becomes
other things as you scroll: the word .cook, the corners of the screen, a picture's frame, a beam, an eclipse, a pan. There
is only ever one of it. When you change page the light never goes out: it glides from where it was to where the next page
wants it, while the words, the paint and the ground change round it.

```bash
npm run dev         # http://localhost:3021, with the two pages that are set aside
npm run build       # the eight pages into dist/
npm run build:all   # the same with the studio and the old platform page
npm run preview     # dist/ on http://localhost:3021
```

## Pages

| Address | What it is |
| --- | --- |
| `/` | What Gradepot is: the wall of film; .cube against .cook; one recipe taken apart; 160 years of color; the light test; Chef-1; speed |
| `/looks/` | The five looks, each on its own shot, graded as you scroll, with one drawing of what it does and the .cook to download |
| `/paint/` | A screen of color to stir by hand: six paints, six palettes, your own photo, save as a PNG |
| `/cook/` | Introducing .cook: a table of numbers against a file you can read, a look step by step, a bench to change one, exports |
| `/models/` | Chef-1 as a kitchen table seen from above. It is designed and **not trained**; how it will learn; camera curves; planned sizes |
| `/science/` | How color works: white light and a prism, the eye, even lightness, every color a screen has, memory |
| `/research/` | What has been measured and what has not, as one drawing board |
| `/about/` | The people: black-and-white frames that color comes into |

Set aside, and in neither the menu nor the normal build:

- `/studio/`, a working grader on your own photo. It waits for a later version. To bring it back: move it from `LATER` to
  `PAGES` in `vite.config.js`, take `__ALL__` off its line in `src/site/pages.js`, import `css/studio.css` in `site.css`, and
  link it in `parts/bar.html` and `parts/foot.html`.
- `/platform/`, the old film archive in the old design. **It holds film stills that are not ours to publish.**
- "Made by SuperNerves" is left out of the footer for now. It was the last thing inside `<footer>` in `parts/foot.html`:
  `<p>Made by <a href="https://supernerves.com"><span>SuperNerves</span></a></p>`

## How a page is made

- `<page>/index.html` holds the words. `src/site/parts/` holds the head, bar and footer, put in at `<!--head-->`, `<!--bar-->`
  and `<!--foot-->` by a small plugin in `vite.config.js`.
- `src/site/pages/<page>.js` says what the light does. It is given `ctx` and returns:

  | | |
  | --- | --- |
  | `keys` | the light at points of each section: place, palette, paint, ground, letters. In between it is blended |
  | `frame(now, ms)` | every frame, after the light has been read from the keys |
  | `before(now, ms)`, `stir` | the same, before the keys are read; and whether the color can be stirred by hand |
  | `comes`, `door` | how a page changes: when its own drawings may begin (0 to 1 of the way), and where the light leaves from when something else covers it |

  From `ctx`, `settled` is a promise kept when the light has arrived, and `signal` is raised when the page is left. Heavy work waits
  for the first and stops at the second (`later.js`).
- `src/site/figures/<page>/` holds that page's drawings, `figures/shared/` those used by more than one.
- `src/site/css/` has one file for what is shared (`base`, `sections`, `buttons`, `controls`, `arrive`, `bar`, `figures`) and one for
  each page. Two pages may use the same section name, so a rule for one starts with `[data-page="..."]`.
- `data-on="from to"` says when a block shows, as progress through its section (0: it fills the screen, 1: it is leaving).
  `data-where` is the name beside the brand in the bar. Don't put a `data-on` block inside another one.
- A new page needs its `index.html`, its module, a line in `pages.js`, an entry in `PAGES` in `vite.config.js`, links in
  `parts/bar.html` and `parts/foot.html`, and pictures for the menu (`scripts/bake-menu.mjs`).

## The modules

| | |
| --- | --- |
| `site.js` | runs every page: scrolling, sections, the frame loop |
| `track.js` | palettes, grounds, places (`horizon`, `disc`, `corners`, `frame`, `beam`), reading the keys. Change a page's look here and in its keys first |
| `travel.js` | from one page to another |
| `globe/` | the light: `globe.frag` and `paint.glsl` draw it, `programs.js` makes a program for each mix of effects, `uploads.js` sends large things in pieces, `pace.js` draws fewer pixels on a slow card, `wall.js` is the film wall, `stir.js` the stirring |
| `gl.js` | what every other WebGL drawing uses: programs made in the background, textures |
| `words.js` | turns a word into a distance field, so letters can grow, melt and hold a picture |
| `bar.js`, `menu.js`, `buttons.js`, `hand.js` | the bar, the menu, the light behind buttons, the pointer |
| `later.js`, `save.js`, `photos.js`, `pictures.js`, `rows.js`, `tables.js` | work that can wait, downloads, fetching pictures, their names, lists read while scrolling, the looks as tables |
| `looks/` | the five `.cook` files, which are the **source** of every picture, table, drawing and download |

What keeps it quick, so keep it that way:

- The light rests: nothing is drawn while nothing changes, and nothing at all while something covers it (`lit` and `air` at 0).
- Nothing heavy happens in the frame a page opens. Programs are made in the background, pictures are sent in pieces.
- A canvas that is see-through carries its light in its alpha too, or Safari shows it differently.
- With reduced motion only scrolling moves things. Without WebGL 2 there is a still half globe, and every word can be read.

## Made by scripts (edit the source, then run them)

| Script | Makes |
| --- | --- |
| `bake-looks.mjs` | `public/landing/looks.bin` from `src/site/looks/*.cook`: the five looks, then Sodium Dusk after 0 to 6 steps. Only point-color steps fit in a table: no halation, grain or masks |
| `bake-menu.mjs` | `public/menu/*`: the menu's pictures, from the site's own paints. `models*` were rendered in Blender from `art/kitchen` |
| `bake-frames.mjs` | `public/frames`: the film wall. Read `public/frames/README.md` first |
| `pictures/*.py` | `public/pictures` and `public/about`, by the real engine at full quality (`public/pictures/CREDITS.md`) |
| `home-*`, `cook-*`, `learn-*` | `public/data`: what the drawings on Home, .cook, Science and Research are drawn from |
| `cook-check.mjs` | nothing: it holds the bench on `/cook/` against the engine |
| `art/kitchen/*.py` | `public/kitchen`: the table, rendered once for each group of lamps |

`npm run build` also leaves out what only the set-aside pages ask for (`THEIRS` in `vite.config.js`).

## Before this is public

- **The film wall.** The wall behind the home page is made of frames from feature films, which belong to their makers.
  They are committed for the private preview (`public/frames/wall*`) so the production preview shows the wall. Before
  the site is launched publicly, replace them with frames we have the right to use, or remove them (without them the wall
  does not show and nothing else changes).
- **Credit.** The shots on Home, Looks, .cook, Science and About are from Meridian, Sparks and Nocturne, Netflix Open Content, CC BY 4.0. The
  credit at the end of each page has to stay. The rest is Poly Haven (CC0) and our own.
- **Looks.** Only the five in `src/site/looks` may be shown.
- **The .dctl export** is 6 to 11 away from its recipe (Delta E 2000) where the others are under 1. The page says to use the .cube.

## What the pages may say

- Chef-1 is not trained. Never write as if it works. The four dishes were mixed by hand, and the page says so.
- .cook as a standard is our proposal. Nobody has taken it up yet.
- The 14 / 5 / 1 comparison was one person's blind test on 20 difficult pictures.
- Speeds were timed on one Apple M1 Pro. Exports are checked by numbers; Resolve and Lightroom still need a check by eye.
- History, as worded, was checked against: Newton's 1672 letter (Wikisource); Maxwell's tartan ribbon (V&A O1507612); Autochrome
  (Science and Media Museum); tinted silent film (davidbordwell.net, an estimate by historians); Technicolor (filmcolors.org 1301,
  eastman.org); *O Brother, Where Art Thou?* (theasc.com; "widely credited as", never "the first"); Oklab (bottosson.github.io);
  remembered colors (doi 10.1364/josa.50.000073).

## Search engines (kept out while private)

Blocked in the robots meta tag, `public/robots.txt`, `public/_headers`, `vercel.json` and `public/staticwebapp.config.json`.
