import type { AppData, Workout } from '../types';
import { computeAchievements, earnedBy } from './achievements';
import type { MonthRecap } from './recap';
import { fmtDate, fmtDuration, fmtNum, fmtVolume, streaks, workoutSetCount, workoutVolume } from './stats';

/** Instagram-friendly portrait size (4:5); also looks right in WhatsApp. */
export const CARD_W = 1080;
export const CARD_H = 1350;

const C = {
  bg: '#1c1f24',
  surface: '#262a31',
  surface2: '#30353d',
  text: '#f2f4f7',
  muted: '#9aa3ae',
  accent: '#b4f03c',
  accentInk: '#141a06',
  gold: '#ffc94d',
};
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Shortens text with an ellipsis so it fits maxWidth. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

export interface CardSummary {
  name: string;
  date: string;
  duration: string;
  exercises: number;
  sets: number;
  volume: string;
  prs: number;
  streak: number;
  achievements: string[];
  rows: { name: string; detail: string; pr: boolean }[];
  more: number;
}

const MAX_ROWS = 7;

export function summarize(w: Workout, data: AppData): CardSummary {
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  const all = w.exercises.map((we) => {
    const best = we.sets.reduce((b, s) => (s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b), we.sets[0]);
    const n = we.sets.length;
    return {
      name: names.get(we.exerciseId) ?? 'Exercise',
      detail: best ? `${n} set${n === 1 ? '' : 's'} · best ${fmtNum(best.weight)} kg × ${best.reps}` : `${n} sets`,
      pr: we.sets.some((s) => s.pr),
    };
  });
  const goal = data.settings.trainingDays.length || 1;
  const past = data.workouts.filter((x) => x.startedAt <= w.startedAt);
  return {
    name: w.name,
    date: fmtDate(w.startedAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    duration: fmtDuration(w.finishedAt - w.startedAt),
    exercises: w.exercises.length,
    sets: workoutSetCount(w),
    volume: fmtVolume(workoutVolume(w)),
    prs: w.exercises.reduce((n, we) => n + we.sets.filter((s) => s.pr).length, 0),
    streak: streaks(past, w.startedAt, goal).current,
    achievements: earnedBy(computeAchievements(data), w.id).map((a) => a.def.title),
    rows: all.length > MAX_ROWS ? all.slice(0, MAX_ROWS - 1) : all,
    more: all.length > MAX_ROWS ? all.length - (MAX_ROWS - 1) : 0,
  };
}

interface Badge {
  text: string;
  color: string;
  ink: string;
}
const BADGE_H = 60;
const BADGE_GAP = 16;

/** Lays out pills left to right, wrapping to new lines. Returns total height. */
function layoutBadges(ctx: CanvasRenderingContext2D, badges: Badge[], x0: number, maxW: number) {
  ctx.font = font(800, 30);
  const placed: (Badge & { x: number; line: number; w: number })[] = [];
  let x = x0;
  let line = 0;
  for (const b of badges) {
    const text = fit(ctx, b.text, maxW - 48);
    const w = ctx.measureText(text).width + 48;
    if (x > x0 && x + w > x0 + maxW) {
      line++;
      x = x0;
    }
    placed.push({ ...b, text, x, line, w });
    x += w + BADGE_GAP;
  }
  const height = badges.length ? (line + 1) * BADGE_H + line * BADGE_GAP : 0;
  return { placed, height };
}

function drawBadges(ctx: CanvasRenderingContext2D, placed: ReturnType<typeof layoutBadges>['placed'], y: number) {
  ctx.font = font(800, 30);
  for (const b of placed) {
    const by = y + b.line * (BADGE_H + BADGE_GAP);
    roundRect(ctx, b.x, by, b.w, BADGE_H, BADGE_H / 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.fillStyle = b.ink;
    ctx.fillText(b.text, b.x + 24, by + 41);
  }
}

const TIER_COLORS = { gold: C.gold, silver: '#d9dee5', bronze: '#e0a06a' } as const;

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/png'),
  );
}

