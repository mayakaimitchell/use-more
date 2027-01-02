# Two fonts

Each web font that arrives gets its own new measurement, not only the first one.

## Driving it with verify.mjs

Preconditions: the baseline. The page is `two-fonts.html`. It uses Inter, and a black weight of Inter on a window under 500 pixels. The drive holds both font files back.

- **Run.** `verify.mjs drive <run> two-fonts` prints an `ok` line for before and after hydration, then `PASS two-fonts`.
- **Steps.** The first font arrives, the window narrows, and the second font arrives.
- **Expected cut.** It comes from the same narrow page loaded with both fonts on time.
- **Proof.** See `before-hydration.png` and `after-hydration.png`.

## Gotchas

- Chrome marks a font `unloaded` again when nothing uses it, so wait for a font by name, not by how many are loaded.
