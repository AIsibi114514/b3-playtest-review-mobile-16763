import "./styles.css";
import {
  APP_VERSION,
  createInitialState,
  finishRun,
  resetRunState,
  shiftLane,
  spawnEntity,
  tickSimulation,
  triggerDash,
} from "./engine";
import { renderTrackCanvas } from "./renderer";
import type { GameState } from "./types";

const app = document.getElementById("app") as HTMLDivElement;
const state: GameState = createInitialState();

app.innerHTML = `
  <div class="stage-wrap" data-testid="touch-stage">
    <div class="hud-top">
      <div class="hud-pill">
        <span class="hud-label">Score</span>
        <span class="hud-value" data-testid="hud-score">0</span>
      </div>
      <div class="hud-pill">
        <span class="hud-label">HP / Lane</span>
        <span class="hud-value" data-testid="hud-hp">3 · L1</span>
      </div>
      <div class="hud-pill">
        <span class="hud-label">Energy</span>
        <span class="hud-value" data-testid="hud-energy">50</span>
      </div>
      <button class="btn btn-pause" data-testid="btn-pause" aria-label="Pause">II</button>
    </div>

    <div class="hud-subbar">
      <span data-testid="hud-lane">Lane: 1</span>
      <span data-testid="hud-shield">Shield: OFF</span>
      <span data-testid="hud-timer">60.0s</span>
      <span data-testid="hud-best-score">Best: 0</span>
    </div>

    <canvas id="game-canvas" width="390" height="630"></canvas>

    <div class="overlay" data-testid="title-overlay">
      <div class="card">
        <span class="version-chip">${APP_VERSION}</span>
        <h1 class="title-logo">ThumbPulse Dodge</h1>
        <p class="subtitle">
          One-hand portrait neon runner. Swipe left/right or tap lanes to evade plasma barriers and pulse-dash through grids.
        </p>
        <div class="btn-stack">
          <button class="btn btn-primary" data-testid="btn-start">Start Run</button>
          <button class="btn" data-testid="btn-start-tutorial">Start With Touch Guide</button>
        </div>
      </div>
    </div>

    <div class="overlay tutorial-overlay hidden" data-testid="tutorial-overlay">
      <div class="card">
        <span class="version-chip">TOUCH GUIDE</span>
        <h2 style="margin: 0 0 8px;">Swipe or Tap Lanes</h2>
        <p class="subtitle">
          Swipe left/right anywhere on the highway or tap either half of the track to shift between lanes 0, 1, and 2.
        </p>
        <button class="btn btn-primary" data-testid="tutorial-dismiss">Got It — Play</button>
      </div>
    </div>

    <div class="overlay hidden" data-testid="pause-overlay">
      <div class="card">
        <span class="version-chip">PAUSED</span>
        <h2 style="margin: 0 0 12px;">Run Paused</h2>
        <p class="subtitle">Resume your neon run or finish early to record your score.</p>
        <div class="btn-stack">
          <button class="btn btn-primary" data-testid="btn-resume">Resume</button>
          <button class="btn" data-testid="btn-end-run">End Run</button>
        </div>
      </div>
    </div>

    <div class="overlay hidden" data-testid="score-overlay">
      <div class="score-modal-card" data-testid="score-modal">
        <span class="version-chip">RUN COMPLETE</span>
        <h2 style="margin: 0 0 6px;">Telemetry Summary</h2>
        <div class="stat-grid">
          <div class="stat-box">
            <div class="hud-label">Run Score</div>
            <div class="hud-value" data-testid="modal-score">0</div>
          </div>
          <div class="stat-box">
            <div class="hud-label">Best Record</div>
            <div class="hud-value" data-testid="modal-best">0</div>
          </div>
        </div>
        <div class="btn-stack">
          <button class="btn btn-primary" data-testid="btn-retry">Play Again</button>
        </div>
      </div>
    </div>
  </div>

  <div class="thumb-bar">
    <button class="btn" data-testid="btn-left">◀ Left</button>
    <button class="btn btn-dash" data-testid="btn-dash">⚡ Dash (-40)</button>
    <button class="btn" data-testid="btn-right">Right ▶</button>
  </div>
`;