/** Draws the monthly recap card. */
export async function renderRecapCard(r: MonthRecap): Promise<Blob> {
  await document.fonts?.ready;
  const { canvas, ctx, PAD, inner } = startCard('MONTHLY RECAP');

  const rows: [string, string][] = [];
  if (r.topExercise) rows.push(['Most trained', `${r.topExercise.name} · ${r.topExercise.sets} set${r.topExercise.sets === 1 ? '' : 's'}`]);
  if (r.heaviest) rows.push(['Heaviest set', `${r.heaviest.name} · ${fmtNum(r.heaviest.weight)} kg × ${r.heaviest.reps}`]);
  rows.push(['Time training', fmtDuration(r.durationMs)]);
  const rowH = 96;
  const badges: Badge[] = [];
  if (r.prs) badges.push({ text: `★ ${r.prs} personal record${r.prs === 1 ? '' : 's'}`, color: C.gold, ink: '#2a1d00' });
  const shown = r.achievements.slice(0, 3);
  for (const a of shown) badges.push({ text: a.def.title, color: TIER_COLORS[a.def.tier], ink: '#1c1f24' });
  if (r.achievements.length > shown.length) badges.push({ text: `+${r.achievements.length - shown.length} more`, color: '#d9dee5', ink: '#1c1f24' });
  const lay = layoutBadges(ctx, badges, PAD, inner);

  // Centre the content vertically when there's spare room.
  const bottom = CARD_H - 140;
  const badgesH = badges.length ? (r.achievements.length ? 28 : 0) + lay.height : 0;
  const end = 250 + 58 + 50 + (160 * 2 + 24 + 36) + (rowH * rows.length + 16 + 36) + badgesH;
  const shift = Math.max(0, Math.min(160, (bottom - end) / 2));

  let y = 250 + shift;
  ctx.fillStyle = C.text;
  ctx.font = font(800, 80);
  ctx.fillText(fit(ctx, r.label, inner), PAD, y);
  y += 58;
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 34);
  const change =
    r.volumeChange === null ? 'Your training month in numbers' : `Volume ${r.volumeChange >= 0 ? '+' : ''}${r.volumeChange}% vs last month`;
  ctx.fillStyle = r.volumeChange === null ? C.muted : r.volumeChange >= 0 ? C.accent : '#ff9d9d';
  ctx.fillText(change, PAD, y);

  // 2 × 2 stat grid.
  y += 50;
  const tiles: [string, string][] = [
    [String(r.workouts), r.workouts === 1 ? 'workout' : 'workouts'],
    [String(r.trainingDays), r.trainingDays === 1 ? 'training day' : 'training days'],
    [fmtVolume(r.volume), 'kg volume'],
    [String(r.sets), r.sets === 1 ? 'set' : 'sets'],
  ];
  const gap = 24;
  const tw = (inner - gap) / 2;
  const th = 160;
  tiles.forEach(([value, label], i) => {
    const x = PAD + (i % 2) * (tw + gap);
    const ty = y + Math.floor(i / 2) * (th + gap);
    roundRect(ctx, x, ty, tw, th, 28);
    ctx.fillStyle = C.surface;
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = font(800, 64);
    ctx.fillText(fit(ctx, value, tw - 56), x + 32, ty + 88);
    ctx.fillStyle = C.muted;
    ctx.font = font(500, 30);
    ctx.fillText(label, x + 32, ty + 132);
  });
  y += th * 2 + gap + 36;

  // Highlights.
  roundRect(ctx, PAD, y, inner, rowH * rows.length + 16, 28);
  ctx.fillStyle = C.surface;
  ctx.fill();
  rows.forEach(([label, value], i) => {
    const ry = y + 8 + i * rowH;
    if (i > 0) {
      ctx.fillStyle = C.surface2;
      ctx.fillRect(PAD + 28, ry, inner - 56, 2);
    }
    ctx.fillStyle = C.muted;
    ctx.font = font(600, 26);
    ctx.fillText(label.toUpperCase(), PAD + 32, ry + 38);
    ctx.fillStyle = C.text;
    ctx.font = font(700, 34);
    ctx.fillText(fit(ctx, value, inner - 64), PAD + 32, ry + 80);
  });
  y += rowH * rows.length + 16 + 36;

  // PRs and achievements.
  const room = bottom - y;
  if (badges.length && lay.height <= room) {
    if (r.achievements.length) {
      ctx.fillStyle = C.muted;
      ctx.font = font(600, 26);
      ctx.fillText(`${r.achievements.length} ACHIEVEMENT${r.achievements.length === 1 ? '' : 'S'} UNLOCKED`, PAD, y + 4);
      y += 28;
    }
    drawBadges(ctx, lay.placed, y);
  }

  ctx.fillStyle = C.muted;
  ctx.font = font(500, 28);
  ctx.fillText('tracked with REPX', PAD, CARD_H - 72);
  return toBlob(canvas);
}

