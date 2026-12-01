# Standalone offline laboratory

The repository includes a ready-to-open `distribution/MICROCOSM.html`. `npm run build` regenerates `dist/MICROCOSM.html`, a self-contained copy of the browser instrument. Open it directly in Chromium or Firefox. A server, Node.js, package installation and network connection are unnecessary for this file. The original multi-file source remains the canonical implementation and the Node CLI remains available from the source checkout.

The package includes all simulation and discovery modules, the current Atlas definitions, actual rendered PNG thumbnails, the interface and its stylesheet. Search, field manipulation, measurement, checkpoint import/export and image export execute locally. Export important states before closing the page: session checkpoints intentionally remain temporary browser memory.

## Build and source integrity

The builder is `tools/offline-bundle.mjs`. It follows the application's static relative module graph, records every source module's SHA-256, embeds the Atlas and image bytes, and writes `offline-manifest.json` beside the HTML. The manifest also records the final HTML digest and size. No timestamps enter the bundle; identical inputs produce identical HTML and manifest bytes.

The page reconstructs its modules as local Blob URLs and loads them through native ES module import. Module lexical scopes and native bindings remain intact. The source's mathematical functions are not rewritten. Embedded JSON escapes `<` so its content cannot prematurely close the containing script element.

The discovery worker uses a single classic Blob containing one closed factory per reachable source module. Static imports become explicit factory dependencies and named exports become an export object. Numerical function bodies remain unchanged. This avoids dependency loading between multiple Blob modules in the worker. No `eval`, external worker URL, remote library or network service is involved.

This small builder supports the repository's current static, relative, named-import/export graph. It rejects dependency cycles, external imports, default imports, namespace imports, dynamic imports and unsupported export forms. It is intentionally not a general JavaScript bundler. The worker graph currently exports constant bindings, functions and classes; mutable live export bindings are outside this format. When adding a new module form, extend the builder deliberately or retain the regular HTTP application.

## Verification

`tests/offline-bundle.test.mjs` verifies dependency collection, fail-closed handling of unsupported graph forms, deterministic build bytes, embedded Atlas images and the exact source of the chemistry module. It also executes the packaged worker in a separate JavaScript context and compares its complete search report with the canonical discovery module across all seven simulation families.

`tools/browser-qualify.mjs` verifies the served application and the standalone file. For each available qualified browser it opens the standalone file with networking disabled, decodes every embedded Atlas thumbnail, exports and reimports an exact checkpoint, runs a real six-candidate discovery campaign, and checks for HTTP requests and browser errors. This requires optional Playwright tooling and browser binaries; the delivered file does not.

```sh
npm test
npm run build
node tools/browser-qualify.mjs
```

Set `MICROCOSM_PLAYWRIGHT_MODULE`, `MICROCOSM_CHROMIUM_EXECUTABLE` or `MICROCOSM_FIREFOX_EXECUTABLE` to use existing test installations. `MICROCOSM_OFFLINE_FILE` selects a different generated HTML file. An absent standalone artifact fails qualification unless `--skip-offline` is explicitly supplied. `--chromium-only` explicitly skips Firefox. Use `--offline-only --firefox-only` to qualify the standalone Firefox path in an isolated process; `--offline-only --chromium-only` does the same for Chromium. Set `MICROCOSM_BROWSER_OUTPUT` to preserve each session report separately. Test reports record skips rather than treating untested browsers as qualified.

## Compatibility boundaries

Chromium and Firefox are the qualified desktop browser engines. Safari, mobile operating systems and browser installations whose policies prohibit Blob workers or local file scripting have not been qualified. In that situation the included local-server launcher is an alternative. None of these packaging choices creates a GPU compute requirement.

Packaging does not strengthen numerical determinism beyond the source engine's guarantees. Same-runtime seeded replay and checkpoint continuation remain distinct from long-run equality across browser engines. See the architecture and qualification evidence for the measured boundary.
