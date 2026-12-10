# Lean wording, scoring and Kaizen metrics (approved terms)

Owner: Kai (lean-ci-expert). Binding for UI copy, the README and the Kaizen Report.

## 1. What each number means (and does not mean)
| Number | Exact name in the UI | What it measures | What it does NOT measure |
|---|---|---|---|
| `round(100 × Σ wᵢ·[zoneᵢ OK] / Σ wᵢ)` | **5S Snap score** | How many of the photographed zones match the standard: evidence for **Set in Order** ("a place for everything and everything in its place") and **Standardize** (the standard photo). | It is **not** a 5S audit score. Sort, Shine and Sustain need a person at the gemba. Never write "5S score" alone. |
| Path length × ft/px | **Walking distance (ft)** | Distance walked by one person in the clip, a measure of **motion** waste. | Not transportation waste (that is moving materials). Not productivity. |
| (after − before) / before | **Change in walking distance (%)** | Relative change per clip (per cycle when each clip covers one cycle). | Not a saving unless the clips cover the same task. |

Always show the score together with the count: **"5S Snap score 67% · 2 of 3 zones OK"**. When zone weights differ, the two numbers differ; show both so the weighted number does not hide a missing critical item.

## 2. Zone statuses
- **OK**: the zone looks like the standard.
- **Missing**: the item is not in its zone and was not found elsewhere in the photo. (It may be outside the photo, or the app could not recognize it. Say "not found", never "gone" or "lost".)
- **Out of place**: the zone holds something that doesn't match the standard, or the item was found elsewhere in the photo (an arrow shows where). With a different-colored look-alike in the slot there is no arrow; the reason line reads "Something is here, but its color doesn't match the standard." (v2 rules: `5s-snap-v2-rules.md`.)
Missing and Out of place both count as not OK in the score and in "k of n zones OK". Do not use "wrong", "fail" or "bad". A status describes the photo, not the person.

## 3. Kaizen Report rules
1. **Like with like.** Same work area, same standard (5S), same calibration method (two-point, D6). If the before and after scale (ft/px) differ by more than 10%, show: "The camera position may have changed between clips. Compare with care."
2. **Per cycle.** The distance is per clip. Show "per clip (one cycle if the clip covers exactly one cycle)".
3. **Sign convention.** Walking distance: a decrease is an improvement and is shown as "−109 ft (−65.8%)". 5S Snap score: shown as points, "+33 points (33% → 67%)". Never call a percentage-point change a percent change.
4. **Yearly figure only on user input.** "Miles per year" = `Δft × cycles/day × days/yr ÷ 5280`, shown only when the user enters both volumes, with the assumptions printed next to it.
5. **Method caveats next to the numbers:** alignment method (automatic or by hand) for 5S Snap; "two-point calibration assumes an overhead camera and a flat floor" for distance.
6. **Narrative:** Problem → Change made → Result → Next step (**Sustain**: re-audit with 5S Snap on a schedule).
7. **Snapshot:** a saved report keeps its numbers even if a source audit or path is later deleted.

## 4. Approved short copy
- Home tagline: "5S Snap audits and spaghetti diagrams, right in your browser."
- 5S Snap result footnote: "5S Snap checks Set in Order against your standard photo. Sort, Shine and Sustain still need a walk at the gemba."
- Spaghetti footnote: "Walking distance shows motion waste for one person. It assumes an overhead camera and a flat floor."
- Report footer: "Numbers are measured from photos and video on this device. Check them at the gemba before acting."

## 5. Review checklist (used to accept the built app)
- [ ] The string "5S score" never appears without "Snap".
- [ ] Every distance has "ft" and every score has its zone count.
- [ ] The report shows "Change" with sign and both before/after values; percentage points are labelled "points".
- [ ] Caveats sit next to the numbers they qualify.

## Sources
[LEI 5S](https://www.lean.org/lexicon-terms/five-s/) · [ASQ 5S](https://asq.org/quality-resources/five-s-tutorial) · [EPA 5S](https://www.epa.gov/sustainability/lean-thinking-and-methods-5s) · [LEI Spaghetti chart](https://www.lean.org/lexicon-terms/spaghetti-chart/) · [LEI Seven wastes](https://www.lean.org/lexicon-terms/seven-wastes/) · [LEI Kaizen](https://www.lean.org/lexicon-terms/kaizen/)
