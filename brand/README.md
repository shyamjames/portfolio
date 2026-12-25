# Logo

A terminal prompt and its block cursor. The cursor in a terminal blinks; this one has eyes, so it
really does. They are the eyes of the computer on the home screen, and they look back at the prompt.

| File | Use it for |
| --- | --- |
| `logo.svg`, `logo-white.svg` | The logo on light and on dark |
| `logo-shyam.svg`, `logo-shyam-james.svg` (and `-white`) | With the name, typed between the prompt and the cursor |
| `logo-small.svg` | Anything below 32 px. The cursor and its eyes sit on a 16 by 16 grid, so they stay sharp |
| `logo-tile.svg` | Profile pictures and app icons |
| `logo-1024.png`, `logo-white-1024.png` | Where SVG doesn't work. The background is see-through |

- **Colours:** ink `#060506` and paper `#f1efed`. Only these two, one on the other.
- **Space around it:** at least the width of one eye gap plus one eye, about a quarter of its height.
- **Smallest size:** 32 px for `logo.svg`, 16 px for `logo-small.svg`, 24 px high with the name.
- **Moving it:** only the eyes move. They blink, or they look at what is being typed.
- **Don't** put it in a window frame, outline it, tilt it, or pull the prompt and the cursor apart
  for anything but the name.

The letters are JetBrains Mono ExtraBold turned into shapes (SIL Open Font License), so no font is needed.

The site's own icons are `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png` and
`public/icon-*.png`. `icon.svg` turns white when the browser is dark.
