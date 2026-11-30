# Examples (WebAssembly expert)

Run all of them with `OPENCV_DIR=<folder with opencv.js + opencv.wasm> node tools/run-knowledge-examples.cjs wasm-expert`.

| File | Shows | Verified result (2026-11-30, Chromium 1243) |
|---|---|---|
| `add.wasm` | A 53-byte hand-assembled module: `add(i32,i32)->i32` and a memory `mem` (min 1, max 4 pages). Bytes: `0061736d 01000000 / 01 07 01 60 02 7f 7f 01 7f / 03 02 01 00 / 05 04 01 01 01 04 / 07 0d 02 03 "add" 00 00 03 "mem" 02 00 / 0a 09 01 07 00 20 00 20 01 6a 0b` | `add(2,3) = 5` (Node and Chromium) |
| `01-streaming-mime-and-memory.html` | `instantiateStreaming` with `application/wasm`; `TypeError` with the wrong MIME; ArrayBuffer fallback; `memory.grow` detaches old views; growing past max throws `RangeError` | PASS |
| `02-worker-rpc-recovery.html` + `.worker.js` | Classic worker + split OpenCV with `OPENCV_WASM_URL`; thenable-safe loader; RPC with ids and timeouts; the naive `await cv` hang detected and recovered by terminate+respawn; ImageBitmap transfer (sender detached) → OffscreenCanvas → `matFromImageData` | PASS (hang detected at 5.0 s, 1 restart, mean gray 100) |
