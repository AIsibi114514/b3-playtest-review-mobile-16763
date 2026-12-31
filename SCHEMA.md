# Data Structure & Schema Specification (`SCHEMA.md`)

All dataset files in `reviews/` conform strictly to **JSON Schema Draft 2020-12** (`reviews/schema/*.schema.json`) and are programmatically validated by `repro/verify_reviews.mjs` using `ajv/dist/2020`.

## 1. Mobile Scene Enumeration (`scene_id`)

Every playtest session and every issue/bug record is anchored to one of five concrete portrait mobile scenes (`390×844`):

| `scene_id` | DOM State (`#app[data-scene]`) | Description |
| :--- | :--- | :--- |
| `portrait_title` | `data-scene="portrait_title"` | Launch title overlay with direct run and touch-guide entry buttons |
| `touch_tutorial` | `data-scene="touch_tutorial"` | First-run onboarding overlay explaining swipe/tap lane steering |
| `dodge_lane` | `data-scene="dodge_lane"` | Active 3-lane vertical neon highway (`lane ∈ {0,1,2}`), HUD top/subbar, bottom thumb bar |
| `pause_drawer` | `data-scene="pause_drawer"` | Pause overlay triggered manually (`btn-pause`) or via mobile background lifecycle |
| `score_modal` | `data-scene="score_modal"` | End-of-run telemetry summary displaying Run Score and persisted Best Record |

## 2. Mobile Playtest Persona Enumeration (`persona_id`)

| `persona_id` | Focus Area |
| :--- | :--- |
| `onehand_commuter` | Single-thumb lateral swiping, outer rail ergonomics, pause accessibility during commute |
| `thumb_speedrunner` | Rapid multi-tap Dash cadence, shield timing, energy/HP economy accuracy |
| `compact_screen_qa` | `390×844` portrait layout safe-areas, horizontal overflow checks, score persistence |
| `casual_mobile` | First-run touch onboarding comprehension, tutorial dismissal, forgiving recovery |
| `touch_a11y_tester` | `>= 44px` touch target spacing, visual contrast, feedback legibility |
| `lifecycle_qa` | Mobile tab switching, `visibilitychange` / `pagehide` auto-pause & timer freeze |

## 3. Dataset Files & Schemas

### 3.1 `reviews/playtest_sessions.jsonl`
- **Format**: UTF-8 JSON Lines (16 records: 5 on `v0.4.0-mobile-beta`, 5 on `v0.5.0-touch-fix`, 6 on `v0.6.0-gold`).
- **Schema**: `reviews/schema/playtest_session.schema.json`
- **Key Fields**:
  - `session_id` (`PT-001`..`PT-016`), `persona_id`, `persona_label`
  - `git_tag` + `commit_sha` (exact 40-char Git commit verified via `git rev-parse <tag>^{commit}`)
  - `scene_id`, `viewport` (`"390x844"`), `input_mode`, `duration_sec`, `completed_run`
  - `ratings`: `{ touch_feel, portrait_fit, stability, overall }` (scale `1.0`–`5.0`)
  - `observed_issue_ids`, `review_summary`, `actionable_feedback`

### 3.2 `reviews/issues_and_bugs.json`
- **Format**: JSON Array (20 records: `BUG-001`..`BUG-008` automated cross-version mobile defects + `UX-009`..`UX-020` portrait UX ergonomics/clarity findings).
- **Schema**: `reviews/schema/issue_bug.schema.json`
- **Severity Scale**: `P0` (run-blocking crash/freeze/core-mechanic broken), `P1` (major functional/layout/data defect), `P2` (moderate UX friction), `P3` (minor polish).
- **Anchoring**: Every record binds `git_tag`, `commit_sha`, `fixed_in_tag`, `fixed_commit_sha`, `scene_id`, `ui_selector`, `viewport`, reproducible steps, expected/actual behavior, root cause, and for all 8 automated bugs, exact paired `evidence_screenshots` (`repro/screenshots/BUG-00X_buggy.png` and `BUG-00X_fixed.png`).

### 3.3 `reviews/version_diff_matrix.json`
- **Format**: JSON Object summarizing per-version session counts, completion rate, exact 2-decimal arithmetic means (`avg_touch_feel`, `avg_portrait_fit`, `avg_stability`, `avg_overall`), open P0/P1 counts (`6 -> 5 -> 0`), and fixed bug IDs.
- **Schema**: `reviews/schema/version_diff.schema.json`
- **Cross-Validation**: `repro/verify_reviews.mjs` recomputes every version average directly from `playtest_sessions.jsonl` and cross-checks `repro/repro-report.json` + all 16 `390×844` PNG headers.
