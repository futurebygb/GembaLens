# OpenCV.js 4.13.0 (prebuilt, split per D4)

- Source: official release asset `opencv-4.13.0-docs.zip` from https://github.com/opencv/opencv/releases/tag/4.13.0, member `js/bin/opencv.js` (identical to `doc/doxygen/html/opencv.js`, served at https://docs.opencv.org/4.13.0/opencv.js).
  - zip SHA-256 `b3da8052bf96dfb3ebcb2d6f51f3eda41ad20799a385bff052466563bdce04cb`
  - `opencv.js` (single file) 10,964,323 bytes, SHA-256 `63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0`
- Split with `python3 -I tools/split-opencv.py opencv.js public/vendor/opencv/4.13.0/` on 2026-11-30:

| File | Bytes | SHA-256 |
|---|---|---|
| `opencv.js` | 225,844 | `09d1549a9db360a502d7a1b79cc3ff7e32ba1f1e90f4a90d1c7b1d721463f7e9` |
| `opencv.wasm` | 8,053,876 | `bb2dbf0cd083a532a44c7d577253945ed95bedb8c8dd27deefb2debeb5bc9ad6` |

Both are under Netlify's 10 MB guidance. License: Apache 2.0 (https://github.com/opencv/opencv/blob/4.13.0/LICENSE).
