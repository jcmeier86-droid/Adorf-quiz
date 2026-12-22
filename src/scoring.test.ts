import { describe, expect, it } from "vitest";
import { estimatePoints, speedBonus, totalFor } from "./scoring";
import { ROUNDS, TOTAL, titleFor } from "./quiz";

describe("Schätzpunkte", () => {
  it("staffelt nach Abweichung", () => {
    expect(estimatePoints(1000, "1000")).toBe(5);
    expect(estimatePoints(1000, "1.050")).toBe(5);
    expect(estimatePoints(1000, "1100")).toBe(3);
    expect(estimatePoints(1000, "1250")).toBe(2);
    expect(estimatePoints(1000, "1500")).toBe(1);
    expect(estimatePoints(1000, "5000")).toBe(0);
    expect(estimatePoints(1000, "")).toBe(0);
  });
});
describe("Bonus", () => {
  it("nur bei richtiger Antwort im ersten Drittel", () => {
    expect(speedBonus(2, 5000, 30)).toBe(1);
    expect(speedBonus(2, 20000, 30)).toBe(0);
    expect(speedBonus(0, 1000, 30)).toBe(0);
  });
  it("Multiple Choice", () => {
    const q = ROUNDS[0].questions[0];
    expect(totalFor(q, String(q.correct), 1000, 30).points).toBe(q.points + 1);
    expect(totalFor(q, String((q.correct + 1) % 4), 1000, 30).points).toBe(0);
  });
});
describe("Daten", () => {
  it("9 Runden à 5 Fragen, 4 Optionen bei mc", () => {
    expect(ROUNDS).toHaveLength(9);
    ROUNDS.forEach((r) => expect(r.questions).toHaveLength(5));
    ROUNDS.flatMap((r) => r.questions).filter((q) => q.type === "mc").forEach((q) => expect(q.options).toHaveLength(4));
    expect(TOTAL).toBe(126);
    expect(titleFor(0)).toBe("Durchreisende aus Korbach");
    expect(titleFor(TOTAL)).toBe("Ehrenbürger von „Adorp“");
  });
});
