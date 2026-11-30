# Knowledge: frontend-web-engineer

Scope: MDN ES modules, getUserMedia, requestVideoFrameCallback, createImageBitmap, service workers.

**Read every file here before answering** (the agent file `.claude/agents/frontend-web-engineer.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-es-modules-no-build.md`](docs/01-es-modules-no-build.md): Native ES modules, no build step (sources: developer.mozilla.org)
- [`02-media-capture-and-frame-pump.md`](docs/02-media-capture-and-frame-pump.md): Media capture and the frame pump (sources: developer.mozilla.org)
- [`03-service-worker-offline.md`](docs/03-service-worker-offline.md): Service worker for offline use (sources: developer.mozilla.org)

## examples/
- `01-view-transform.test.mjs`: Node example (`node <file>`; also run by the runner)
- `02-seek-stepping-frame-pump.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `view-transform.js`: supporting file
