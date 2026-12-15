import data from "./data/fragen.json";
import steigerturm from "./assets/bild-steigerturm.jpg";
import schafwaesche from "./assets/bild-schafwaesche.jpg";
import kamera from "./assets/bild-kamera.jpg";
import halle from "./assets/bild-halle.jpg";

const IMAGES: Record<string, string> = {
  "bild-steigerturm.jpg": steigerturm,
  "bild-schafwaesche.jpg": schafwaesche,
  "bild-kamera.jpg": kamera,
  "bild-halle.jpg": halle,
};

export interface Question {
  key: string;
  type: "mc" | "schaetz";
  text: string;
  options: string[];
  correct: number; // nur mc
  value: number; // nur schaetz
  points: number;
  explanation: string;
  page: number | null;
  source: string;
  image?: string;
  imageCaption?: string;
}
export interface Round { title: string; questions: Question[] }

export const ROUNDS: Round[] = data.runden.map((r, ri) => ({
  title: r.runde,
  questions: r.fragen.map((f: any, qi: number) => ({
    key: `r${ri}q${qi}`,
    type: f.typ === "mc" ? "mc" : "schaetz",
    text: f.frage,
    options: f.optionen ?? [],
    correct: f.richtig ?? 0,
    value: f.wert ?? 0,
    points: f.punkte,
    explanation: f.antwort,
    page: f.seite || null,
    source: f.quelle ?? `Chronik S. ${f.seite}`,
    image: f.bild ? IMAGES[f.bild] : undefined,
    imageCaption: f.bild ? `Bild: Ortschronik S. ${f.bildSeite}${f.bildQuelle ? " · " + f.bildQuelle : ""}` : undefined,
  })),
}));

export const STECH = { key: "stech", text: data.stechfrage.frage, value: data.stechfrage.wert, page: data.stechfrage.seite };

export const DEFAULT_SEC = 30;
export const EXTRA_SEC_ESTIMATE = 15;
export const secFor = (q: Question, base: number) => base + (q.type === "schaetz" ? EXTRA_SEC_ESTIMATE : 0);
export const SECONDS_OF_STECH = 25;

export const TOTAL = ROUNDS.reduce((s, r) => s + r.questions.reduce((a, q) => a + (q.type === "mc" ? q.points : 5), 0), 0);
export const TITLES = ["Durchreisende aus Korbach", "Kurgäste mit Ortsplan", "Halbe Adorfer", "Ur-Adorfer mit Hausnamen", "Ehrenbürger von „Adorp“"];
const CUTS = [0, Math.floor(TOTAL * 0.25), Math.floor(TOTAL * 0.5), Math.floor(TOTAL * 0.75), Math.floor(TOTAL * 0.92)];
export const titleFor = (points: number) => {
  let i = 0;
  for (let k = 1; k < 5; k++) if (points > CUTS[k]) i = k;
  return TITLES[i];
};
export const questionOf = (round: number, qi: number) => ROUNDS[round]?.questions[qi];
export const keyOf = (round: number, qi: number) => `r${round}q${qi}`;
