import type { ReactNode } from "react";
import { ROUNDS } from "../quiz";

export const SYMBOLS = ["▲", "◆", "●", "■"];

export function Stamp({ children }: { children: ReactNode }) {
  return (
    <div className="stampbox">
      <div className="stamp">
        ✦ AMTLICH GEZÄHLT ✦<span className="n">{children}</span>vom Schreiberling
      </div>
    </div>
  );
}

export function Ring({ left, total }: { left: number; total: number }) {
  const p = Math.max(0, Math.min(1, left / total));
  const cls = left <= 0 ? "ring up" : left <= 5 ? "ring low" : "ring";
  return (
    <div className={cls} style={{ ["--p" as string]: p }} role="timer" aria-label={`${Math.max(0, Math.ceil(left))} Sekunden`}>
      <span>{left > 0 ? Math.ceil(left) : "Zeit!"}</span>
    </div>
  );
}

export function Header({ sub, round }: { sub: string; round: number }) {
  return (
    <header className="top">
      <div className="w">
        <div>
          <h1>Das Adorf-Quiz</h1>
          <p>{sub}</p>
        </div>
        <div className="steps" aria-hidden="true">
          {Array.from({ length: ROUNDS.length }, (_, i) => <span key={i} className={i < round ? "on" : i === round ? "cur" : ""} />)}
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      Quelle: „Adorf – Die Geschichte eines Waldeckischen Dorfes“, bearbeitet von Alfred Emde und Karl Welteke 1992, überarbeitet von Mike Fieseler 2015. Zusammengestellt für den Adorf 1120 e.V.
    </footer>
  );
}
