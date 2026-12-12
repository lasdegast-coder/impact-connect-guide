# The landscape of the three starting points

The first screen of the guide asks "Where are you now?" and shows **one landscape** with three
places in it: the island on the left, the crossroads in the middle and the hill on the right.
Each place has a name tag: Lost, Crossroads and On track (in Dutch Verdwaald, Kruispunt and Op
koers). A student picks a starting point by clicking a place in the picture
or one of the three texts under it. The same landscape is used on the profile page, as a small
round picture of the place the student chose.

| File | What it is |
|---|---|
| `panorama.webp` | The landscape as the website shows it (2000 by 857 pixels) |
| `panorama-small.webp` | The same picture at half the size, for phones and for the round picture on the profile |
| `source/panorama.jpg` | The original, made with an image AI. Kept so the two files above can be made again. It is not part of the website |

## Where the name tags are

The name tags stand above the three walkers. Where each walker is in the picture is written in
`web/src/styles.css`, under `.place.island`, `.place.land` and `.place.on-track` (two numbers
per place: how far from the left and how far from the top). When a place is chosen the picture
moves a little towards it and a soft light falls on it. Where that happens is one number per
place, `--place`, under `.panorama.island`, `.panorama.land` and `.panorama.on-track`. How much
the picture grows is `--zoom`. It is kept small on purpose, so the name tags of the other two
places stay inside the picture.

## The film on a wide screen

On a laptop or a bigger screen the landscape fills the whole screen under the green bar. The
picture is then as high as the screen, so it is wider than the screen and a strip falls off on
the left and on the right (at most about 15% on each side). In a window that is nearly square
the picture cannot be that high, because the island and the hill would fall off. There it stops
above the three choices and fades into the dark green of the screen.

The film shows when the window is at least 768 wide, at least 544 high and at least as wide as
it is high. That rule is `FILM_SCREEN` in `web/src/components/RoutePanorama.tsx`. A phone, also
one on its side, and a window that is higher than it is wide keep the picture above the three
choices. On a low screen a strip of sky at
the top falls off as well (at most a tenth). The numbers for this are in `web/src/styles.css`
under "The film": `--picture-height`, `--walkers` (how far down the three walkers reach, now
71.5% of the picture) and `--lift`.

## What a new landscape needs

- **Very wide**, the same shape as now: 2000 wide by 857 high (about 21 by 9). With another
  shape, change `aspect-ratio` under `.panorama` in `web/src/styles.css` as well.
- **Three places, each in its own third of the picture:** the island, the crossroads, the hill.
  A click anywhere in a third picks that place.
- **Room above each walker** for the name tag.
- **The island and the hill not closer to the sides than now** (about a fifth from the left and
  from the right), or they fall off in the film.
- **The walkers in the upper 70% of the picture.** The three choices lie over the part under it.
  With walkers that stand lower or higher, change `--walkers` in `styles.css`.
- **Calm sky in the top left corner.** The question lies over it.
- **A bigger original if you can**, about 4000 wide. The picture is now 2000 wide, and on a big
  or very sharp screen the film stretches it, so it gets a little soft there.
- **No text, logos or frames** in the picture.
- **Small files:** `panorama.webp` under about 300 kB, so the page loads fast on a phone.

After replacing the picture, check where the walkers are and change the numbers in
`styles.css` so the name tags stand above them again.
