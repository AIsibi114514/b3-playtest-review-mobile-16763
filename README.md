# ThumbPulse Dodge — Mobile Portrait Playtest Review Dataset (B3 · Mobile · Medium)

A 100% original, self-contained **Mobile Playtest Review (试玩评审)** benchmark package built around the portrait one-hand touch neon arcade game **《ThumbPulse Dodge》** (`390×844` mobile viewport, `isMobile: true`, `hasTouch: true`). Every playtest session review, anchored defect/UX issue, and automated cross-version bug reproduction binds directly to real Git Annotated Tags, 40-character commit SHAs, explicit mobile scene IDs, and DOM `data-testid` selectors.

## Repository Structure

```text
b3-playtest-review-mobile-16763/
├── README.md                              # Overview, version tags, and clean-environment commands
├── SCHEMA.md                              # Data format, scene/persona enums, and Draft 2020-12 Schema docs
├── SUPPLY_CAPACITY.md                     # Monthly production capacity & customizable mobile genres
├── LICENSE                                # MIT License
├── LICENSE_AND_PROVENANCE.md              # Provenance, zero-PII declaration, and AI training/rewrite grant
├── game-target/                           # Offline-runnable 3-version mobile portrait web game (Vite 6 + TS 5)
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── types.ts                       # SceneId enum, state types, deterministic handle contract
│       ├── engine.ts                      # 3-lane track physics, dash/shield mechanics, localStorage persistence
│       ├── renderer.ts                    # 390x844 portrait Canvas2D neon highway renderer
│       ├── styles.css                     # Portrait responsive styles, overlays, HUD layout
│       └── main.ts                        # Pointer/touch gestures, lifecycle handlers, UI binding
├── reviews/                               # Structured Mobile Playtest Review Dataset
│   ├── schema/
│   │   ├── playtest_session.schema.json   # Draft 2020-12 Schema for player reviews
│   │   ├── issue_bug.schema.json          # Draft 2020-12 Schema for version+scene anchored issues
│   │   └── version_diff.schema.json       # Draft 2020-12 Schema for cross-version convergence metrics
│   ├── playtest_sessions.jsonl            # 16 mobile persona playtest reviews (5 + 5 + 6 across 3 tags)
│   ├── issues_and_bugs.json               # 20 anchored records (BUG-001..BUG-008 + UX-009..UX-020)
│   └── version_diff_matrix.json           # Quantitative rating/completion/bug convergence across 3 tags
└── repro/                                 # Automated Cross-Version Mobile Repro & Verification Suite
    ├── package.json
    ├── package-lock.json
    ├── run_bug_repro.mjs                  # Real git worktree + Playwright 390x844 touch 8/8 repro runner
    ├── verify_reviews.mjs                 # AJV Draft 2020-12 + git tag/SHA + PNG + mean + negative self-test
    ├── repro-report.json                  # Machine-readable 8/8 reproduction evidence
    ├── verify-report.json                 # Machine-readable dataset & integrity audit report
    └── screenshots/                       # 16 real 390x844 portrait PNGs (BUG-001..008 buggy vs fixed)
```

## Real Git Annotated Tag History

| Git Annotated Tag | Commit SHA | Summary | Automated Bugs Exhibited |
| :--- | :--- | :--- | :--- |
| `v0.4.0-mobile-beta` | `07169f37849a6fee853b68481df1ce21d63d6ac7` | Initial portrait one-hand touch prototype | `BUG-001`, `BUG-002`, `BUG-003`, `BUG-004`, `BUG-007`, `BUG-008` |
| `v0.5.0-touch-fix` | `b7f49b2292f364c1c003119a18c55b06974af3b7` | Fixed `BUG-001`/`004`/`007`; added shield & background lifecycle | `BUG-002`, `BUG-003`, `BUG-005`, `BUG-006`, `BUG-008` |
| `v0.6.0-gold` | `613db0b84710b63c8204bc17fa8c2b6aeaf528c0` | Gold mobile release; all 8 defects resolved | None (`0` P0/P1 remaining) |

## Clean-Environment Reproduction Steps

Prerequisites: `Node.js >= 20.11`, `npm >= 10`, Git, and Chromium/Chrome (installable via `npx playwright install chromium` if Chrome is not preinstalled). Zero external APIs, zero Docker, zero credentials.

```bash
# 1. Install, typecheck, and build the latest mobile game target
cd game-target
npm ci
npm run typecheck
npm run build

# 2. Run 8/8 cross-version mobile (390x844, isMobile, hasTouch) Playwright bug reproductions via real git worktrees
cd ../repro
npm ci
node run_bug_repro.mjs

# 3. Validate Draft 2020-12 schemas, real Git Tag SHAs, 16 portrait PNG headers, and rating convergence
node verify_reviews.mjs

# 4. Run negative self-test (confirms tampered SHA / miscalculated averages fail with non-zero exit code)
node verify_reviews.mjs --self-test-negative
```