export function recapFileName(r: MonthRecap): string {
  return `repx-recap-${r.year}-${String(r.month + 1).padStart(2, '0')}.png`;
}

/** Canvas with the background and REPX brand row drawn. */
function startCard(kicker: string) {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported');
  const PAD = 72;
  const inner = CARD_W - PAD * 2;

  // Background with a soft accent glow.
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const glow = ctx.createRadialGradient(CARD_W - 80, 60, 0, CARD_W - 80, 60, 720);
  glow.addColorStop(0, 'rgba(180, 240, 60, 0.20)');
  glow.addColorStop(1, 'rgba(180, 240, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Brand row.
  ctx.textBaseline = 'alphabetic';
  roundRect(ctx, PAD, 72, 64, 64, 18);
  ctx.fillStyle = C.accent;
  ctx.fill();
  ctx.fillStyle = C.accentInk;
  ctx.font = font(900, 40);
  ctx.textAlign = 'center';
  ctx.fillText('R', PAD + 32, 119);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.text;
  ctx.font = font(900, 40);
  ctx.fillText('REPX', PAD + 88, 118);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.accent;
  ctx.font = font(800, 28);
  ctx.fillText(kicker, CARD_W - PAD, 114);
  ctx.textAlign = 'left';
  return { canvas, ctx, PAD, inner };
}

/** Draws the workout summary card and returns it as a PNG. */
export async function renderShareCard(w: Workout, data: AppData): Promise<Blob> {
  await document.fonts?.ready;
  const s = summarize(w, data);
  const { canvas, ctx, PAD, inner } = startCard('WORKOUT COMPLETE');

  // Badges: PRs, streak and achievements earned in this workout.
  const badges: Badge[] = [];
  if (s.prs) badges.push({ text: `★ ${s.prs} personal record${s.prs === 1 ? '' : 's'}`, color: C.gold, ink: '#2a1d00' });
  if (s.streak > 1) badges.push({ text: `${s.streak}-week streak`, color: C.accent, ink: C.accentInk });
  const shown = s.achievements.slice(0, s.achievements.length > 3 ? 2 : 3);
  for (const t of shown) badges.push({ text: `Unlocked: ${t}`, color: '#d9dee5', ink: '#1c1f24' });
  if (s.achievements.length > shown.length) badges.push({ text: `+${s.achievements.length - shown.length} achievements`, color: '#d9dee5', ink: '#1c1f24' });
  const badgeLayout = layoutBadges(ctx, badges, PAD, inner);

  // Layout: rows shrink to fit long workouts; short workouts are centred vertically.
  const footerTop = CARD_H - 120;
  const rowCount = s.rows.length + (s.more ? 1 : 0);
  const listTop = 532 + (badges.length ? badgeLayout.height + 36 : 0);
  const rowH = Math.min(110, (footerTop - 32 - listTop - 16) / Math.max(rowCount, 1));
  const free = footerTop - 32 - (listTop + rowH * rowCount + 16);
  const shift = Math.max(0, Math.min(200, free / 2));

  // Title and date.
  let y = 240 + shift;
  ctx.fillStyle = C.text;
  ctx.font = font(800, 72);
  ctx.fillText(fit(ctx, s.name, inner), PAD, y);
  y += 56;
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 34);
  ctx.fillText(fit(ctx, s.date, inner), PAD, y);

  // Stat tiles.
  y += 50;
  const tiles: [string, string][] = [
    [s.duration, 'duration'],
    [String(s.sets), s.sets === 1 ? 'set' : 'sets'],
    [s.volume, 'kg volume'],
  ];
  const gap = 24;
  const tw = (inner - gap * 2) / 3;
  const th = 150;
  tiles.forEach(([value, label], i) => {
    const x = PAD + i * (tw + gap);
    roundRect(ctx, x, y, tw, th, 28);
    ctx.fillStyle = C.surface;
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = font(800, 52);
    ctx.fillText(fit(ctx, value, tw - 56), x + 28, y + 80);
    ctx.fillStyle = C.muted;
    ctx.font = font(500, 28);
    ctx.fillText(label, x + 28, y + 122);
  });
  y += th + 36;

  drawBadges(ctx, badgeLayout.placed, y);
  if (badges.length) y += badgeLayout.height + 36;

  // Exercise list.
  roundRect(ctx, PAD, y, inner, rowH * rowCount + 16, 28);
  ctx.fillStyle = C.surface;
  ctx.fill();
  let ry = y + 8;
  s.rows.forEach((r, i) => {
    if (i > 0) {
      ctx.fillStyle = C.surface2;
      ctx.fillRect(PAD + 28, ry, inner - 56, 2);
    }
    const nameSize = rowH < 80 ? 30 : 36;
    ctx.fillStyle = C.text;
    ctx.font = font(700, nameSize);
    const nameMax = inner - 56 - (r.pr ? 90 : 0);
    ctx.fillText(fit(ctx, r.name, nameMax), PAD + 28, ry + rowH * 0.45);
    ctx.fillStyle = C.muted;
    ctx.font = font(500, nameSize - 8);
    ctx.fillText(fit(ctx, r.detail, inner - 56), PAD + 28, ry + rowH * 0.82);
    if (r.pr) {
      roundRect(ctx, PAD + inner - 28 - 76, ry + rowH * 0.45 - 34, 76, 42, 21);
      ctx.fillStyle = C.gold;
      ctx.fill();
      ctx.fillStyle = '#2a1d00';
      ctx.font = font(900, 24);
      ctx.textAlign = 'center';
      ctx.fillText('PR', PAD + inner - 28 - 38, ry + rowH * 0.45 - 5);
      ctx.textAlign = 'left';
    }
    ry += rowH;
  });
  if (s.more) {
    ctx.fillStyle = C.surface2;
    ctx.fillRect(PAD + 28, ry, inner - 56, 2);
    ctx.fillStyle = C.muted;
    ctx.font = font(600, 30);
    ctx.fillText(`+ ${s.more} more exercise${s.more === 1 ? '' : 's'}`, PAD + 28, ry + rowH * 0.6);
  }

  // Footer.
  ctx.fillStyle = C.muted;
  ctx.font = font(500, 28);
  ctx.fillText(`${s.exercises} exercise${s.exercises === 1 ? '' : 's'} · tracked with REPX`, PAD, CARD_H - 72);

  return toBlob(canvas);
}

export function shareFileName(w: Workout): string {
  const d = new Date(w.startedAt);
  const p = (n: number) => String(n).padStart(2, '0');
  return `repx-workout-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.png`;
}
