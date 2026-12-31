export type SceneId =
  | "portrait_title"
  | "touch_tutorial"
  | "dodge_lane"
  | "pause_drawer"
  | "score_modal";

export type EntityKind = "obstacle" | "shield" | "pulse_orb";

export interface TrackEntity {
  id: number;
  kind: EntityKind;
  lane: number;
  y: number;
  speed: number;
  hit: boolean;
}

export interface GameState {
  version: string;
  scene: SceneId;
  lane: number;
  laneFrozen: boolean;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  dashFrames: number;
  lastDashAt: number;
  shieldActive: boolean;
  score: number;
  bestScoreRaw: string;
  timeLeftMs: number;
  elapsedMs: number;
  paused: boolean;
  backgroundPaused: boolean;
  tutorialDismissed: boolean;
  entities: TrackEntity[];
  nextEntityId: number;
  prngState: number;
  lastCollisionEvent: string;
  scrollOffset: number;
}

export interface ThumbPulseHandle {
  getState: () => Omit<GameState, "entities"> & { entityCount: number };
  startRun: (showTutorial?: boolean) => void;
  setLaneDirect: (lane: number) => void;
  spawnDeterministicObstacle: (lane?: number) => void;
  spawnDeterministicShield: (lane?: number) => void;
  stepSimulation: (frames?: number, dtMs?: number) => void;
  finishRunWithScore: (score: number) => void;
  simulateBackgroundVisibility: (hidden: boolean) => void;
}

declare global {
  interface Window {
    __THUMBPULSE__?: ThumbPulseHandle;
  }
}
