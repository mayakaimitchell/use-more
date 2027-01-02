# Strict CSP

With the `nonce` option, the pre-paint scripts run under a policy that blocks every other inline script.

## Driving it with verify.mjs

Preconditions: the baseline. The pages are `csp.html` and `csp-no-option.html`, served with `script-src 'nonce-…'`.

- **Run.** `verify.mjs drive <run> strict-csp` prints `PASS strict-csp`.
- **With the option.** The post is cut before hydration, opens after it, and the browser reports no violation.
- **Control.** Without the option, the browser blocks the scripts, and the post still works once React hydrates.
- **Proof.** See `before-hydration.png` and `open.png`.
