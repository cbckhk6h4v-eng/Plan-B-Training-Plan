# Bergen style guide

One set of screens, two sets of phone manners. Shared rules live in the `:root` block of `tools/index.src.html`; everything that differs by phone is in `tools/platform.html` (look) and `tools/platform.js` (Back, top bar, sheets). `html[data-os]` is `ios`, `android`, or missing on a computer.

## Shared

- **Colour:** always a token, never a hex value. `--ink` and `--muted` for text, `--accent` for actions, `--key` (orange) for the key session and the next step, `--sup` (green) for supporting sessions, `--warn` for cautions, `--field` for the outline of anything you type in. Each has light, dark and red night values.
- **Contrast:** text at least 4.5:1, or 3:1 when large; field outlines at least 3:1.
- **Text:** `--t1` (12 px) to `--t13` (40 px). Nothing is smaller than `--t1`. Sizes are in rem, so they follow the phone's text size. Only big numerals (timers, the battery screen) use their own sizes.
- **Type:** Barlow Condensed for headings and numerals, as part of the brand. Everything else uses the phone's own font.
- **Corners:** `--r` for cards and sheets, `--r-sm` for buttons and fields, `--r-xs` for small marks, 999px for pills.
- **Case:** form labels are in sentence case. Spaced capitals are only for the small line above a heading.
- **Main action:** one `.btn.solid` per screen or card. Buttons that repeat down a list are plain `.btn`.
- **Photo headings:** title plus two lines, then "Read more". Safety wording never folds: add it to `KEEP` in `platform.js`.
- **Pop-ups:** `.overlay > .sheet`, listed in `hOpen()` in `platform.js` so Back closes them.
- **States:** pressed, disabled and focus styles are global. An empty screen says what will appear and how to start. Errors sit beside the thing that failed.
- **Motion:** none when the phone asks for reduced motion.

## What differs

| | iPhone | Android |
| --- | --- | --- |
| Font | San Francisco | Roboto |
| Text size | Follows Dynamic Type | Follows the system text size, where the browser supports it |
| Touch target | 44 px | 48 px |
| Back | Chevron, and swipe from the edge | Arrow, and the system Back |
| Screen name in the top bar | Centred | Left |
| Bottom bar | See-through, current tab tinted | Tinted, current tab on a pill |
| Related screens | Segmented control | Tabs with an underline |
| Buttons | Rounded corners | Fully rounded |
| Filters | Pills | Chips |
| Sheet corners | 20 px | 28 px |
| Short messages | Pill under the top bar | Snackbar above the bottom bar |
| Pressed | Dims | Tints |
| Card corners | 16 px | 12 px |
