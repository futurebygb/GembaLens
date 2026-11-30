# Worked example: before/after spaghetti analysis (one operator, one cycle)

> All numbers below are produced and checked by `01-spaghetti-before-after.mjs` (run `node` on it). The layout and route are illustrative. The **method and the honesty rules** are what to copy.

## 1. Define the study (before you film)
- **Work area:** CNC cell 3. **Person:** one operator (consented; Gemba Lens stores only path points).
- **Unit of analysis:** **one complete cycle**, starting and ending at the machine (M), so before and after are comparable.
- **Camera:** overhead, fixed mount, same position for both clips. **Calibration:** two tape marks 10 ft apart, re-entered for each clip.
- **Waste being targeted:** **Motion**, i.e. "Operators making movements that are straining or unnecessary, such as looking for parts, tools, documents, etc." (LEI, *7 wastes*).

## 2. Before (traced route M→T→M→P→M→I→W→M)
| Leg | Why the operator walks | Before (ft) | After (ft) |
|---|---|---|---|
| M→T | fetch insert wrench from tool crib | 28.8 | 4.2 |
| T→M | return | 28.8 | 4.2 |
| M→P | fetch blanks from parts rack | 21.6 | 5.0 |
| P→M | return | 21.6 | 5.0 |
| M→I | carry part to inspection gauge | 22.6 | 7.2 |
| I→W | log result at bench | 26.3 | 15.2 |
| W→M | back to machine | 15.6 | 15.6 |
| **Total per cycle** | | **165.5** | **56.5** |

Reading the diagram: the tool-crib and parts-rack legs are out-and-back trips with the same leg in both directions. On the spaghetti chart they show as heavy, overlapping lines and the heatmap shows dwell at the crib. That is **motion waste caused by a Set in Order problem** (tools and parts not at the point of use).

## 3. Countermeasures (kaizen)
1. Shadow board for the 4 cycle tools mounted at the machine (T moves from (44,4) to (23,17)).
2. Point-of-use parts rack (P → (24,23)), with a 2-bin kanban refilled by the material handler. That *moves* the walking to a planned route, so note it.
3. Inspection gauge moved next to the machine (I → (14,24)).
4. Bench (W) unchanged. Its leg is identical before and after, which is a useful sanity check that calibration matches.

## 4. Result (Kaizen Report numbers)
| KPI | Before | After | Change |
|---|---|---|---|
| Walking distance per cycle | 165.5 ft | 56.5 ft | **−109.0 ft (−65.8%)** |
| Annualized walking avoided* | | | **198.1 miles / year** |
| Annualized walking time avoided* | | | **72.6 hours / year** |

\*Shown **only** because the user entered the volumes: 40 cycles/day × 240 days/year, and an assumed walking pace of 4.0 ft/s. The report prints these assumptions next to the numbers.

## 5. Honesty checklist (what a reviewer should demand)
- Same person, same task, same camera position, same calibration method. Otherwise mark the comparison "not like-for-like".
- Report **per cycle**. A longer clip with more cycles is not "more walking".
- Say what moved elsewhere (the material handler now refills the point-of-use rack).
- Show the measurement caveat: two-point calibration assumes an overhead camera and a flat floor. The unchanged W→M leg (15.6 ft both times) is a quick consistency check.
- Then **Sustain**: re-audit the shadow board with 5S Snap weekly, because a missing wrench brings the walking back.

Sources: [LEI, 7 wastes](https://www.lean.org/lexicon-terms/seven-wastes/) · [LEI, Spaghetti chart](https://www.lean.org/lexicon-terms/spaghetti-chart/) · [ASQ, Spaghetti diagram](https://asq.org/quality-resources/spaghetti-diagram) · [LEI, Kaizen](https://www.lean.org/lexicon-terms/kaizen/)
