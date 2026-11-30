# CLAHE, absdiff, threshold, morphology

Reference notes from the official OpenCV 4.13.0 docs. Quotes are verbatim.

## CLAHE (Contrast Limited Adaptive Histogram Equalization)
Source: [Histograms - 2: Histogram Equalization (4.13.0)](https://docs.opencv.org/4.13.0/d2/d74/tutorial_js_histogram_equalization.html)

> "In adaptive histogram equalization, image is divided into small blocks called "tiles" (tileSize is 8x8 by default in OpenCV). Then each of these blocks are histogram equalized as usual. So in a small area, histogram would confine to a small region (unless there is noise). If noise is there, it will be amplified. To avoid this, contrast limiting is applied. If any histogram bin is above the specified contrast limit (by default 40 in OpenCV), those pixels are clipped and distributed uniformly to other bins before applying histogram equalization. After equalization, to remove artifacts in tile borders, bilinear interpolation is applied."

Constructor: `cv.CLAHE(clipLimit = 40, tileGridSize = new cv.Size(8, 8))`

| Param | Meaning |
|---|---|
| clipLimit | "threshold for contrast limiting." |
| tileGridSize | "size of grid for histogram equalization. Input image will be divided into equally sized rectangular tiles. tileGridSize defines the number of tiles in row and column." |

> "Don't forget to delete CLAHE!"

**GL:** for 5S photos use `new cv.CLAHE(2.0, new cv.Size(8, 8))` on the grayscale image or the Lab **L** channel. The library default of 40 is far too aggressive for photo-to-photo comparison: it amplifies noise that then shows up as "change". Example 01 uses clip 2.0.

## absdiff
Per-element absolute difference `|a − b|` of two same-size, same-type Mats (`cv.absdiff(src1, src2, dst)`, in the OpenCV core module, confirmed in the 4.13.0 JS whitelist `opencv_js.config.py`).

## threshold
Source: [Image Thresholding (4.13.0)](https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html)

`cv.threshold(src, dst, thresh, maxval, type)`

| Param | Meaning |
|---|---|
| src | "input array." |
| dst | "output array of the same size and type and the same number of channels as src." |
| thresh | "threshold value." |
| maxval | "maximum value to use with the cv.THRESH_BINARY and cv.THRESH_BINARY_INV thresholding types." |
| type | thresholding type: `THRESH_BINARY`, `THRESH_BINARY_INV`, `THRESH_TRUNC`, `THRESH_TOZERO`, `THRESH_OTSU`, `THRESH_TRIANGLE` |

> "Input image should be single channel only in case of cv.THRESH_OTSU or cv.THRESH_TRIANGLE flags"

`cv.adaptiveThreshold(src, dst, maxValue, adaptiveMethod, thresholdType, blockSize, C)`, with `ADAPTIVE_THRESH_MEAN_C` / `ADAPTIVE_THRESH_GAUSSIAN_C`. "blockSize: size of a pixel neighborhood … 3, 5, 7, and so on."

**GL:** `cv.threshold` **returns** the threshold it used. With `THRESH_BINARY + THRESH_OTSU`, read the return value. If it is below a floor (~20–30), re-threshold at the floor, because when nothing changed, Otsu splits pure noise into two classes (example 01 does this).

## Morphology
Source: [Morphological Transformations (4.13.0)](https://docs.opencv.org/4.13.0/d4/d76/tutorial_js_morphological_ops.html)

- Erosion: "it erodes away the boundaries of foreground object (Always try to keep foreground in white) … It is useful for removing small white noises … detach two connected objects etc."
- Dilation: "It is just opposite of erosion … It is also useful in joining broken parts of an object."
- Opening: "erosion followed by dilation. It is useful in removing noise."
- Closing: "Dilation followed by Erosion. It is useful in closing small holes inside the foreground objects, or small black points on the object."
- Kernel: `cv.getStructuringElement(shape, ksize, anchor = new cv.Point(-1, -1))`, with shapes `cv.MORPH_RECT`, `cv.MORPH_ELLIPSE`, `cv.MORPH_CROSS`.
- `cv.morphologyEx(src, dst, op, kernel)` with `op` = `cv.MORPH_OPEN`, `cv.MORPH_CLOSE`, ….

**GL:** the diff mask uses OPEN (5×5 ellipse) to kill speckles, then CLOSE to fill object holes. The MOG2 mask uses OPEN 3×3, then CLOSE 7×7 to merge body parts into one blob. Kernels are Mats: create them once and delete them.
