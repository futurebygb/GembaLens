# 5S Snap engine v2: tuning record

Owner: Otto (opencvjs-expert). Date: 2026-12-10. Engine: `public/js/cv/five-s.js`.
**Every number here comes from the tuning set** (`public/samples/tune/`, 30 photos, 150 zones: 88 ok, 33 missing, 29 misplaced).
The test set (`public/samples/eval/`) was not opened, listed or run while tuning. QA runs it once, after this freeze.

## What changed (v1 to v2)
1. **"Tool at home" check that holds up under lighting changes.** The tool pixels are standard-zone pixels whose Lab color is far from the zone's own backdrop ring. The threshold is Otsu on that zone's ΔE histogram, so it is not a tuned constant. *Shape* = gray NCC (TM_CCOEFF_NORMED) of the standard tool box against the aligned audit, within ±`homeShift` px. *Color* = median ΔE (CIE Lab) over the tool pixels, after a per-zone lighting gain taken from the backdrop ring. The gain removes warm, cool and dim casts.
2. **OK needs shape AND color at home** (Kai's rule). `changeRatio < tOk` also counts as shape at home. An empty slot on this board is a dark painted outline of the same shape: its shape NCC is often 0.85–0.9, so the color check carries this decision.
3. **Moved tools:** the standard tool box is searched for in the whole aligned photo with color NCC at `matchScale`, with home masked out. The search image is padded with a flat fill, and the area outside the warp gets the same fill, so a tool cut off by the photo edge is still found by its visible part. This padding raised misplaced recall from 6/29 to 16/29 in development.
4. **Look-alike:** the shape matches at home, the color fails, the tool is not found elsewhere, and the slot does not look like an empty outline (it is not both darker than `emptyL`× the backdrop and grayer than `emptyChroma`). Result: `misplaced`, `reason: 'color-mismatch'`, `offset: null`.
5. `zoneResults[i]` gains `reason` (`null` | `'at-home-structure'` | `'found-elsewhere'` | `'color-mismatch'` | `'changed-missing'`), `homeScore` and `colorDiff`.

## Frozen values (new DEFAULTS)
| key | value | note |
|---|---|---|
| tHome | **0.6** | new |
| tColor | **25** | new (ΔE units) |
| homeShift | **16** | new (px), flat 12–20 |
| toolDE | **0** (= Otsu per zone) | new; a fixed value was a sharp optimum (see below) |
| emptyL | **0.5** | new, flat |
| emptyChroma | **12** | new, flat |
| minAreaRatio / maxAreaRatio | **0.5 / 2.0** | new keys, **v1 values unchanged** (docs/03) |
| matchScale | 0.5 → **0.25** | now used only by the moved-tool search |
| tMatch, tOk, movedFrac, otsu*, ORB keys | unchanged | |

## Sweep summary (tune accuracy, 150 zones)
Development steps (each row adds to the one above):
| variant | zones right | score MAE |
|---|---|---|
| v1 (baseline) | 71/150 = 47.3% | 32.86 |
| at-home shape+color, tColor 12, toolDE 20, search unpadded | 104 = 69.3% | 9.29 |
| + tColor 25, padded search | 124 = 82.7% | 2.14 |
| masked-template search (tool pixels only), rejected: worse and +50% time | 121 = 80.7% | 2.14 |
| chroma-only NCC search, measured, rejected: does not separate missing from moved | 124 = 82.7% (no gain) | 2.14 |
| toolDE 0 (Otsu) instead of 20 | 123 = 82.0% | 1.43 |
| + matchScale 0.25 (**frozen**) | **123 = 82.0%** | **1.43** |

One-at-a-time sweeps, toolDE 20, matchScale 0.5 (before the freeze):
| key | values tried → accuracy |
|---|---|
| tColor | 15 → 77.3, 20 → 80.7, **25 → 82.7**, 30 → 82.0, 35 → 80.0 |
| tHome | 0.5 → 81.3, 0.55 → 82.0, **0.6 → 82.7**, 0.65 → 82.7, 0.7 → 82.0, 0.8 → 81.3 |
| tMatch | 0.5 → 81.3, 0.55 → 82.0, **0.6 → 82.7**, 0.65 → 77.3, 0.7 → 75.3 |
| toolDE (fixed) | 15 → 74.7, **20 → 82.7**, 30 → 78.0 (sharp, so replaced by Otsu) |
| matchScale | 0.25 → 82.7, 0.35 → 82.7, 0.5 → 82.7 (same; smaller = more tMatch margin) |
| emptyL | 0.4 → 82.7, 0.5 → 82.7, 0.6 → 82.7, 0.7 → 83.3 |
| emptyChroma | 8 → 82.7, 12 → 82.7, 16 → 83.3 |
| homeShift | 8 / 16 / 24 → 82.7 each |

tMatch × matchScale with Otsu tool pixels:
| matchScale \ tMatch | 0.55 | 0.6 | 0.65 |
|---|---|---|---|
| 0.25 | 82.0 | **82.0** | 82.0 |
| 0.35 | 82.7 | 82.0 | 78.7 |
| 0.5 | 82.7 | 82.0 | 78.0 |

I chose 0.25 / 0.6 because it is the only setting that stays flat across ±0.05 of tMatch, and it is the fastest.

## Sensitivity of the frozen values (±20%, everything else frozen)
| key | −20% | frozen | +20% |
|---|---|---|---|
| tColor (20 / 25 / 30) | 80.0 | 82.0 | 81.3 |
| tHome (0.48 / 0.6 / 0.72) | 80.0 | 82.0 | 81.3 |
| tMatch (0.48 / 0.6 / 0.72) | 80.0 | 82.0 | **76.0** |
| emptyL (0.4 / 0.5 / 0.6) | 82.0 | 82.0 | 82.0 |
| emptyChroma (9.6 / 12 / 14.4) | 82.0 | 82.0 | 82.7 |
| tOk (0.096 / 0.12 / 0.144) | 82.0 | 82.0 | 82.0 |
| homeShift (12 / 16 / 20) | 82.0 | 82.0 | 82.0 |
The most sensitive key is tMatch upward. The correctly found moved screwdrivers score 0.64–0.69 in the search.

## Final tune run (defaults, `node tools/run-5s-eval.mjs --set tune`)
- **Zone accuracy 123/150 = 82.0%** (v1 71/150 = 47.3%). **Score MAE 1.43** (v1 32.86). Align failures 2 (unchanged). Images with every zone right: 16/28 aligned.
- Confusion (rows = truth; columns = ok / missing / misplaced / not scored):
  | truth | ok | missing | misplaced | n.s. |
  |---|---|---|---|---|
  | ok (88) | 80 (v1 45) | 1 (34) | 1 (3) | 6 |
  | missing (33) | 0 (8) | 29 (24) | 3 (0) | 1 |
  | misplaced (29) | 0 (7) | 12 (17) | 14 (2) | 3 |
- Per condition (zones right / zones, v1 in brackets): baseline 9/10 (8) · dim 22/25 (5) · shadow 24/25 (12) · glare 17/25 (8) · cool 9/15 (5) · warm 9/10 (9) · bright 5/5 (1) · blur 17/20 (7) · angle 83/95 (46) · extreme-angle 14/15 (7) · occlusion 13/15 (7) · look-alike 21/25 (13) · distance 12/25 (8) · hard 48/65 (27).
- Time: 599 ms per image on average in this runner (max 884). v1 measured 478 ms in the same scratch harness, so about +15–25%.
- Wasm heap: `heapBytes` and the malloc probe were identical after 20 more `5s:compare` calls once warmed up, and those calls hit all 5 reason values.

## Remaining errors (27 zones) and known limits
- **Moved tool not found (12):** wrench ×4, pliers ×5, hammer ×3. On the board each tool sits on its dark painted outline; on the bench it has none and lies on other colors, so the standard template matches at only 0.24–0.56. A tool that is mostly neutral gray (the wrench) is the hardest. These zones become `missing`, which still marks the slot as not OK.
- **Alignment failed (10 zones, 2 far-away photos):** these fail the v1 area-ratio check (0.5–2.0) because the whole audit frame maps to more than 2× the standard. With `maxAreaRatio: 4` the tune set reaches 130/150 = 86.7% (MAE 1.33). **I did not adopt it**, because it changes the docs/03 alignment rule. It is a proposal for the orchestrator.
- **`color-mismatch` vs. ground truth (4 zones):** the tune ground truth labels a look-alike in the slot as `missing`. Kai's rule (approved) makes a different-colored look-alike `misplaced` / `color-mismatch`, so the two look-alike zones in tune-02 and tune-21 count as wrong by design. Two glare zones in tune-22 also fire color-mismatch by mistake: a tool and an empty outline, both washed out.
- A dark-gray look-alike of a light-gray tool (tune-09/14/26 wrench) is reported `missing`, not `color-mismatch`. In color it looks like an empty dark outline, and its shape NCC is 0.53–0.58 (below tHome).
- Glare (68%) and the cool / far-away images are the weakest conditions.
- Overfitting: 30 photos from one synthetic board with five tools. All new thresholds are round values on plateaus, except tMatch upward (see above). The tool-pixel threshold is adaptive (Otsu), not tuned. Expect the test-set number to be lower.

## O2: hardening, verdicts identical (2026-12-10)
Behaviour-neutral fixes from Tess's (wasm-expert) review of five-s.js: `grayWorld`/`applyGain` track every `ch.get(i)` in their own nested scope; each zone runs in a nested `GLScope.withScope`, so its Mats are freed per zone instead of at the end of `compare()`; zones are validated up front (x/y/w/h must be finite numbers, else an Error with code `BAD_ZONE`). No DEFAULTS or decision logic changed. Proof: `--set tune` before vs. after gave identical predicted statuses, reasons, scores, zone details, and warnings for all 30 images (only timing and overlay file names differed; one overlay spot-checked byte-identical); accuracy 82.0% and MAE 1.43 both times.
