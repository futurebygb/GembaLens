# Web Workers, transferables, OffscreenCanvas, ImageBitmap

## Workers
Source: [MDN, Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)

- "you can't directly manipulate the DOM from inside a worker, or use some default methods and properties of the window object."
- "Data is sent between workers and the main thread via a system of messages — both sides send their messages using the postMessage() method, and respond to messages via the onmessage event handler … The data is copied rather than shared."
- `importScripts("foo.js")`: "If the script can't be loaded, NETWORK_ERROR is thrown, and subsequent code will not be executed." and "This is done synchronously; importScripts() does not return until all the scripts have been loaded and executed."
- "If you need to immediately terminate a running worker from the main thread, you can do so by calling the worker's terminate method … The worker thread is killed immediately."
- Errors: "When a runtime error occurs in the worker, its onerror event handler is called." The fields are `message`, `filename`, `lineno`.

## Transferable objects
Source: [MDN, Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)

> "Transferable objects are objects that own resources that can be transferred from one context to another, ensuring that the resources are only available in one context at a time. Following a transfer, the original object is no longer usable; it no longer points to the transferred resource, and any attempt to read or write the object will throw an exception."

```js
worker.postMessage(uInt8Array, [uInt8Array.buffer]);
console.log(uInt8Array.byteLength); // 0
```
Transferable types include **ArrayBuffer, ImageBitmap, OffscreenCanvas, VideoFrame, MessagePort**, MediaStreamTrack, ReadableStream/WritableStream/TransformStream, and others.

## OffscreenCanvas
Source: [MDN, OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas)

> "The OffscreenCanvas interface provides a canvas that can be rendered off screen, decoupling the DOM and the Canvas API … Rendering operations can also be run inside a worker context, allowing you to run some tasks in a separate thread and avoid heavy work on the main thread."

Methods: `getContext()`, `convertToBlob()` ("Creates a Blob object representing the image contained in the canvas"), `transferToImageBitmap()` ("Creates an ImageBitmap object from the most recently rendered image").

## createImageBitmap
Source: [MDN, Window.createImageBitmap()](https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap)

- Sources include HTMLImageElement, **HTMLVideoElement**, HTMLCanvasElement, **Blob**, ImageData, ImageBitmap, **OffscreenCanvas**, VideoFrame.
- Options: `imageOrientation` (`from-image`: "Image oriented according to EXIF orientation metadata, if present (default)"; `flipY`; `none`), `premultiplyAlpha`, `colorSpaceConversion`, **`resizeWidth`/`resizeHeight`**, `resizeQuality` (`pixelated`, `low` default, `medium`, `high`).

## GL pattern (proven in `../examples/02-worker-rpc-recovery.html`)
```
main: bmp = await createImageBitmap(video, { resizeWidth, resizeHeight })
      rpc.call('track:frame', { t, bitmap: bmp }, [bmp])   // transfer: bmp.width becomes 0
worker: ctx.drawImage(bitmap, 0, 0); bitmap.close();
        frame.data.set(ctx.getImageData(0, 0, W, H).data) // preallocated CV_8UC4 Mat
```
RPC rules: request ids, a per-type timeout, `onerror`/`onmessageerror` reject everything pending, and on timeout `terminate()` → respawn → re-init. This works even when the worker thread is spinning (proven).
