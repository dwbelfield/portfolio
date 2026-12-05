# Vendored GTM engine

Copied from `dwbelfield/mythener`, branch `claude/gracious-goldberg-ft0tua` (commit 6b252fe), `gtm/`.
Only the kernel, ports, storage (Node tests only) and the `visitors` module are kept; the other fourteen modules
are removed because this site doesn't use them. To update: copy those four folders and `index.mjs` again from Mythener.
Used by `worker/analytics.mjs`.
