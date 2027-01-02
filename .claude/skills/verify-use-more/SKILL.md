---
name: verify-use-more
description: Drive the use-more React hook in real Chrome the way a reader does, and capture proof. Use before claiming that a change to src/ works, when a PR needs browser evidence, or when asked to verify show more, show less, button placement, maxChars, grace, first paint, or print.
---

# Verify use-more

`use-more` is a library, so there is no app to start. `launch` packs the package with `npm pack`, installs the tarball in a throwaway React app, and builds a server-rendered page. `drive` opens that page in installed Google Chrome with real clicks, keys, and window resizes.

You need Node, npm with registry access, and Google Chrome. Run every command from the repo root.

## Launch

```sh
.claude/skills/verify-use-more/scripts/verify.mjs launch
```

The last line of stdout is the run directory, such as `/tmp/verify-use-more-Ab12Cd`. Pass it to every other command as `<run>`. The page is ready when `doctor` passes.

Launch again after every change to `src/` or to this skill's `app/`. If you changed `src/`, run `npm run build:prepaint` first, because `src/prepaint-code.js` is built from it. Pages open from `file://` or are answered inside the browser, so no server or port is involved. Each launch has its own directory and each drive has its own browser, so runs can go side by side.

## Doctor

```sh
.claude/skills/verify-use-more/scripts/verify.mjs doctor <run>
```

Doctor prints `ok` when the installed package matches the repo, Chrome starts, and the page hydrates without console errors. It fails with `stale build` when `src/` or `package.json` changed after the launch. `drive` runs doctor first.

## Drive

```sh
.claude/skills/verify-use-more/scripts/verify.mjs drive <run>
.claude/skills/verify-use-more/scripts/verify.mjs drive <run> show-more
```

Without a feature name, `drive` runs every feature in [the feature map](features/README.md). It prints `PASS` or `FAIL` for each one and exits 1 on any failure.

The app has several pages, listed at the end of `app/server.jsx`. To cover new behavior, add a `<Post>` to `app/app.jsx`, a check to `FEATURES` in `scripts/verify.mjs`, and a file in `features/`. Find elements by role and name: the post's `article` label, then the **Show more** or **Show less** button.

Run the unit tests as well. `npm test` fails on Node 24, so use this command:

```sh
node --test "test/**/*.test.js"
```

`npm run test:browser` launches, runs every feature as one test, and cleans up. Use `launch` and `drive` to work on one feature.

## Benchmark

After a change to `measure()` or `plan()`, compare it with the commits that matter:

```sh
.claude/skills/verify-use-more/scripts/bench-measure.mjs <run> main HEAD
```

It measures each ref and the working tree in one Chrome page, on unbroken CJK text of 300, 1,000, and 5,000 characters. The versions take turns for 31 samples each. It uses `<run>` only for its Playwright and esbuild, so a stale build is fine. Run nothing else at the same time.

Compare `measure() + plan()`, which is what a post pays per layout. `no maxChars` and `maxChars, 3 lines` use the default three lines. `maxChars only` sets no line limit that matters, so almost every line counts.

## Evidence

Each feature writes a screenshot and an ARIA snapshot per state to `<run>/evidence/<feature>/`. Open the screenshots before you claim a pass.

- Use the package through its public exports, never `src/` directly.
- Act through clicks, keys, and window size. Do not call `expand()` or set styles from the test.
- Assert what a reader gets: word positions, visible lines, button position, focus, and the accessibility tree. Do not assert the hook's returned state or its `data-more-*` attributes.
- Capture the state before and after each action.
- For a new check, break the behavior in a scratch copy of the repo and confirm that the check fails.

## Cleanup

```sh
.claude/skills/verify-use-more/scripts/verify.mjs cleanup <run>
```

Cleanup deletes the app and the tarball and keeps `<run>/evidence/`. Each drive closes the browser it started, including after a failure.
