# Contours, moments, BackgroundSubtractorMOG2, video frames

Reference notes from the official OpenCV 4.13.0 docs. Quotes are verbatim.

## findContours / drawContours
Source: [Contours: Getting Started (4.13.0)](https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html)

`cv.findContours(image, contours, hierarchy, mode, method, offset)`

| Param | Meaning |
|---|---|
| image | "source, an 8-bit single-channel image. Non-zero pixels are treated as 1's. Zero pixels remain 0's, so the image is treated as binary." |
| contours | "detected contours." (a `cv.MatVector`) |
| hierarchy | "containing information about the image topology. It has as many elements as the number of contours." |
| mode | "contour retrieval mode" (e.g. `cv.RETR_EXTERNAL`) |
| method | "contour approximation method" |
| offset | "optional offset by which every contour point is shifted. This is useful if the contours are extracted from the image ROI…" |

> "If you pass cv.ContourApproximationModes.CHAIN_APPROX_NONE.value, all the boundary points are stored. … cv.CHAIN_APPROX_SIMPLE … removes all redundant points and compresses the contour, thereby saving memory."

`cv.drawContours(image, contours, contourIdx, color, thickness = 1, lineType = cv.LINE_8, hierarchy = new cv.Mat(), maxLevel = INT_MAX, offset = new cv.Point(0, 0))`: "If it is negative, all the contours are drawn." and "If it [thickness] is negative, the contour interiors are drawn."

**GL:** always `RETR_EXTERNAL` + `CHAIN_APPROX_SIMPLE`. Every `contours.get(i)` is a new Mat: delete it inside the loop.

## Contour features: moments, area
Source: [Contour Features (4.13.0)](https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html)

`cv.moments(array, binaryImage = false)`
- array: "raster image (single-channel, 8-bit or floating-point 2D array) or an array (1×N or N×1) of 2D points."
- binaryImage: "if it is true, all non-zero image pixels are treated as 1's. The parameter is used for images only."

Centroid: "Cx=M10/M00 and Cy=M01/M00":
```js
let cx = M.m10/M.m00
let cy = M.m01/M.m00
```
`cv.contourArea(contour, oriented = false)`: "By default, the parameter is false, which means that the absolute value is returned." `cv.arcLength(curve, closed)`.

**GL:** `cv.moments` returns a plain JS object, so no delete. Guard `m00 === 0`. For angled cameras use the bottom-centre of `cv.boundingRect(c)` instead of the centroid.

## BackgroundSubtractorMOG2
Source: [Background Subtraction (4.13.0)](https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html)

> "It is a Gaussian Mixture-based Background/Foreground Segmentation Algorithm. … One important feature of this algorithm is that it selects the appropriate number of gaussian distribution for each pixel. It provides better adaptibility to varying scenes due illumination changes etc."

Constructor `cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true)`:
- history: "Length of the history."
- varThreshold: "Threshold on the squared distance between the pixel and the sample to decide whether a pixel is close to that sample. This parameter does not affect the background update."
- detectShadows: "If true, the algorithm will detect shadows and mark them. It decreases the speed a bit, so if you do not need this feature, set the parameter to false."

`apply(image, fgmask, learningRate = -1)`: "fgmask: The output foreground mask as an 8-bit binary image." "learningRate: … Negative parameter value makes the algorithm to use some automatically chosen learning rate. 0 means that the background model is not updated at all, 1 means that the background model is completely reinitialized from the last frame."

> "The instance of cv.BackgroundSubtractorMOG2 should be deleted manually."

**GL:** shadows are marked with value 127 (OpenCV's default `shadowValue`). `threshold(fg, fg, 200, 255, THRESH_BINARY)` removes them. Warm the model up on empty-floor frames before recording.

## Video frames into cv.Mat
Source: [Getting Started with Videos (4.13.0)](https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html)

```js
let src = new cv.Mat(height, width, cv.CV_8UC4);
context.drawImage(video, 0, 0, width, height);
src.data.set(context.getImageData(0, 0, width, height).data);
```
> "We use read (image) to get one frame of the video. For performance reasons, the image should be constructed with cv.CV_8UC4 type and same size as the video."

> "Remember to delete src and dst after when stop."

**GL:** the same `src.data.set(imageData.data)` works in a worker with an `OffscreenCanvas`. `cv.VideoCapture` needs a DOM `<video>`, so it is **not** usable in the worker. Allocate `src` once per session (example 02 does this and asserts the heap stays flat).
