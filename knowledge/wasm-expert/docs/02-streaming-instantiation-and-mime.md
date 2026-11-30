# Streaming instantiation and the application/wasm MIME type

Source: [MDN, WebAssembly.instantiateStreaming()](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static)

> "The WebAssembly.instantiateStreaming() static method compiles and instantiates a WebAssembly module directly from a streamed underlying source. This is the most efficient, optimized way to load Wasm code."

```js
WebAssembly.instantiateStreaming(source)
WebAssembly.instantiateStreaming(source, importObject)
WebAssembly.instantiateStreaming(source, importObject, compileOptions)
```
- `source`: "A Response object or a promise that will fulfill with one".
- `importObject`: "There must be one matching property for each declared import of the compiled module or else a WebAssembly.LinkError is thrown."
- Returns `{ module, instance }`.
- Errors: "If the response has an incorrect MIME type (instead of application/wasm), the promise rejects with a TypeError." Otherwise a `CompileError`, `LinkError` or `RuntimeError` "depending on the cause of the failure".

> "Note: For this to work, .wasm files should be returned with an application/wasm MIME type by the server."

## Emscripten / OpenCV behaviour (observed)
When streaming fails, the OpenCV glue logs `wasm streaming compile failed: …` and then `falling back to ArrayBuffer instantiation`. It still works, but it is slower, because it downloads first and compiles after. A missing file (404) is different: the fallback also fails (`CompileError: WebAssembly.instantiate(): BufferSource argument is empty`) and **OpenCV never becomes ready**. This was observed in this repo while building the examples (see doc 03).

## GL rules
- Netlify `_headers`: `/vendor/opencv/*.wasm` → `Content-Type: application/wasm`, plus `Cache-Control: public, max-age=31536000, immutable` on the versioned folder.
- Release check: `curl -sI https://<site>/vendor/opencv/<v>/opencv.wasm | grep -i content-type` must print `application/wasm`.
- CSP: `script-src 'self' 'wasm-unsafe-eval'`. Without it, "WebAssembly is blocked from loading and executing on the page" ([MDN script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)). This is proven in `../../privacy-security-reviewer/examples/01-*`.
- Proven in `../examples/01-streaming-mime-and-memory.html`: correct MIME → `instantiateStreaming` works; `application/octet-stream` → `TypeError`; the bytes fallback works.
