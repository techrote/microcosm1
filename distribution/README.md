# Open the laboratory

Download **[MICROCOSM.html](MICROCOSM.html)** using GitHub's **Download raw file** button, then open the downloaded file in a modern Chromium or Firefox browser. It contains the complete interactive laboratory, all 32 Atlas worlds, their thumbnails and the discovery worker. No Node.js installation, local server, account or network connection is required for this edition.

Exact checkpoints and measurements still export as files. Export important experiments before closing the page. Browser restrictions on local-file scripting or Blob workers can prevent this edition from starting; the source checkout's `npm start` route and the built folder's `node launch.mjs` remain available alternatives.

This is a generated evaluation artifact. Its byte count, SHA256 and original module hashes are recorded in [offline-manifest.json](offline-manifest.json). Regenerate it from the repository root with:

```sh
node tools/offline-bundle.mjs distribution
```

`npm run build` also creates the same HTML in `dist/`, together with a served static edition and a launcher. The packaging tests establish deterministic bytes and exact native-versus-packaged discovery results for the tested seven-family campaign. See [offline packaging](../docs/OFFLINE-PACKAGE.md), [browser qualification](../evidence/browser-ui.json) and the [owner evaluation guide](../docs/OWNER-EVALUATION.md).
