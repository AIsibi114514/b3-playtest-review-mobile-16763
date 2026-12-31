import type { EntityKind, GameState } from "./types";

export const APP_VERSION = "0.6.0-gold";
export const BEST_SCORE_STORAGE_KEY = "thumbpulse_best_score";
export const PLAYER_Y = 0.78;
export const DASH_COST = 40;
export const DASH_COOLDOWN_MS = 300;
export const INITIAL_ENERGY = 50;
export const INITIAL_TIME_MS = 60_000;

export function nextRandom(state: GameState): number {
  let t = (state.prngState += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function loadBestScoreRaw(): string {
  try {
    return window.localStorage.getItem(BEST_SCORE_STORAGE_KEY) ?? "0";
  } catch {
    return "0";
  }
}

// FIX BUG-008 (v0.6.0-gold): strictly parse numeric best score and persist Math.max
export function saveBestScoreSafe(runScore: number): string {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw !== null ? Number(raw) : 0;
    const prevBest = Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
    const nextBest = Math.max(prevBest, Math.max(0, Math.floor(runScore)));
    const serialized = String(nextBest);
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, serialized);
    return serialized;
  } catch {
    return String(Math.max(0, Math.floor(runScore)));
  }
}

export function createInitialState(seed = 20261231): GameState {
  return {
    version: APP_VERSION,
    scene: "portrait_title",
    lane: 1,
    laneFrozen: false,
    hp: 3,
    maxHp: 3,
    energy: INITIAL_ENERGY,
    maxEnergy: 100,
    dashFrames: 0,
    lastDashAt: 0,
    shieldActive: false,
    score: 0,
    bestScoreRaw: loadBestScoreRaw(),
    timeLeftMs: INITIAL_TIME_MS,
    elapsedMs: 0,
    paused: false,
    backgroundPaused: false,
    tutorialDismissed: false,
    entities: [],
    nextEntityId: 1,
    prngState: seed >>> 0,
    lastCollisionEvent: "none",
    scrollOffset: 0,
  };
}

export function resetRunState(state: GameState, showTutorial: boolean): void {
  state.scene = showTutorial ? "touch_tutorial" : "dodge_lane";
  state.lane = 1;
  state.laneFrozen = false;
  state.hp = state.maxHp;
  state.energy = INITIAL_ENERGY;
  state.dashFrames = 0;
  state.lastDashAt = 0;
  state.shieldActive = false;
  state.score = 0;
  state.bestScoreRaw = loadBestScoreRaw();
  state.timeLeftMs = INITIAL_TIME_MS;
  state.elapsedMs = 0;
  state.paused = false;
  state.backgroundPaused = false;
  state.tutorialDismissed = !showTutorial;
  state.entities = [];
  state.lastCollisionEvent = "none";
  state.scrollOffset = 0;
}

// FIX BUG-001 (v0.5.0-touch-fix): clamp lane strictly within [0, 2]
export function shiftLane(state: GameState, dir: -1 | 1): void {
  state.lane = Math.max(0, Math.min(2, state.lane + dir));
  state.laneFrozen = false;
}

// FIX BUG-003 (v0.6.0-gold): require full DASH_COST and enforce 300ms double-tap debounce
export function triggerDash(state: GameState, nowMs: number): boolean {
  const cooldownElapsed = state.lastDashAt === 0 || nowMs - state.lastDashAt >= DASH_COOLDOWN_MS;
  if (state.energy >= DASH_COST && cooldownElapsed) {
    state.energy = Math.max(0, state.energy - DASH_COST);
    state.dashFrames = 18;
    state.lastDashAt = nowMs;
    state.score += 15;
    return true;
  }
  return false;
}

export function spawnEntity(
  state: GameState,
  kind: EntityKind,
  lane: number,
  y = -0.06,
  speed = 0.018
): void {
  state.entities.push({
    id: state.nextEntityId++,
    kind,
    lane,
    y,
    speed,
    hit: false,
  });
}

export function finishRun(state: GameState, overrideScore?: number): void {
  if (typeof overrideScore === "number") {
    state.score = overrideScore;
  }
  state.bestScoreRaw = saveBestScoreSafe(state.score);
  state.scene = "score_modal";
  state.paused = true;
}

export function tickSimulation(state: GameState, dtMs: number): void {
  if (state.scene !== "dodge_lane" || state.paused) {
    return;
  }

  state.elapsedMs += dtMs;
  state.timeLeftMs = Math.max(0, state.timeLeftMs - dtMs);
  state.scrollOffset = (state.scrollOffset + dtMs * 0.22) % 48;

  if (state.dashFrames > 0) {
    state.dashFrames -= 1;
  }

  // Deterministic ambient spawn every ~1.1s
  if (Math.floor((state.elapsedMs - dtMs) / 1100) < Math.floor(state.elapsedMs / 1100)) {
    const lane = Math.floor(nextRandom(state) * 3);
    const roll = nextRandom(state);
    const kind: EntityKind = roll < 0.65 ? "obstacle" : roll < 0.82 ? "shield" : "pulse_orb";
    spawnEntity(state, kind, lane, -0.08, 0.016);
  }

  const stepRatio = dtMs / 16.67;
  for (const entity of state.entities) {
    if (entity.hit) continue;
    entity.y += entity.speed * stepRatio;

    const sameLane = entity.lane === state.lane;
    const hitWindow = Math.abs(entity.y - PLAYER_Y) < 0.06;
    if (sameLane && hitWindow) {
      entity.hit = true;
      if (entity.kind === "pulse_orb") {
        state.score += 25;
        state.energy = Math.min(state.maxEnergy, state.energy + 15);
        state.lastCollisionEvent = "orb_collected";
      } else if (entity.kind === "shield") {
        state.shieldActive = true;
        state.score += 10;
        state.lastCollisionEvent = "shield_acquired";
      } else if (entity.kind === "obstacle") {
        // FIX BUG-005 (v0.6.0-gold): consume active shield to absorb obstacle hit with zero HP loss
        if (state.shieldActive) {
          state.shieldActive = false;
          state.lastCollisionEvent = "shield_blocked_obstacle";
          continue;
        }
        state.hp = Math.max(0, state.hp - 1);
        state.lastCollisionEvent = "obstacle_damage";
        if (state.hp <= 0) {
          finishRun(state);
          return;
        }
      }
    }
  }

  state.entities = state.entities.filter((e) => !e.hit && e.y < 1.15);

  if (state.timeLeftMs <= 0) {
    finishRun(state);
  }
}
