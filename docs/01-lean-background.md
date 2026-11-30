# 01 — Lean Background: 5S, Spaghetti Diagrams, and the 8 Wastes

> Audience: the agents who will design the UI wording, the scoring model, and the Kaizen Report.
> Goal: make sure Gemba Lens uses Lean vocabulary correctly and stays honest about what a camera can and cannot measure.

## 1. Gemba and Kaizen (the framing for the whole app)

- **Gemba** (現場) means "the actual place," where value is created (the shop floor, the lab, the warehouse aisle). Lean practitioners "go to the gemba" to observe the work directly instead of relying on reports. *Gemba Lens* is a tool you carry to the gemba.
- **Kaizen** means continuous improvement: small, frequent changes made by the people who do the work. A *kaizen event* typically measures a **before** state, changes the process or layout, and measures the **after** state. The Kaizen Report in Gemba Lens is that before/after comparison.

## 2. 5S

**Lean Enterprise Institute (LEI) Lexicon** defines 5S as five related terms, beginning with an S sound, that describe workplace practices conducive to visual control and lean production. LEI notes they "often are translated into English as Sort, Straighten, Shine, Standardize, and Sustain." ASQ and the U.S. EPA use the more common modern wording:

| # | Japanese | English (ASQ / EPA) | What it means at the gemba | Can Gemba Lens see it? |
|---|----------|---------------------|-----------------------------|------------------------|
| 1 | **Seiri** | **Sort** | Remove what is not needed from the area. | **Partly.** Unexpected objects in the image are detectable as change outside the defined zones (optional "clutter" check). |
| 2 | **Seiton** | **Set in Order** | "A place for everything and everything in its place." EPA: arrange items so they are easy to use, and label them so they are easy to find and put away (floor paint, shadow boards, outlines). | **Yes, this is the core of 5S Snap.** Each named zone is a "home location"; the app checks whether its item is present (OK), missing, or out of place. |
| 3 | **Seiso** | **Shine** | Clean and inspect. Cleaning is inspection. | **Weakly.** Large spills or debris show up as change, but the app cannot judge cleanliness reliably. |
| 4 | **Seiketsu** | **Standardize** | Make 1–3 routine: assign responsibilities, build them into daily work, and check them (EPA). | **Yes, indirectly.** The saved **standard photo + zones** *is* the visual standard. Repeated audits measure how well it holds. |
| 5 | **Shitsuke** | **Sustain** | Keep the discipline over time with audits, leadership, and habits. | **Yes, as a trend.** The audit history per work area shows whether the score is holding. |

Notes for the team:

- EPA describes 5S as **cyclical** (sort → set in order → shine → standardize → sustain → repeat). The library-per-work-area design supports that cycle.
- Some organizations use **6S** (adding **Safety**). If the UI mentions 6S, treat Safety as a manual checklist item, not a vision result.
- **Be honest in the UI:** a traditional 5S audit scores each S on a checklist, often 0–5 per S. Gemba Lens computes a **visual Set-in-Order / Standardize compliance score** from photos. Call it the "5S Snap score" and explain how it is computed (see `03-5s-snap-pipeline.md`), not "your 5S score."

## 3. Spaghetti diagram

- **LEI Lexicon (Spaghetti Chart):** "A diagram of the path taken by a product as it travels through the steps along a value stream. So called because in a mass production organization the product's route often looks like a plate of spaghetti."
- In practice, the same technique is used to trace a **person's** walking path during a task (an operator, a nurse, a picker). An observer traditionally draws it by hand on a floor plan while timing the task. The tangle of lines makes motion waste visible, and the total distance is estimated by measuring the lines.
- **What Gemba Lens adds:** it automates the drawing (background subtraction plus centroid tracking), converts pixels to feet with a calibration, and adds a **heatmap** that shows where time is spent, not only where the person walked.
- **Typical kaizen use:** record the walking path → rearrange the layout (move the tool, supply, or printer closer to the point of use) → record again → report the reduction in walking distance (ft per cycle) and time.

## 4. Muda and the 8 wastes (TIMWOODS)

