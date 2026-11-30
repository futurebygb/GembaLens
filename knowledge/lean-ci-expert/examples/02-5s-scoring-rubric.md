# Worked example: 5S audit rubric, and how the 5S Snap score fits in

> The scoring in §3 is computed and checked by `02-5s-scoring-rubric.mjs`.

## 1. Rubric (0–4 per item; 4 items per S; 80 points total)
Criteria are written from the definitions in LEI, ASQ and EPA (see `../docs/01-5s.md`). **0** = not started · **1** = some attempt · **2** = about half done · **3** = mostly in place, minor gaps · **4** = fully in place and visibly maintained.

| S | Item | What "4" looks like | Evidence source |
|---|---|---|---|
| **Sort** (Seiri) | S1 | No unneeded tools, parts, paperwork in the area | Walk-through |
| | S2 | Red-tag area exists and is cleared on schedule (EPA: "red tagging") | Walk-through |
| | S3 | Only current-job materials at the workstation | Walk-through |
| | S4 | Broken/obsolete items removed | Walk-through |
| **Set in Order** (Seiton) | O1 | "A place for everything and everything in its place" (LEI/ASQ) | **5S Snap zone results** |
| | O2 | Locations labeled/outlined (EPA: labels, placards, floor paint, outlines) | Photo + walk-through |
| | O3 | Frequently used items at point of use | **Spaghetti diagram** |
| | O4 | Quantities visible (min/max, 2-bin) | Walk-through |
| **Shine** (Seiso) | H1 | Area clean; "cleaning is inspection" (EPA: notice leaks, vibrations, misalignments) | Walk-through |
| | H2 | Cleaning schedule and supplies at hand | Walk-through |
| | H3 | Equipment free of leaks and debris | Walk-through |
| | H4 | Sources of dirt identified and addressed | Walk-through |
| **Standardize** (Seiketsu) | D1 | Standard photo + zones posted and current | **5S Snap standard** |
| | D2 | 5S duties assigned and built into daily work (EPA's three steps) | Interview |
| | D3 | Visual cues/checklists in use (EPA: "job cycle charts, visual cues … check lists") | Walk-through |
| | D4 | Prevention: causes of disorder removed | Walk-through |
| **Sustain** (Shitsuke) | U1 | Audits happen on schedule (ASQ: "Sustain requires a maintenance and audit process") | **5S Snap audit history** |
| | U2 | Trend of scores is stable or improving | **5S Snap trend** |
| | U3 | Leaders review results at the gemba | Interview |
| | U4 | People follow the first four S's "without having to be told" (ASQ) | Observation |

## 2. Where Gemba Lens evidence goes
- **O1 is scored from the 5S Snap score.** Map it as `≥95% → 4, ≥85% → 3, ≥70% → 2, ≥50% → 1, else 0`.
- O3 uses the spaghetti diagram (are frequent items within a few steps?). D1, U1 and U2 use the library history.
- Everything else needs a human auditor. Gemba Lens must not claim the full 5S score from a photo.

## 3. Worked scoring: tool crib, audit 2026-11-30
5S Snap result: 12 zones (3 critical tools with weight 3, 9 others with weight 1). 9 of 12 zones are OK, but the missing critical torque wrench costs 3 points of weight: **13/18 = 72%**. Report both numbers, because "9 of 12 OK" alone (75%) would overstate it.

| S | Items | Points | % |
|---|---|---|---|
| Sort | 3, 2, 3, 4 | 12/16 | 75% |
| Set in Order | O1 = 2 (from 72%), 3, 2, 1 | 8/16 | 50% |
| Shine | 3, 3, 4, 2 | 12/16 | 75% |
| Standardize | 4, 2, 2, 1 | 9/16 | 56% |
| Sustain | 3, 2, 1, 2 | 8/16 | 50% |
| **Total** | | **49/80** | **61%** |

**Reading:** Set in Order and Sustain are weakest. The missing critical tool and the low O4 (no min/max) point to shadow-board discipline and a weekly 5S Snap audit as the first countermeasures.

Sources: [LEI, 5S](https://www.lean.org/lexicon-terms/five-s/) · [ASQ, 5S](https://asq.org/quality-resources/five-s-tutorial) · [EPA, 5S](https://www.epa.gov/sustainability/lean-thinking-and-methods-5s)