const touchStage = app.querySelector('[data-testid="touch-stage"]') as HTMLDivElement;
const canvas = app.querySelector("#game-canvas") as HTMLCanvasElement;
const hudScore = app.querySelector('[data-testid="hud-score"]') as HTMLSpanElement;
const hudHp = app.querySelector('[data-testid="hud-hp"]') as HTMLSpanElement;
const hudEnergy = app.querySelector('[data-testid="hud-energy"]') as HTMLSpanElement;
const hudLane = app.querySelector('[data-testid="hud-lane"]') as HTMLSpanElement;
const hudShield = app.querySelector('[data-testid="hud-shield"]') as HTMLSpanElement;
const hudTimer = app.querySelector('[data-testid="hud-timer"]') as HTMLSpanElement;
const hudBest = app.querySelector('[data-testid="hud-best-score"]') as HTMLSpanElement;

const titleOverlay = app.querySelector('[data-testid="title-overlay"]') as HTMLDivElement;
const tutorialOverlay = app.querySelector('[data-testid="tutorial-overlay"]') as HTMLDivElement;
const pauseOverlay = app.querySelector('[data-testid="pause-overlay"]') as HTMLDivElement;
const scoreOverlay = app.querySelector('[data-testid="score-overlay"]') as HTMLDivElement;
const modalScore = app.querySelector('[data-testid="modal-score"]') as HTMLDivElement;
const modalBest = app.querySelector('[data-testid="modal-best"]') as HTMLDivElement;

const btnStart = app.querySelector('[data-testid="btn-start"]') as HTMLButtonElement;
const btnStartTut = app.querySelector('[data-testid="btn-start-tutorial"]') as HTMLButtonElement;
const btnTutDismiss = app.querySelector('[data-testid="tutorial-dismiss"]') as HTMLButtonElement;
const btnPause = app.querySelector('[data-testid="btn-pause"]') as HTMLButtonElement;
const btnResume = app.querySelector('[data-testid="btn-resume"]') as HTMLButtonElement;
const btnEndRun = app.querySelector('[data-testid="btn-end-run"]') as HTMLButtonElement;
const btnRetry = app.querySelector('[data-testid="btn-retry"]') as HTMLButtonElement;
const btnLeft = app.querySelector('[data-testid="btn-left"]') as HTMLButtonElement;
const btnDash = app.querySelector('[data-testid="btn-dash"]') as HTMLButtonElement;
const btnRight = app.querySelector('[data-testid="btn-right"]') as HTMLButtonElement;

function syncUI(): void {
  app.dataset.scene = state.scene;
  hudScore.textContent = String(state.score);
  hudHp.textContent = `${state.hp} · L${state.lane}`;
  hudEnergy.textContent = String(state.energy);
  hudEnergy.classList.toggle("negative", state.energy < 0);
  hudLane.textContent = `Lane: ${state.lane}${state.laneFrozen ? " (FROZEN)" : ""}`;
  hudShield.textContent = state.shieldActive ? "Shield: ACTIVE" : "Shield: OFF";
  hudTimer.textContent = `${(state.timeLeftMs / 1000).toFixed(1)}s`;
  hudBest.textContent = `Best: ${state.bestScoreRaw}`;
  modalScore.textContent = String(state.score);
  modalBest.textContent = state.bestScoreRaw;

  titleOverlay.classList.toggle("hidden", state.scene !== "portrait_title");
  pauseOverlay.classList.toggle("hidden", state.scene !== "pause_drawer");
  scoreOverlay.classList.toggle("hidden", state.scene !== "score_modal");

  if (state.scene === "touch_tutorial") {
    tutorialOverlay.classList.remove("hidden", "dismissed");
  } else {
    // FIX BUG-007 (v0.5.0-touch-fix): remove overlay from layout and pointer hit-testing
    tutorialOverlay.classList.add("hidden", "dismissed");
  }

  renderTrackCanvas(canvas, state);
}

// Track touch/pointer swipe and tap-half on stage
let pointerStartX: number | null = null;

// FIX BUG-002 (v0.6.0-gold): ignore pointer events on HUD buttons / overlays so pause never shifts lanes
touchStage.addEventListener("pointerdown", (e: PointerEvent) => {
  if (state.scene !== "dodge_lane" || state.paused) return;
  const target = e.target as HTMLElement;
  if (
    target.closest("button") ||
    target.closest(".hud-top") ||
    target.closest(".hud-subbar") ||
    target.closest(".overlay")
  ) {
    return;
  }
  pointerStartX = e.clientX;
});

touchStage.addEventListener("pointerup", (e: PointerEvent) => {
  if (pointerStartX === null || state.scene !== "dodge_lane" || state.paused) {
    pointerStartX = null;
    return;
  }
  const target = e.target as HTMLElement;
  if (target.closest("button") || target.closest(".hud-top") || target.closest(".overlay")) {
    pointerStartX = null;
    return;
  }
  const dx = e.clientX - pointerStartX;
  pointerStartX = null;
  if (Math.abs(dx) >= 24) {
    shiftLane(state, dx > 0 ? 1 : -1);
  } else {
    const rect = touchStage.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    shiftLane(state, relX >= rect.width / 2 ? 1 : -1);
  }
  syncUI();
});

