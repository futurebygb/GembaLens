# Worked example: routing a HANDOFF with `needs:` to two experts

## The HANDOFF received (from opencvjs-expert, Build wave)
```
HANDOFF
status: PARTIAL
summary: 5S engine done (normalize → ORB/H → diff → zones → score) in public/js/cv/five-s.js.
  Fixtures A/B/C pass. Otsu needed clamping to [25, 40] (one big change pushed it to 72 and hid a missing tool).
artifacts: public/js/cv/five-s.js, public/js/cv/mat-scope.js
contracts: five-s.compare(stdBitmap, audBitmap, zones, opts) → { alignMethod, inliers, homography[9],
  zoneResults[{zoneId,status,changeRatio,matchScore,offset}], score, overlayBitmap }
needs:
  - to: wasm-expert  what: add RPC types '5s:align' and '5s:compare' to PROTOCOL.md and the router  why: engine must run in the worker
  - to: lean-ci-expert  what: confirm "weighted score + k of n OK" wording and the Otsu-clamp note for docs/03  why: report honesty
risks/open questions: matchTemplate misses rotations > ~30°; misplaced vs missing may confuse for rotated tools
```

## What the orchestrator does
1. **Check against the plan:** status PARTIAL is expected (needs wiring). The contract is clear, and nothing touched another agent's paths.
2. **Route `needs:` in parallel** (independent, disjoint files). One message, two Agent calls:
   > **to wasm-expert:** "Add RPC message types `5s:align` and `5s:compare` to `public/js/worker/PROTOCOL.md` and the router in `cv-worker.js`, calling opencvjs-expert's module with this contract (pasted verbatim): `five-s.compare(stdBitmap, audBitmap, zones, opts) → {…}`. Bitmaps arrive transferred, and the overlay goes back transferred. Timeout 20 s. Only edit `public/js/worker/**`. End with HANDOFF."
   >
   > **to lean-ci-expert:** "Review this wording for the results screen and report: 'Score 72% (9 of 12 zones OK; weighted)'. Also review the note 'Otsu threshold clamped to 25–40'. Is it honest and correctly termed (5S Snap score, Set in Order)? Return approved wording or edits. Only edit `docs/lean/**`. End with HANDOFF."
3. **Record the risk** (rotation) as an open item. Ask qa-test-engineer to add a rotated-tool fixture **in the next verify wave**, rather than now, to avoid churn.
4. **Decide what's not routed:** the doc change to docs/03 is owned by orchestrator/meta. Apply it after lean-ci-expert approves the wording, and cite the example that proved it.
5. **Close the loop:** when both return DONE, dispatch frontend-web-engineer to wire the results screen to `5s:compare`, with Wren's state inventory and the approved wording pasted in.

## Anti-patterns this avoids
- An expert calling another expert directly (they can't: `Agent` is disallowed).
- "See the previous HANDOFF" in a prompt (the expert has a fresh context and can't see it).
- Two experts editing `cv-worker.js` at once (file ownership: only wasm-expert).
