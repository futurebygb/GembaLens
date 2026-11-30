# WebAssembly: what it is, modules, instances, memory

## Definition and design goals
Source: [webassembly.org](https://webassembly.org/)

> "WebAssembly (abbreviated Wasm) is a binary instruction format for a stack-based virtual machine."

- **Efficient and fast:** "The Wasm stack machine is designed to be encoded in a size- and load-time-efficient binary format. WebAssembly aims to execute at native speed by taking advantage of common hardware capabilities available on a wide range of platforms."
- **Safe:** "WebAssembly describes a memory-safe, sandboxed execution environment that may even be implemented inside existing JavaScript virtual machines. When embedded in the web, WebAssembly will enforce the same-origin and permissions security policies of the browser."
- **Open and debuggable:** "designed to be pretty-printed in a textual format for debugging, testing, experimenting, optimizing, learning, teaching, and writing programs by hand."
- **Part of the open web platform:** "WebAssembly modules will be able to call into and out of the JavaScript context and access browser functionality through the same Web APIs accessible from JavaScript."

## Concepts
Source: [MDN, WebAssembly concepts](https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts)

- "a low-level assembly-like language with a compact binary format that runs with near-native performance and provides languages with low-level memory models such as C++ and Rust with a compilation target so that they can run on the web."
- Key concepts: **Module**, **Memory**, **Table**, **Instance**. "The JavaScript API provides developers with the ability to create modules, memories, tables, and instances."
- "The Emscripten tool is more than a compiler—it is a full toolchain that emulates a collection of platform APIs the C/C++ code may call". This is how OpenCV's C++ becomes `opencv.js` + `opencv.wasm`.
- "By itself, WebAssembly cannot currently directly access the DOM; it can only call JavaScript, which then makes the Web API call."

## WebAssembly.Memory
Source: [MDN, WebAssembly.Memory](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory)

> "The WebAssembly.Memory object is a resizable ArrayBuffer or SharedArrayBuffer that holds raw bytes of memory accessed by a WebAssembly.Instance."

- `Memory.prototype.buffer`: "Returns the buffer contained in the memory."
- `Memory.prototype.grow()`: "Increases the size of the memory instance by a specified number of WebAssembly pages (each one is 64KiB in size). **Detaches the previous buffer.**"

## What this means for OpenCV.js (GL)
- OpenCV's `cv.Mat` pixels live in this linear memory. `mat.data` is a typed-array **view** of `Memory.buffer`.
- The OpenCV build sets an initial 128 MiB and a maximum of 1 GiB with growth allowed (`modules/js/CMakeLists.txt` @4.13.0: `TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`). Every growth detaches old views, so never keep `mat.data` across calls that can allocate.
- Memory never shrinks. The only way to give a leaked heap back is to **terminate the worker** that owns it.
- Proven in `../examples/01-streaming-mime-and-memory.html`: after `mem.grow(1)` the old `Uint8Array` view has `length === 0`, and growing past the declared max throws `RangeError`.
- Proven in `../../opencvjs-expert/examples/02-*`: a correct per-frame loop keeps `cv.HEAP8.length` flat, while 200 leaked 1.2 MB Mats grow the heap by ~896 MB, near the 1 GiB cap.