**LEI Lexicon (Muda):** "Any activity that consumes resources without creating value for the customer." Taiichi Ohno's seven wastes (TIMWOOD) were extended in Western practice with an eighth, **Skills** (non-utilized talent), giving **TIMWOODS**:

| Letter | Waste | Short definition | Link to Gemba Lens |
|--------|-------|------------------|--------------------|
| **T** | Transportation | Moving **materials/products/information** more than necessary. | Not the main target. (A spaghetti diagram of a *product* would measure it.) |
| **I** | Inventory | More material or WIP than needed for steady flow. Hides problems. | 5S Sort and the clutter check can surface excess stock. |
| **M** | **Motion** | Unnecessary movement of **people**: walking, reaching, bending, searching. | **Primary target of the Spaghetti Diagram tool.** Also reduced by 5S, because searching for a missing tool is motion waste. |
| **W** | Waiting | People or machines idle while waiting. | The heatmap's "dwell" hot spots can hint at waiting points. |
| **O** | Overproduction | Making more or earlier than needed. | — |
| **O** | Over-processing | More work or precision than the customer needs. | — |
| **D** | Defects | Rework and scrap. | — |
| **S** | Skills (non-utilized talent) | Not using people's knowledge and ideas. | Kaizen Reports encourage operator-led improvement. |

### Motion vs. transportation (get this right in the UI)

- **Motion** = movement of **people** (and their bodies) within the process: walking to get a tool, reaching, bending, searching. The Lean Construction Institute: "unnecessary movement or effort by people that does not add value," for example "repeatedly shuttl[ing] across a room to retrieve materials stored away from their workstation."
- **Transportation** = moving **things** (materials, WIP, information) between locations.
- Countermeasures for motion (theleanway.net summary of common practice): a well-organized workspace (that is, 5S), placing equipment near the point of use, and ergonomic placement. **This is why the two tools belong together.** 5S fixes *where things live*, and the spaghetti diagram measures *how far people walk because of where things live*.

## 5. How the Lean concepts map to the app's data

| Lean concept | App entity |
|--------------|-----------|
| Gemba / work area | `workAreas` record (one per physical area) |
| Visual standard (Set in Order / Standardize) | `standards` record: standard photo + named zones |
| 5S audit | `audits` record: aligned audit photo + per-zone status + score |
| Spaghetti diagram | `paths` record: calibrated path points + distance + heatmap grid |
| Kaizen before/after | `reports` record: links to before/after audits and paths + deltas |

## 6. Suggested KPI definitions for the Kaizen Report

- **5S Snap score (%)** = `100 × (zones OK) / (total zones)`, optionally weighted per zone (critical tool = weight 3). Show the counts too, e.g. "OK 9, missing 2, out of place 1."
- **Walking distance per cycle (ft)** = calibrated path length for one observed task cycle.
- **Δ distance** = `before − after` (ft) and `%` reduction. Optionally annualize: `Δft × cycles/day × days/year ÷ 5280` = **miles saved per year**, a figure managers respond to.
- **Time** (seconds per cycle) from path timestamps, if the clip covers one cycle.

## Sources

- Lean Enterprise Institute, Lexicon: *5S* — https://www.lean.org/lexicon-terms/five-s/
- Lean Enterprise Institute, Lexicon: *Spaghetti Chart* — https://www.lean.org/lexicon-terms/spaghetti-chart/
- Lean Enterprise Institute, Lexicon: *Muda, Mura, Muri* — https://www.lean.org/lexicon-terms/muda-mura-muri/
- ASQ, *What are the Five S's of Lean* — https://asq.org/quality-resources/five-s-tutorial
- U.S. EPA, *Lean Thinking and Methods: 5S* — https://www.epa.gov/sustainability/lean-thinking-and-methods-5s
- Lean Construction Institute, *The 8 Wastes of Lean* — https://leanconstruction.org/lean-topics/8-wastes-of-lean/
- The Lean Way, *The 8 Wastes of Lean* (TIMWOODS overview) — https://theleanway.net/The-8-Wastes-of-Lean
