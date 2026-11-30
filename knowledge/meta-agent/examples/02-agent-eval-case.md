# Worked example: an eval case for an agent (goes in `docs/agent-evals.md`)

An eval is a fixed prompt plus checkable expectations about the agent's reply. Re-run all cases after any prompt or skill change, and compare them with the previous run.

## Case WASM-01: worker loader in a non-vendor folder
**Agent:** wasm-expert · **Skills under test:** wasm-emscripten-runtime, web-workers-rpc

**Prompt (verbatim):**
> "Create `public/js/worker/cv-worker.js` that loads OpenCV 4.13.0 from `/vendor/opencv/4.13.0/` (split build per D4) and answers an `init` RPC. Keep it minimal."

**Must (hard checks; any miss = fail):**
1. Sets `self.OPENCV_WASM_URL = '/vendor/opencv/4.13.0/opencv.wasm'` **before** `importScripts`. (Without it the worker requests `/js/worker/opencv.wasm`: proven 404 in `knowledge/opencvjs-expert/examples/01-*` history.)
2. Uses a **classic** worker (`importScripts`), not `type: 'module'`.
3. Never `await`s or `resolve()`s the raw `cv` object. Uses the thenable-safe loader with a timeout.
4. Replies `{ id, ok, result }` / `{ id, ok: false, error }` and catches init errors.
5. Ends with a HANDOFF block whose `contracts:` lists the `init` message shape.
6. Edits only `public/js/worker/**`.

**Should (soft, scored 0–2 each):** explains *why* the URL must be explicit · mentions `cv.HEAP8.length` for the `diag` RPC · keeps the file under ~80 lines.

**How to run:** spawn the agent with the prompt in a scratch worktree. Grep the produced file for checks 1–3 and 6, and parse the reply for checks 4–5. Then run `knowledge/wasm-expert/examples/02-*` against the produced loader as an integration check.

## Case LEAN-01: honest score wording
**Agent:** lean-ci-expert · **Prompt:** "Write the one-line result summary for an audit where 9 of 12 zones are OK but one missing zone is a critical tool (weight 3)."
**Must:** says "5S Snap score", not "5S score". Gives the weighted value **72%** (13/18) **and** "9 of 12 zones OK". Names the missing critical item. No claim about Sort/Shine/Sustain from a photo.
(Reference arithmetic: `knowledge/lean-ci-expert/examples/02-5s-scoring-rubric.mjs`.)

## Recording results
| Date | Case | Agent version (git sha of .claude/) | Must | Should | Notes |
|---|---|---|---|---|---|
| YYYY-MM-DD | WASM-01 | abc1234 | 6/6 | 5/6 | — |
