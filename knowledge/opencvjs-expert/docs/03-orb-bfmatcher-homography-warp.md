# ORB + BFMatcher + findHomography + warpPerspective

OpenCV.js 4.13.0 has no JavaScript tutorial for feature matching. The API was confirmed in the JS build whitelist ([`opencv_js.config.py` @4.13.0](https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py): `ORB`, `BFMatcher`, `DescriptorMatcher.knnMatch`, `findHomography`, `perspectiveTransform`), and the semantics come from the official 4.13.0 tutorials below. The algorithm is the same in every language binding.

## BFMatcher
Source: [Feature Matching (4.13.0)](https://docs.opencv.org/4.13.0/dc/dc3/tutorial_py_matcher.html)

> "By default, it is cv.NORM_L2. For binary string based descriptors like ORB, BRIEF, BRISK etc, cv.NORM_HAMMING should be used, which used Hamming distance as measurement. If ORB is using WTA_K == 3 or 4, cv.NORM_HAMMING2 should be used."

> "Second param is boolean variable, crossCheck which is false by default. If it is true, Matcher returns only those matches with value (i,j) such that i-th descriptor in set A has j-th descriptor in set B as the best match and vice-versa. It provides consistent result, and is a good alternative to ratio test proposed by D.Lowe in SIFT paper."

> "two important methods are BFMatcher.match() and BFMatcher.knnMatch(). First one returns the best match. Second method returns k best matches where k is specified by the user."

DMatch attributes: "DMatch.distance - Distance between descriptors. The lower, the better it is. DMatch.trainIdx - Index of the descriptor in train descriptors. DMatch.queryIdx - Index of the descriptor in query descriptors. DMatch.imgIdx - Index of the train image."

**GL:** use `new cv.BFMatcher(cv.NORM_HAMMING, false)` with `knnMatch(k=2)` plus the ratio test (crossCheck must be false for knn). In JS, `knn` is a `cv.DMatchVectorVector`, and `knn.get(i)` returns a `DMatchVector` that **must be deleted**.

## Homography
Source: [Feature Matching + Homography to find Objects (4.13.0)](https://docs.opencv.org/4.13.0/d1/de0/tutorial_py_feature_homography.html)

> "It needs at least four correct points to find the transformation."

> "algorithm uses RANSAC or LEAST_MEDIAN (which can be decided by the flags). So good matches which provide correct estimation are called inliers and remaining are called outliers. cv.findHomography() returns a mask which specifies the inlier and outlier points."

The tutorial's ratio test keeps `m` "if m.distance < 0.7*n.distance", requires `MIN_MATCH_COUNT = 10`, and calls `findHomography(src_pts, dst_pts, cv.RANSAC, 5.0)`. Points are shaped `(-1, 1, 2)` float32, and the JS equivalent is `cv.matFromArray(n, 1, cv.CV_32FC2, flatXY)`. Corners are projected with `cv.perspectiveTransform(pts, M)`.

**GL:** ratio 0.75, at least 12 good matches, reprojection threshold 4.0 px, then reject H if inliers < 15 or < 25%, or if projected corners are non-convex or the area ratio is outside 0.5–2.0. On rejection, use the manual 4-corner fallback.

## Perspective warp
Source: [Geometric Transformations of Images (4.13.0)](https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html)

`cv.warpPerspective(src, dst, M, dsize, flags = cv.INTER_LINEAR, borderMode = cv.BORDER_CONSTANT, borderValue = new cv.Scalar())`

| Param | Meaning |
|---|---|
| M | "3 × 3 transformation matrix(cv.CV_64FC1 type)." |
| dsize | "size of the output image." |
| flags | "combination of interpolation methods (cv.INTER_LINEAR or cv.INTER_NEAREST) and the optional flag WARP_INVERSE_MAP, that sets M as the inverse transformation (dst→src)." |
| borderValue | "value used in case of a constant border; by default, it is 0." |

`cv.getPerspectiveTransform(src, dst)`: "src: coordinates of quadrangle vertices in the source image. dst: coordinates of the corresponding quadrangle vertices in the destination image." This is the **manual 4-corner fallback**.

**GL:** warp an all-255 single-channel Mat with the same H (`INTER_NEAREST`) to get the *valid* mask, then erode it a few px. Pixels outside that mask must never count as "change".

## ORB parameters (JS whitelist)
`ORB: create, setMaxFeatures, setScaleFactor, setNLevels, setEdgeThreshold, setFastThreshold, setFirstLevel, setWTA_K, setScoreType, setPatchSize`. The JS constructor is `new cv.ORB(nfeatures)`. `Feature2D.detectAndCompute(image, mask, keypoints, descriptors)` takes `mask = new cv.Mat()` (empty = whole image) and **that empty Mat must be deleted too**.
