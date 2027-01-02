# Client render

A page that React renders in the browser looks the same as a hydrated one, and has no scripts of ours in it.

## Driving it with verify.mjs

Preconditions: the baseline. The page is `client.html`.

- **Run.** `verify.mjs drive <run> client-render` prints `PASS client-render`.
- **Proof.** See `client.png`.

## Gotchas

- React warns about a `<script>` that it creates in the browser. The console check catches one.
