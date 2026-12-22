# Tectonic / Suguru Studio

A Suguru (Tectonic) puzzle app with step-by-step hints, in Swedish and English. Runs in the browser, works offline once opened, and can be installed on Mac, Windows and Android. Games are saved on the device only.

- `index.html`, `sw.js`, `manifest.webmanifest`, `icons/`: the built app (this is what GitHub Pages serves).
- `src/`: sources. `python3 src/build.py` concatenates them into one HTML file (the build writes into the parent folder of `src`, so it is meant to be run from the project workspace).
- `tests/`: `node tests/soundness.js` (solver check) and `node tests/e2e.js <html file>` (Chrome end-to-end test, needs Playwright).
