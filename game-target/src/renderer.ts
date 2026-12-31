import { PLAYER_Y } from "./engine";
import type { GameState } from "./types";

export function renderTrackCanvas(
  canvas: HTMLCanvasElement,
  state: GameState
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Deep cyber-navy gradient background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#080d1e");
  bg.addColorStop(0.55, "#111a38");
  bg.addColorStop(1, "#090f24");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const trackMargin = 24;
  const trackWidth = w - trackMargin * 2;
  const laneWidth = trackWidth / 3;

  // Track surface
  ctx.fillStyle = "rgba(18, 28, 60, 0.9)";
  ctx.fillRect(trackMargin, 0, trackWidth, h);

  // Moving horizontal pulse grid lines
  ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
  ctx.lineWidth = 1;
  for (let y = state.scrollOffset; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(trackMargin, y);
    ctx.lineTo(w - trackMargin, y);
    ctx.stroke();
  }

  // Lane dividers & outer neon rails
  for (let i = 0; i <= 3; i++) {
    const x = trackMargin + i * laneWidth;
    ctx.strokeStyle = i === 0 || i === 3 ? "#38bdf8" : "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = i === 0 || i === 3 ? 2.5 : 1.5;
    ctx.setLineDash(i === 0 || i === 3 ? [] : [12, 12]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Highlight active lane column subtly
  if (state.lane >= 0 && state.lane <= 2) {
    const activeX = trackMargin + state.lane * laneWidth;
    ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
    ctx.fillRect(activeX + 2, 0, laneWidth - 4, h);
  }

  // Entities
  for (const entity of state.entities) {
    const cx = trackMargin + (entity.lane + 0.5) * laneWidth;
    const cy = entity.y * h;
    if (entity.kind === "obstacle") {
      ctx.fillStyle = "#f43f5e";
      ctx.shadowColor = "#fb7185";
      ctx.shadowBlur = 12;
      ctx.fillRect(cx - laneWidth * 0.34, cy - 14, laneWidth * 0.68, 28);
      ctx.fillStyle = "#ffe4e6";
      ctx.fillRect(cx - laneWidth * 0.22, cy - 4, laneWidth * 0.44, 8);
      ctx.shadowBlur = 0;
    } else if (entity.kind === "shield") {
      ctx.strokeStyle = "#22d3ee";
      ctx.fillStyle = "rgba(34, 211, 238, 0.25)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Player runner craft
  const clampedRenderLane = Math.max(-0.45, Math.min(2.45, state.lane));
  const px = trackMargin + (clampedRenderLane + 0.5) * laneWidth;
  const py = PLAYER_Y * h;

  if (state.dashFrames > 0) {
    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx.beginPath();
    ctx.moveTo(px, py + 10);
    ctx.lineTo(px - 22, py + 72);
    ctx.lineTo(px + 22, py + 72);
    ctx.closePath();
    ctx.fill();
  }

  if (state.shieldActive) {
    ctx.strokeStyle = "#22d3ee";
    ctx.fillStyle = "rgba(34, 211, 238, 0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = state.laneFrozen ? "#ef4444" : "#38bdf8";
  ctx.shadowColor = state.laneFrozen ? "#ef4444" : "#38bdf8";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(px, py - 24);
  ctx.lineTo(px + 22, py + 18);
  ctx.lineTo(px, py + 8);
  ctx.lineTo(px - 22, py + 18);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Diagnostic canvas badge when buggy anomaly occurs
  if (state.laneFrozen) {
    ctx.fillStyle = "rgba(239, 68, 68, 0.92)";
    ctx.fillRect(36, h * 0.42, w - 72, 46);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`LANE OUT OF BOUNDS (${state.lane}) — FROZEN`, w / 2, h * 0.42 + 28);
  }
}