btnStart.addEventListener("click", (e) => {
  e.stopPropagation();
  tutorialOverlay.classList.add("hidden");
  tutorialOverlay.classList.remove("dismissed");
  resetRunState(state, false);
  syncUI();
});

btnStartTut.addEventListener("click", (e) => {
  e.stopPropagation();
  tutorialOverlay.classList.remove("hidden", "dismissed");
  resetRunState(state, true);
  syncUI();
});

btnTutDismiss.addEventListener("click", (e) => {
  e.stopPropagation();
  state.tutorialDismissed = true;
  state.scene = "dodge_lane";
  tutorialOverlay.classList.add("hidden", "dismissed");
  syncUI();
});

// FIX BUG-002 (v0.6.0-gold): stop both pointerdown and click propagation on pause button
btnPause.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
});

btnPause.addEventListener("click", (e) => {
  e.stopPropagation();
  if (state.scene !== "dodge_lane") return;
  state.paused = true;
  state.scene = "pause_drawer";
  syncUI();
});

btnResume.addEventListener("click", (e) => {
  e.stopPropagation();
  if (state.scene !== "pause_drawer") return;
  state.paused = false;
  state.scene = "dodge_lane";
  syncUI();
});

btnEndRun.addEventListener("click", (e) => {
  e.stopPropagation();
  finishRun(state);
  syncUI();
});

btnRetry.addEventListener("click", (e) => {
  e.stopPropagation();
  tutorialOverlay.classList.add("hidden");
  tutorialOverlay.classList.remove("dismissed");
  resetRunState(state, false);
  syncUI();
});

btnLeft.addEventListener("click", () => {
  if (state.scene !== "dodge_lane" || state.paused) return;
  shiftLane(state, -1);
  syncUI();
});

btnRight.addEventListener("click", () => {
  if (state.scene !== "dodge_lane" || state.paused) return;
  shiftLane(state, 1);
  syncUI();
});

btnDash.addEventListener("click", () => {
  if (state.scene !== "dodge_lane" || state.paused) return;
  triggerDash(state, performance.now());
  syncUI();
});

// FIX BUG-006 (v0.6.0-gold): automatically pause run & freeze timer on mobile background transition
function handleBackgroundState(hidden: boolean): void {
  if (hidden && state.scene === "dodge_lane" && !state.paused) {
    state.paused = true;
    state.backgroundPaused = true;
    state.scene = "pause_drawer";
    state.lastCollisionEvent = "background_auto_paused";
    syncUI();
  }
}

document.addEventListener("visibilitychange", () => {
  handleBackgroundState(document.hidden);
});

window.addEventListener("pagehide", () => {
  handleBackgroundState(true);
});

let lastFrameTs = performance.now();
function loop(now: number): void {
  const dt = Math.min(50, Math.max(0, now - lastFrameTs));
  lastFrameTs = now;
  tickSimulation(state, dt);
  syncUI();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.__THUMBPULSE__ = {
  getState: () => {
    const { entities, ...rest } = state;
    return { ...rest, entityCount: entities.length };
  },
  startRun: (showTutorial = false) => {
    if (!showTutorial) {
      tutorialOverlay.classList.add("hidden");
      tutorialOverlay.classList.remove("dismissed");
    }
    resetRunState(state, showTutorial);
    syncUI();
  },
  setLaneDirect: (lane: number) => {
    state.lane = lane;
    syncUI();
  },
  spawnDeterministicObstacle: (lane?: number) => {
    spawnEntity(state, "obstacle", typeof lane === "number" ? lane : state.lane, 0.62, 0.025);
    syncUI();
  },
  spawnDeterministicShield: (lane?: number) => {
    spawnEntity(state, "shield", typeof lane === "number" ? lane : state.lane, 0.62, 0.025);
    syncUI();
  },
  stepSimulation: (frames = 10, dtMs = 16.67) => {
    for (let i = 0; i < frames; i++) {
      tickSimulation(state, dtMs);
    }
    syncUI();
  },
  finishRunWithScore: (score: number) => {
    finishRun(state, score);
    syncUI();
  },
  simulateBackgroundVisibility: (hidden: boolean) => {
    handleBackgroundState(hidden);
  },
};

syncUI();
