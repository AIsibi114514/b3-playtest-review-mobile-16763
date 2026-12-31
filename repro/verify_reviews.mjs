import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const REVIEWS_DIR = path.join(REPO_ROOT, "reviews");
const SCHEMA_DIR = path.join(REVIEWS_DIR, "schema");
const REPRO_REPORT_PATH = path.join(__dirname, "repro-report.json");
const VERIFY_REPORT_PATH = path.join(__dirname, "verify-report.json");

const NEGATIVE_MODE = process.argv.includes("--self-test-negative");
const TAGS = ["v0.4.0-mobile-beta", "v0.5.0-touch-fix", "v0.6.0-gold"];

function git(args) {
  return execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim();
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readJsonl(filePath) {
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

function verifyPngHeader(absPath, expectedW = 390, expectedH = 844) {
  if (!fs.existsSync(absPath)) {
    return { ok: false, reason: "missing_file" };
  }
  const buf = fs.readFileSync(absPath);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return { ok: false, reason: "invalid_png_magic" };
  }
  if (buf.length < 1024) {
    return { ok: false, reason: `file_too_small_${buf.length}` };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== expectedW || height !== expectedH) {
    return { ok: false, reason: `unexpected_dims_${width}x${height}` };
  }
  return { ok: true, width, height, bytes: buf.length };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function validateDataset({ sessions, issues, matrix, reproReport, tagCommits }) {
  const errors = [];
  const ajv = new Ajv2020({ allErrors: true, strict: false });

  const validateSession = ajv.compile(readJson(path.join(SCHEMA_DIR, "playtest_session.schema.json")));
  const validateIssue = ajv.compile(readJson(path.join(SCHEMA_DIR, "issue_bug.schema.json")));
  const validateMatrix = ajv.compile(readJson(path.join(SCHEMA_DIR, "version_diff.schema.json")));

  // CHK-02: Draft 2020-12 Schema checks
  let schemaErrors = 0;
  sessions.forEach((s, idx) => {
    if (!validateSession(s)) {
      schemaErrors += 1;
      errors.push(`session[${idx}] schema error: ${ajv.errorsText(validateSession.errors)}`);
    }
  });
  issues.forEach((it, idx) => {
    if (!validateIssue(it)) {
      schemaErrors += 1;
      errors.push(`issue[${idx}] schema error: ${ajv.errorsText(validateIssue.errors)}`);
    }
  });
  if (!validateMatrix(matrix)) {
    schemaErrors += 1;
    errors.push(`version_diff_matrix schema error: ${ajv.errorsText(validateMatrix.errors)}`);
  }

  // CHK-03: Real git rev-parse Tag & SHA alignment
  for (const s of sessions) {
    if (tagCommits[s.git_tag] !== s.commit_sha) {
      errors.push(`session ${s.session_id} commit_sha mismatch for ${s.git_tag}`);
    }
  }
  for (const it of issues) {
    if (tagCommits[it.git_tag] !== it.commit_sha) {
      errors.push(`issue ${it.issue_id} commit_sha mismatch for ${it.git_tag}`);
    }
    if (it.fixed_in_tag && tagCommits[it.fixed_in_tag] !== it.fixed_commit_sha) {
      errors.push(`issue ${it.issue_id} fixed_commit_sha mismatch for ${it.fixed_in_tag}`);
    }
  }
  for (const v of matrix.versions) {
    if (tagCommits[v.git_tag] !== v.commit_sha) {
      errors.push(`matrix version ${v.git_tag} commit_sha mismatch`);
    }
  }

  // CHK-04: Ratings mean cross-check & repro report / PNG header integrity
  for (const v of matrix.versions) {
    const subset = sessions.filter((s) => s.git_tag === v.git_tag);
    if (subset.length !== v.session_count) {
      errors.push(`matrix session_count mismatch for ${v.git_tag}: expected ${subset.length}, got ${v.session_count}`);
      continue;
    }
    const comp = round2(subset.filter((s) => s.completed_run).length / subset.length);
    const avgTouch = round2(subset.reduce((a, s) => a + s.ratings.touch_feel, 0) / subset.length);
    const avgFit = round2(subset.reduce((a, s) => a + s.ratings.portrait_fit, 0) / subset.length);
    const avgStab = round2(subset.reduce((a, s) => a + s.ratings.stability, 0) / subset.length);
    const avgAll = round2(subset.reduce((a, s) => a + s.ratings.overall, 0) / subset.length);

    if (comp !== v.completion_rate) errors.push(`${v.git_tag} completion_rate mismatch: ${comp} != ${v.completion_rate}`);
    if (avgTouch !== v.avg_touch_feel) errors.push(`${v.git_tag} avg_touch_feel mismatch: ${avgTouch} != ${v.avg_touch_feel}`);
    if (avgFit !== v.avg_portrait_fit) errors.push(`${v.git_tag} avg_portrait_fit mismatch: ${avgFit} != ${v.avg_portrait_fit}`);
    if (avgStab !== v.avg_stability) errors.push(`${v.git_tag} avg_stability mismatch: ${avgStab} != ${v.avg_stability}`);
    if (avgAll !== v.avg_overall) errors.push(`${v.git_tag} avg_overall mismatch: ${avgAll} != ${v.avg_overall}`);
  }

  // Cross-check automated bugs & PNG files
  const autoIssues = issues.filter((i) => i.automated_repro);
  const pngChecks = [];
  if (!reproReport?.summary?.all_passed || reproReport.summary.passed_bugs !== 8) {
    errors.push("repro-report.json does not report 8/8 passed bugs");
  }
  for (const bug of autoIssues) {
    const match = (reproReport.results || []).find((r) => r.bug_id === bug.issue_id);
    if (!match || !match.passed) {
      errors.push(`automated issue ${bug.issue_id} not passed in repro-report.json`);
    }
    if (bug.evidence_screenshots.length !== 2) {
      errors.push(`automated issue ${bug.issue_id} must reference 2 screenshots`);
    }
    for (const relShot of bug.evidence_screenshots) {
      const check = verifyPngHeader(path.join(REPO_ROOT, relShot), 390, 844);
      pngChecks.push({ file: relShot, ...check });
      if (!check.ok) {
        errors.push(`screenshot ${relShot} failed PNG check: ${check.reason}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    schema_errors: schemaErrors,
    total_sessions: sessions.length,
    total_issues: issues.length,
    automated_bugs: autoIssues.length,
    png_verified: pngChecks.filter((p) => p.ok).length,
    errors,
  };
}

function main() {
  const tagCommits = {};
  for (const tag of TAGS) {
    const tagType = git(["cat-file", "-t", tag]);
    if (tagType !== "tag") {
      throw new Error(`Expected annotated git tag for ${tag}, got ${tagType}`);
    }
    tagCommits[tag] = git(["rev-parse", `${tag}^{commit}`]);
  }

  const sessions = readJsonl(path.join(REVIEWS_DIR, "playtest_sessions.jsonl"));
  const issues = readJson(path.join(REVIEWS_DIR, "issues_and_bugs.json"));
  const matrix = readJson(path.join(REVIEWS_DIR, "version_diff_matrix.json"));
  const reproReport = readJson(REPRO_REPORT_PATH);

  if (NEGATIVE_MODE) {
    // CHK-05: intentionally tamper tag SHA & average rating to prove validator catches anomalies
    const tamperedMatrix = structuredClone(matrix);
    tamperedMatrix.versions[0].commit_sha = "0000000000000000000000000000000000000000";
    tamperedMatrix.versions[2].avg_overall = 3.5;
    const negRes = validateDataset({
      sessions,
      issues,
      matrix: tamperedMatrix,
      reproReport,
      tagCommits,
    });
    if (negRes.ok || negRes.errors.length < 2) {
      console.error("[verify:negative] FAIL: validator failed to reject tampered dataset!");
      process.exit(2);
    }
    console.log(
      `[verify:negative] PASS (expected rejection verified): caught ${negRes.errors.length} injected errors:`
    );
    for (const e of negRes.errors) {
      console.log(`  - ${e}`);
    }
    // Exit non-zero in negative self-test as documented in CHK-05
    process.exit(1);
  }

  const res = validateDataset({ sessions, issues, matrix, reproReport, tagCommits });
  const report = {
    verified_at_utc: new Date().toISOString(),
    annotated_tags: tagCommits,
    ...res,
  };
  fs.writeFileSync(VERIFY_REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (!res.ok) {
    console.error("[verify] FAILED with errors:");
    for (const e of res.errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log(
    `[verify] PASS | schema_errors=0 | sessions=${res.total_sessions} | issues=${res.total_issues} | annotated_tags=3 | png_390x844_verified=${res.png_verified}/16 | ratings_and_repro_aligned=true`
  );
}

main();
