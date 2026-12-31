# Supply Capacity & Ongoing Delivery Specification (`SUPPLY_CAPACITY.md`)

## Monthly Production Capacity (Mobile Playtest Review Category)

- **Sustained Monthly Volume**: **5–8 complete original mobile playtest review datasets per month**.
- **Turnaround Per Dataset**: **48–72 hours** per complete 3-version dataset (including original mobile web game build, real Git Annotated Tag evolution, 16–24 persona reviews, 20–28 anchored issues, 8–12 automated mobile-viewport Playwright cross-version bug reproductions, paired portrait/landscape screenshots, and Draft 2020-12 schema validation).
- **Concurrent Batches**: Up to 2 independent datasets in parallel with zero code, asset, or review overlap.

## Supported Mobile Genres & Defect Coverage

1. **Portrait One-Hand Arcade / Dodge / Runner** (swipe/tap latency, rail bounds, touch click-through, cooldown debounce)
2. **Mobile Match-3 & Grid Puzzle** (drag-drop snapping, cascade deadlocks, touch target overlap on compact screens)
3. **Idle / Incremental & LiveOps Mobile UI** (safe-area modal clipping, offline timer drift, storage serialization)
4. **Card / Deckbuilder Portrait Battlers** (card fan hit-testing, hand-zone gesture conflicts, tooltip overflow)
5. **Action / Twin-Stick Mobile Web Arcade** (multi-touch virtual D-pad drift, orientation lock, background `visibilitychange` pause)

## Customizable Parameters

- **Viewport Matrix**: `390×844` (iPhone 14/15 portrait), `360×800` (compact Android), `412×915` (large Android), or `844×390` (landscape mobile).
- **Output Contracts**: JSON Schema Draft 2020-12, JSONL, Parquet/CSV conversion, or custom evaluation taxonomy fields.
- **Uniqueness Guarantee**: Every contracted dataset uses an original game concept, independent repository, fresh Git tag history, and freshly captured local Playwright evidence.
