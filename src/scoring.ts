import type { Question } from "./quiz";

const BANDS: [number, number][] = [[0.05, 5], [0.15, 3], [0.3, 2], [0.6, 1]];

export const parseNumber = (s: string): number | null => {
  const d = String(s ?? "").replace(/\D/g, "");
  return d ? parseInt(d, 10) : null;
};

export function estimatePoints(value: number, guess: string): number {
  const g = parseNumber(guess);
  if (g === null || !value) return 0;
  const d = Math.abs(g - value) / value;
  for (const [limit, pt] of BANDS) if (d <= limit + 1e-9) return pt;
  return 0;
}

/** Grundpunkte ohne Bonus. */
export function basePoints(q: Question, answer: string | undefined): number {
  if (answer === undefined || answer === "") return 0;
  if (q.type === "mc") return Number(answer) === q.correct ? q.points : 0;
  return estimatePoints(q.value, answer);
}

/** Geschwindigkeitsbonus: +1, wenn richtig und im ersten Drittel der Zeit. */
export function speedBonus(base: number, elapsedMs: number, sec: number): number {
  return base > 0 && elapsedMs <= (sec * 1000) / 3 ? 1 : 0;
}

export function totalFor(q: Question, answer: string | undefined, elapsedMs: number, sec: number) {
  const base = basePoints(q, answer);
  return { points: base + speedBonus(base, elapsedMs, sec), correct: base > 0, base };
}
