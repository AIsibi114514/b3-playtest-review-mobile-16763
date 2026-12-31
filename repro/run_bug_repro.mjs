import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const GAME_NODE_MODULES = path.join(REPO_ROOT, "game-target", "node_modules");
const WORKTREE_ROOT = path.join(REPO_ROOT, ".tmp-worktrees");
const SCREENSHOT_DIR = path.join(__dirname, "screenshots");
const REPORT_PATH = path.join(__dirname, "repro-report.json");

const TAGS = ["v0.4.0-mobile-beta", "v0.5.0-touch-fix", "v0.6.0-gold"];
const IS_WIN = process.platform === "win32";
const NPM_CMD = IS_WIN ? "npm.cmd" : "npm";

function git(args, cwd = REPO_ROOT) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function getTagCommit(tag) {
  return git(["rev-parse", `${tag}^{commit}`]);
}

function mimeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".js" || ext === ".mjs") return "application/javascript; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".png") return "image/png";
  return "application/octet-stream";
}

function startStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.join(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      res.writeHead(200, { "Content-Type": mimeFor(filePath) });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function runNpm(args, cwd) {
  if (IS_WIN) {
    execFileSync("cmd.exe", ["/d", "/s", "/c", NPM_CMD, ...args], { cwd, stdio: "pipe" });
  } else {
    execFileSync(NPM_CMD, args, { cwd, stdio: "pipe" });
  }
}

function ensureCleanWorktree(tag) {
  fs.mkdirSync(WORKTREE_ROOT, { recursive: true });
  const wtPath = path.join(WORKTREE_ROOT, tag);
  if (fs.existsSync(wtPath)) {
    try {
      git(["worktree", "remove", "--force", wtPath]);
    } catch {
      fs.rmSync(wtPath, { recursive: true, force: true });
    }
  }
  git(["worktree", "add", "--detach", wtPath, tag]);
  const wtGame = path.join(wtPath, "game-target");
  const wtModules = path.join(wtGame, "node_modules");
  if (fs.existsSync(GAME_NODE_MODULES) && !fs.existsSync(wtModules)) {
    fs.symlinkSync(GAME_NODE_MODULES, wtModules, IS_WIN ? "junction" : "dir");
  } else if (!fs.existsSync(wtModules)) {
    runNpm(["ci"], wtGame);
  }
  runNpm(["run", "build"], wtGame);
  return path.join(wtGame, "dist");
}

function cleanupWorktrees() {
  if (!fs.existsSync(WORKTREE_ROOT)) return;
  for (const tag of TAGS) {
    const wtPath = path.join(WORKTREE_ROOT, tag);
    if (fs.existsSync(wtPath)) {
      try {
        git(["worktree", "remove", "--force", wtPath]);
      } catch {
        fs.rmSync(wtPath, { recursive: true, force: true });
      }
    }
  }
  try {
    fs.rmSync(WORKTREE_ROOT, { recursive: true, force: true });
    git(["worktree", "prune"]);
  } catch {
    // ignore cleanup warnings
  }
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function withMobilePage(browser, url, fn) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  await page.goto(url, { waitUntil: "networkidle" });
  const result = await fn(page);
  await context.close();
  return { result, consoleErrors, pageErrors };
}

async function runCase(browser, servers, spec) {
  const buggyTag = spec.buggyTag;
  const fixedTag = "v0.6.0-gold";
  const buggyShotRel = `repro/screenshots/${spec.id}_buggy.png`;
  const fixedShotRel = `repro/screenshots/${spec.id}_fixed.png`;

  const buggyRun = await withMobilePage(browser, servers[buggyTag].url, async (page) => {
    const obs = await spec.execute(page);
    await page.screenshot({ path: path.join(REPO_ROOT, buggyShotRel) });
    return obs;
  });

  const fixedRun = await withMobilePage(browser, servers[fixedTag].url, async (page) => {
    const obs = await spec.execute(page);
    await page.screenshot({ path: path.join(REPO_ROOT, fixedShotRel) });
    return obs;
  });

  const repro = spec.assertBuggy(buggyRun.result);
  const fixed = spec.assertFixed(fixedRun.result);
  const consoleErrors = buggyRun.consoleErrors.length + fixedRun.consoleErrors.length;
  const pageErrors = buggyRun.pageErrors.length + fixedRun.pageErrors.length;
  const passed = repro && fixed && consoleErrors === 0 && pageErrors === 0;

  return {
    bug_id: spec.id,
    scene_id: spec.scene,
    ui_selector: spec.selector,
    buggy_tag: buggyTag,
    buggy_commit: getTagCommit(buggyTag),
    fixed_tag: fixedTag,
    fixed_commit: getTagCommit(fixedTag),
    repro,
    fixed,
    passed,
    console_errors: consoleErrors,
    page_errors: pageErrors,
    buggy_observation: buggyRun.result,
    fixed_observation: fixedRun.result,
    buggy_screenshot: buggyShotRel,
    fixed_screenshot: fixedShotRel,
  };
}

const BUG_SPECS = [
  {
    id: "BUG-001",
    buggyTag: "v0.4.0-mobile-beta",
    scene: "dodge_lane",
    selector: '[data-testid="touch-stage"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      // Two rapid right-lane swipes past right boundary (lane 1 -> 2 -> 3)
      await page.click('[data-testid="btn-right"]');
      await page.click('[data-testid="btn-right"]');
      const afterOverflow = await page.evaluate(() => window.__THUMBPULSE__.getState());
      // Attempt returning left to verify whether control is frozen
      await page.click('[data-testid="btn-left"]');
      const afterRecoverAttempt = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        laneAfterOverflow: afterOverflow.lane,
        laneFrozenAfterOverflow: afterOverflow.laneFrozen,
        laneAfterRecoverLeft: afterRecoverAttempt.lane,
        laneFrozenAfterRecover: afterRecoverAttempt.laneFrozen,
      };
    },
    assertBuggy: (o) => o.laneAfterOverflow === 3 && o.laneFrozenAfterOverflow === true && o.laneAfterRecoverLeft === 3,
    assertFixed: (o) => o.laneAfterOverflow === 2 && o.laneFrozenAfterOverflow === false && o.laneAfterRecoverLeft === 1,
  },
  {
    id: "BUG-002",
    buggyTag: "v0.5.0-touch-fix",
    scene: "dodge_lane",
    selector: '[data-testid="btn-pause"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      const before = await page.evaluate(() => window.__THUMBPULSE__.getState());
      await page.tap('[data-testid="btn-pause"]');
      const after = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        laneBefore: before.lane,
        laneAfterPauseTap: after.lane,
        sceneAfterPauseTap: after.scene,
      };
    },
    assertBuggy: (o) => o.sceneAfterPauseTap === "pause_drawer" && o.laneBefore === 1 && o.laneAfterPauseTap === 2,
    assertFixed: (o) => o.sceneAfterPauseTap === "pause_drawer" && o.laneBefore === 1 && o.laneAfterPauseTap === 1,
  },
  {
    id: "BUG-003",
    buggyTag: "v0.5.0-touch-fix",
    scene: "dodge_lane",
    selector: '[data-testid="btn-dash"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      const before = await page.evaluate(() => window.__THUMBPULSE__.getState());
      // Rapid double-tap on virtual dash button
      await page.tap('[data-testid="btn-dash"]');
      await page.tap('[data-testid="btn-dash"]');
      const after = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        energyBefore: before.energy,
        energyAfterDoubleTap: after.energy,
      };
    },
    assertBuggy: (o) => o.energyBefore === 50 && o.energyAfterDoubleTap === -30 && o.energyAfterDoubleTap < 0,
    assertFixed: (o) => o.energyBefore === 50 && o.energyAfterDoubleTap === 10 && o.energyAfterDoubleTap >= 0,
  },
  {
    id: "BUG-004",
    buggyTag: "v0.4.0-mobile-beta",
    scene: "score_modal",
    selector: '[data-testid="score-modal"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      await page.evaluate(() => window.__THUMBPULSE__.finishRunWithScore(180));
      await page.waitForSelector('[data-testid="score-modal"]', { state: "visible" });
      return await page.evaluate(() => {
        const modal = document.querySelector('[data-testid="score-modal"]');
        const rect = modal.getBoundingClientRect();
        return {
          viewportWidth: window.innerWidth,
          docScrollWidth: document.documentElement.scrollWidth,
          modalWidth: Math.round(rect.width),
          modalRight: Math.round(rect.right),
        };
      });
    },
    assertBuggy: (o) => o.modalWidth > 390 && o.modalRight > 390,
    assertFixed: (o) => o.modalWidth <= 390 && o.docScrollWidth <= 390 && o.modalRight <= 390,
  },
  {
    id: "BUG-005",
    buggyTag: "v0.5.0-touch-fix",
    scene: "dodge_lane",
    selector: '[data-testid="hud-shield"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      await page.evaluate(() => {
        window.__THUMBPULSE__.spawnDeterministicShield(1);
        window.__THUMBPULSE__.stepSimulation(10, 16.67);
      });
      const afterShield = await page.evaluate(() => window.__THUMBPULSE__.getState());
      await page.evaluate(() => {
        window.__THUMBPULSE__.spawnDeterministicObstacle(1);
        window.__THUMBPULSE__.stepSimulation(10, 16.67);
      });
      const afterHit = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        shieldAcquired: afterShield.shieldActive,
        hpBeforeHit: afterShield.hp,
        hpAfterHit: afterHit.hp,
        shieldAfterHit: afterHit.shieldActive,
        lastEvent: afterHit.lastCollisionEvent,
      };
    },
    assertBuggy: (o) => o.shieldAcquired === true && o.hpBeforeHit === 3 && o.hpAfterHit === 2,
    assertFixed: (o) =>
      o.shieldAcquired === true &&
      o.hpBeforeHit === 3 &&
      o.hpAfterHit === 3 &&
      o.shieldAfterHit === false &&
      o.lastEvent === "shield_blocked_obstacle",
  },
  {
    id: "BUG-006",
    buggyTag: "v0.5.0-touch-fix",
    scene: "pause_drawer",
    selector: '[data-testid="hud-timer"]',
    execute: async (page) => {
      await page.click('[data-testid="btn-start"]');
      await page.evaluate(() => window.__THUMBPULSE__.simulateBackgroundVisibility(true));
      const atBg = await page.evaluate(() => window.__THUMBPULSE__.getState());
      await page.waitForTimeout(450);
      const afterWait = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        sceneAtBg: atBg.scene,
        pausedAtBg: atBg.paused,
        timeAtBgMs: Math.round(atBg.timeLeftMs),
        timeAfterWaitMs: Math.round(afterWait.timeLeftMs),
        drainedMs: Math.round(atBg.timeLeftMs - afterWait.timeLeftMs),
      };
    },
    assertBuggy: (o) => o.pausedAtBg === false && o.drainedMs >= 200,
    assertFixed: (o) => o.sceneAtBg === "pause_drawer" && o.pausedAtBg === true && o.drainedMs === 0,
  },
  {
    id: "BUG-007",
    buggyTag: "v0.4.0-mobile-beta",
    scene: "touch_tutorial",
    selector: '[data-testid="tutorial-dismiss"]',
    execute: async (page) => {
      await page.tap('[data-testid="btn-start-tutorial"]');
      await page.waitForSelector('[data-testid="tutorial-dismiss"]', { state: "visible" });
      await page.tap('[data-testid="tutorial-dismiss"]');
      const hitInfo = await page.evaluate(() => {
        const el = document.elementFromPoint(310, 420);
        return {
          hitTarget: el ? el.getAttribute("data-testid") || el.id || el.tagName : "none",
          blockedByTutorialOverlay: Boolean(el && el.closest('[data-testid="tutorial-overlay"]')),
        };
      });
      await page.touchscreen.tap(310, 420);
      const afterTap = await page.evaluate(() => window.__THUMBPULSE__.getState());
      return {
        hitTargetAtStageRight: hitInfo.hitTarget,
        blockedByTutorialOverlay: hitInfo.blockedByTutorialOverlay,
        laneAfterStageRightTap: afterTap.lane,
      };
    },
    assertBuggy: (o) => o.blockedByTutorialOverlay === true && o.laneAfterStageRightTap === 1,
    assertFixed: (o) => o.blockedByTutorialOverlay === false && o.hitTargetAtStageRight === "game-canvas" && o.laneAfterStageRightTap === 2,
  },
  {
    id: "BUG-008",
    buggyTag: "v0.5.0-touch-fix",
    scene: "score_modal",
    selector: '[data-testid="hud-best-score"]',
    execute: async (page) => {
      await page.evaluate(() => {
        window.localStorage.setItem("thumbpulse_best_score", "120");
      });
      await page.reload({ waitUntil: "networkidle" });
      await page.click('[data-testid="btn-start"]');
      await page.evaluate(() => window.__THUMBPULSE__.finishRunWithScore(50));
      const after = await page.evaluate(() => ({
        bestScoreRaw: window.__THUMBPULSE__.getState().bestScoreRaw,
        storedRaw: window.localStorage.getItem("thumbpulse_best_score"),
        hudText: document.querySelector('[data-testid="hud-best-score"]')?.textContent ?? "",
      }));
      return after;
    },
    assertBuggy: (o) => o.bestScoreRaw === "12050" && o.storedRaw === "12050",
    assertFixed: (o) => o.bestScoreRaw === "120" && o.storedRaw === "120",
  },
];

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const servers = {};
  let browser;
  try {
    console.log("[repro] Preparing git worktrees & building all 3 tagged releases...");
    for (const tag of TAGS) {
      const distDir = ensureCleanWorktree(tag);
      const srv = await startStaticServer(distDir);
      servers[tag] = srv;
      console.log(`  - ${tag} (${getTagCommit(tag).slice(0, 10)}) built & served on local-port:${srv.port}`);
    }

    browser = await launchBrowser();
    const results = [];
    for (const spec of BUG_SPECS) {
      const res = await runCase(browser, servers, spec);
      results.push(res);
      const mark = res.passed ? "PASS" : "FAIL";
      console.log(
        `  [${mark}] ${res.bug_id} (${res.buggy_tag} -> ${res.fixed_tag}) | scene=${res.scene_id} | repro=${res.repro} fixed=${res.fixed} errs=${res.console_errors + res.page_errors}`
      );
    }

    const totalPassed = results.filter((r) => r.passed).length;
    const totalConsoleErrors = results.reduce((s, r) => s + r.console_errors + r.page_errors, 0);
    const report = {
      generated_at_utc: new Date().toISOString(),
      viewport: "390x844",
      mobile_context: { isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
      tags: Object.fromEntries(TAGS.map((t) => [t, getTagCommit(t)])),
      summary: {
        total_bugs: results.length,
        passed_bugs: totalPassed,
        total_screenshots: results.length * 2,
        total_errors: totalConsoleErrors,
        all_passed: totalPassed === results.length && totalConsoleErrors === 0,
      },
      results,
    };

    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(
      `[repro] Summary: ${totalPassed}/${results.length} cross-version mobile repros PASSED | screenshots=${results.length * 2} | console_errors=${totalConsoleErrors}`
    );
    if (!report.summary.all_passed) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    for (const srv of Object.values(servers)) {
      await new Promise((r) => srv.server.close(r));
    }
    cleanupWorktrees();
  }
}

main().catch((err) => {
  console.error("[repro] Fatal error:", err);
  cleanupWorktrees();
  process.exit(1);
});
