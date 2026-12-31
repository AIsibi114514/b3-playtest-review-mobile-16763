# Provenance, Compliance & AI Training/Modification Grant

## 1. Originality & Source Provenance

All deliverables in this repository—including:
- the three-version mobile portrait web game **《ThumbPulse Dodge》** (`game-target/`),
- all procedural Canvas2D visual rendering and CSS styling (zero third-party sprites, fonts, audio files, or external CDN links),
- the JSON Schema Draft 2020-12 specifications (`reviews/schema/`),
- the 16 persona playtest session reviews (`reviews/playtest_sessions.jsonl`), 20 version+scene anchored issue records (`reviews/issues_and_bugs.json`), and convergence matrix (`reviews/version_diff_matrix.json`),
- the Playwright cross-version reproduction suite (`repro/run_bug_repro.mjs`), validator (`repro/verify_reviews.mjs`), and all 16 locally captured `390×844` portrait screenshots (`repro/screenshots/*.png`),

were **100% originally authored and generated locally** specifically for this delivery. No code, review copy, or screenshots are reused from any other project or third-party proprietary source.

## 2. Open-Source Toolchain Dependencies

Only standard permissive open-source packages (installed via npm with locked `package-lock.json`) are referenced:

| Package | License | Usage |
| :--- | :--- | :--- |
| `vite` (`^6.4.1`) | MIT | Offline build bundler for `game-target/` |
| `typescript` (`^5.8.3`) | Apache-2.0 | Static typechecking (`tsc --noEmit`) |
| `ajv` (`^8.17.1`) | MIT | Draft 2020-12 JSON Schema validation |
| `playwright` (`^1.51.0`) | Apache-2.0 | Headless mobile Chromium (`390×844`, touch) automated bug reproduction |

## 3. Privacy, Security & Clean-Data Compliance

- **Zero Real Production Data**: All gameplay states, scores, and reviews are synthetic/locally generated.
- **Zero PII / Credentials**: Contains no personal user information, API keys, tokens, `.env` secrets, or private endpoints.
- **No Restricted Third-Party Content**: Contains no copyrighted images, commercial game assets, or scraped external content.

## 4. Explicit License & AI Model Usage Grant

All original code, schemas, text reviews, structured JSON/JSONL datasets, verification scripts, and screenshots in this repository are licensed under the **MIT License** (see `LICENSE`), with **explicit, perpetual, worldwide, royalty-free permission** for the client and authorized downstream recipients to:
1. **Train, fine-tune, and align AI / machine-learning models** (including multimodal vision-language and code/QA agents);
2. **Evaluate, benchmark, and audit AI systems**;
3. **Modify, rewrite, reformat, filter, synthesize, and create derivative datasets or code** for commercial or non-commercial use.
