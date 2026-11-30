# Knowledge: opencvjs-expert

Scope: docs.opencv.org 4.13.0: loading, cv.Mat/delete, CLAHE, ORB+BFMatcher+findHomography, warpPerspective, absdiff/threshold/morphology, contours, MOG2, moments.

**Read every file here before answering** (the agent file `.claude/agents/opencvjs-expert.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-loading-and-mat-lifecycle.md`](docs/01-loading-and-mat-lifecycle.md): Loading opencv.js, cv.Mat, and delete() (sources: docs.opencv.org)
- [`02-clahe-threshold-morphology.md`](docs/02-clahe-threshold-morphology.md): CLAHE, absdiff, threshold, morphology (sources: docs.opencv.org)
- [`03-orb-bfmatcher-homography-warp.md`](docs/03-orb-bfmatcher-homography-warp.md): ORB + BFMatcher + findHomography + warpPerspective (sources: docs.opencv.org, github.com)
- [`04-contours-moments-mog2-video.md`](docs/04-contours-moments-mog2-video.md): Contours, moments, BackgroundSubtractorMOG2, video frames (sources: docs.opencv.org)

## examples/
- `01-5s-align-and-diff.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `01-5s-align-and-diff.worker.js`: supporting file
- `02-mog2-centroid-path.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `02-mog2-centroid-path.worker.js`: supporting file
