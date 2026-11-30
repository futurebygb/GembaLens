# Loading opencv.js, cv.Mat, and delete()

Reference notes taken from the official OpenCV 4.13.0 documentation. Quotes are verbatim. Gemba Lens notes are marked **GL:**.

## Loading and readiness
Source: [Using OpenCV.js (4.13.0)](https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html)

- Get the script from `opencv-{VERSION_NUMBER}-docs.zip` in a release, or "download the prebuilt script from the online documentations at `https://docs.opencv.org/{VERSION_NUMBER}/opencv.js`".
- Async loading: `<script async src="opencv.js" onload="onOpenCvReady();">`. `onload` only means the script ran. The tutorial waits for the runtime with Emscripten's hook:
  ```js
  var Module = { onRuntimeInitialized() { document.getElementById('status').innerHTML = 'OpenCV.js is ready.'; } };
  ```
- "The promise-typed `cv` object should be unwrap with `await` operator": `cv = (cv instanceof Promise) ? await cv : cv;`
- "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."

**GL:** Never `await` a non-Promise `cv`. In 4.x builds it is a *thenable* whose `then()` returns itself, so the await never settles. Use the loader in `knowledge/wasm-expert/docs/03-opencv-loading.md`. In Gemba Lens, OpenCV loads only in the worker, with `importScripts`.

## Constructing a Mat
Source: [Basic Operations on Images (4.13.0)](https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html)

"There are 4 basic constructors":
```js
let mat = new cv.Mat();                                   // 1. default
let mat = new cv.Mat(size, type);                         // 2. by size and type
let mat = new cv.Mat(rows, cols, type);                   // 3. by rows, cols, type
let mat = new cv.Mat(rows, cols, type, new cv.Scalar());  // 4. with initial value
```
"There are 3 static functions": `cv.Mat.zeros(rows, cols, type)`, `cv.Mat.ones(rows, cols, type)`, `cv.Mat.eye(rows, cols, type)`.
"There are 2 factory functions": `cv.matFromArray(rows, cols, type, array)` and `cv.matFromImageData(imgData)`.
> "Don't forget to delete cv.Mat when you don't want to use it any more."

Properties: `src.rows`, `src.cols`, `src.size()`, `src.depth()`, `src.channels()`, `src.type()`.
> "src.type() is very important while debugging because a large number of errors in OpenCV.js code are caused by invalid data type."

Copy: `let dst = src.clone();` or `src.copyTo(dst, mask);`. Convert: `convertTo(m, rtype, alpha = 1, beta = 0)`, where "if rtype is negative, the output matrix will have the same type as the input." (**GL:** `aud.convertTo(aud, -1, 0.75, 8)` simulates dimmer light in example 01.)

## MatVector and objects you get from it
```js
let matVec = new cv.MatVector();
matVec.push_back(mat);
let cnt = matVec.get(0);
mat.delete(); matVec.delete(); cnt.delete();
```
> "Don't forget to delete cv.Mat, cv.MatVector and cnt(the Mat you get from MatVector) when you don't want to use them any more."

## Pixel access
| Data property | C++ type | JS typed array | Mat type |
|---|---|---|---|
| `data` | uchar | Uint8Array | CV_8U |
| `data8S` | char | Int8Array | CV_8S |
| `data16U` | ushort | Uint16Array | CV_16U |
| `data16S` | short | Int16Array | CV_16S |
| `data32S` | int | Int32Array | CV_32S |
| `data32F` | float | Float32Array | CV_32F |
| `data64F` | double | Float64Array | CV_64F |

> "Data manipulation is only valid for continuous Mat. You should use isContinuous() to check first."

`ucharAt(row, col)` and friends are "only for single channel access and the value can't be modified". `ucharPtr(i, j)` returns a typed-array view of a pixel.

## ROI, split, merge
- `roi(rect)`: "rectangle Region of Interest". **GL:** the result is a Mat header. Delete it.
- Split/merge:
  ```js
  let rgbaPlanes = new cv.MatVector();
  cv.split(src, rgbaPlanes);
  let R = rgbaPlanes.get(0);
  cv.merge(rgbaPlanes, src);
  src.delete(); rgbaPlanes.delete(); R.delete();
  ```

## GL rules derived from the above
1. Every `new cv.*`, `cv.Mat.zeros/ones/eye`, `matFromArray`, `matFromImageData`, `clone`, `roi`, and `vector.get(i)` result is deleted. Use a scope helper with `finally`.
2. Per-frame loops preallocate and reuse Mats as `dst`.
3. `mat.data` is a view into the Wasm heap. Heap growth detaches it, so copy out with `.slice()` if you keep it.
