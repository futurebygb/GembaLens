#!/usr/bin/env python3
"""Split the prebuilt single-file OpenCV.js into opencv.js (glue) + opencv.wasm (decision D4).

usage: python3 -I tools/split-opencv.py <prebuilt opencv.js> public/vendor/opencv/<version>/

Recipe: docs/02-opencvjs-setup-and-loading.md section 2.4. Owner: wasm-expert.
The glue resolves the wasm relative to the *worker script* URL inside a worker, so the
locateFile hook is patched to honor self.OPENCV_WASM_URL when the caller sets it.
The script exits without writing anything if the build layout is not the one it expects.
"""
import base64
import hashlib
import pathlib
import re
import sys

if len(sys.argv) != 3:
    sys.exit(__doc__)
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
s = src.read_bytes()
m = re.search(rb'var wasmBinaryFile="(data:application/octet-stream;base64,([A-Za-z0-9+/=]+))"', s)
if not m:
    sys.exit('embedded wasm not found: build layout changed, inspect the file')
wasm = base64.b64decode(m.group(2))
if wasm[:4] != b'\0asm':
    sys.exit('decoded payload is not a wasm binary')
js = s[:m.start(1)] + b'opencv.wasm' + s[m.end(1):]
hook = b'if(!isDataURI(wasmBinaryFile)){wasmBinaryFile=locateFile(wasmBinaryFile)}'
if js.count(hook) != 1:
    sys.exit('locateFile hook not found exactly once: build layout changed')
js = js.replace(hook, b'if(!isDataURI(wasmBinaryFile)){wasmBinaryFile=(typeof self!=="undefined"&&self.OPENCV_WASM_URL)||locateFile(wasmBinaryFile)}')
out.mkdir(parents=True, exist_ok=True)
(out / 'opencv.wasm').write_bytes(wasm)
(out / 'opencv.js').write_bytes(js)
print('source', src.name, len(s), 'bytes sha256', hashlib.sha256(s).hexdigest())
for f in ('opencv.js', 'opencv.wasm'):
    b = (out / f).read_bytes()
    print(f, len(b), 'bytes sha256', hashlib.sha256(b).hexdigest())
