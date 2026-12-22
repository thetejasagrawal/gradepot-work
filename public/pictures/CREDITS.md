# Where these pictures come from

The five on the Looks page are single frames from films Netflix gives away as Open Content under
[Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/): https://opencontent.netflix.com/

| Files | Film | Frame |
| --- | --- | --- |
| `recipe-0` to `recipe-6` (also Sodium Dusk) | Meridian (2016), Netflix | `Meridian_UHD4k5994p_HDR_P3PQ_05063.tif` |
| `silver-shot`, `silver-graded` | Meridian (2016), Netflix | `Meridian_UHD4k5994p_HDR_P3PQ_15189.tif` |
| `golden-shot`, `golden-graded` | Nocturne (2018), Netflix | `nocturne_120fps_s01e04 ... 4000nit_0005063.exr` |
| `emerald-shot`, `emerald-graded` | Nocturne (2018), Netflix | `nocturne_120fps_s01e04 ... 4000nit_0015188.exr` |
| `editorial-shot`, `editorial-graded` | Sparks (2017), Netflix | `SPARKS_ACES_06975.exr` |

`-1280` files are the same pictures at half size. Every picture here is changed from the original, as described below.
Netflix and the people in these films have nothing to do with Gradepot and have not endorsed it.

The pictures on the About page are in `public/about` and come from four places:

| Files | From | Given away under |
| --- | --- | --- |
| `tram-*` | Nocturne (2018), Netflix, the same frame as `emerald-shot` | CC BY 4.0 |
| `desk-*` | Meridian (2016), Netflix, the same frame as `recipe-0` | CC BY 4.0 |
| `studio-*` | "Blue Photo Studio", [Poly Haven](https://polyhaven.com/) | CC0 |
| `neon-*` | "Neon Photostudio", [Poly Haven](https://polyhaven.com/) | CC0 |

`public/landing/sunset.webp`, the photo on the Paint page and on Chef-1, is a view out of a round photograph from
[Poly Haven](https://polyhaven.com/) (CC0), kept as `../phase0/cc0_plates/P04_extreme_sunset_sky.png`.

## What was done to them

1. **Read.** The copies we hold are 1920 pixels wide, 16-bit HDR (P3 PQ, or ACES for Sparks). They are read as they are
   and turned into scene light. (`scripts/pictures/decode.py`)
2. **As shot.** Set to a natural exposure. Where the film was already graded: some contrast is taken back out, and the
   white balance is moved part of the way toward a gray thing in the shot. In the tram picture speckled color noise is evened out.
   In the Sparks frame everything above 1.0 was already cut off in the file, so the last part of its range is stretched
   to let the sky read as white; no detail is added to it. (`scripts/pictures/shots.py` holds every number.)
3. **Size.** Enlarged from 1920 to 2560 wide with Lanczos, with light sharpening that is not allowed to make halos.
   Real detail is that of the 1920 file; nothing is invented, painted in or removed.
4. **Graded** by Gradepot's own engine (`engine/py`) at full quality from the recipes in `src/site/looks/*.cook`: every step,
   glow, grain and masks. The masks for the two faces were drawn by hand. Nothing is retouched afterwards.
5. **Saved** as WebP, with half a step of noise so walls and skies do not band.

For the About page (`scripts/pictures/about.py`) each frame goes through the engine twice: once as a black-and-white print,
made from the recipe of Silver Noir with one gray mixed from red, green and blue, and once in color. The studio lamps are in
Sodium Dusk, the desk and the neon in Editorial Clean, the tram in Neon Emerald. `tram-table` is Golden Daylight as a fixed
table, laid over the tram as shot. The `-order` files are not pictures: they say when color comes to each point, and were
drawn by hand from the lights in each frame. The two Poly Haven frames are views out of round photographs; their lamps are
as bright as the HDR file beside the picture says, up to 6 times white.

To make them again: `blender --background --python scripts/pictures/decode.py -- <folder>`, then
`../engine/py/.venv/bin/python scripts/pictures/make.py <folder>`,
and the same with `scripts/pictures/about.py <folder>` for the About page.
