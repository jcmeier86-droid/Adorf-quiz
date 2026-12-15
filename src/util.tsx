import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Answer, Player } from "./types";

export const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useNow(offset: number, every = 250) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), every);
    return () => clearInterval(t);
  }, [offset, every]);
  return now;
}

export interface Row { id: string; name: string; total: number; round: number; prev: number }

export function rankRows(players: Player[], answers: Answer[], round: number): Row[] {
  return players.map((p) => {
    const mine = answers.filter((a) => a.playerId === p.id);
    const r = mine.filter((a) => a.qkey.startsWith(`r${round}q`)).reduce((s, a) => s + a.points, 0);
    return { id: p.id, name: p.name, total: p.points, round: r, prev: p.points - r };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "de"));
}

export function places<T extends { total: number }>(rows: T[]): number[] {
  let place = 0, prev: number | null = null;
  return rows.map((r, i) => { if (r.total !== prev) place = i + 1; prev = r.total; return place; });
}

export function CountUp({ from, to, ms = 1100, delay = 0 }: { from: number; to: number; ms?: number; delay?: number }) {
  const [v, setV] = useState(reduced() ? to : from);
  useEffect(() => {
    if (reduced()) { setV(to); return; }
    setV(from);
    let raf = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / ms));
      setV(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms, delay]);
  return <>{v}</>;
}

/** FLIP: Zeilen springen von ihrer alten Reihenfolge an die neue. */
export function useFlip(order: string[], oldOrder: string[], deps: unknown[]) {
  const refs = useRef(new Map<string, HTMLElement>());
  useLayoutEffect(() => {
    if (reduced()) return;
    const els = order.map((id) => refs.current.get(id)).filter(Boolean) as HTMLElement[];
    if (els.length < 2) return;
    const h = els[0].getBoundingClientRect().height + 8;
    order.forEach((id, i) => {
      const el = refs.current.get(id); if (!el) return;
      const from = oldOrder.indexOf(id);
      el.style.transition = "none";
      el.style.transform = `translateY(${(from - i) * h}px)`;
    });
    const t = setTimeout(() => {
      order.forEach((id, i) => {
        const el = refs.current.get(id); if (!el) return;
        el.style.transition = "transform .9s cubic-bezier(.34,1.3,.64,1)";
        el.style.transitionDelay = `${i * 0.05}s`;
        el.style.transform = "";
      });
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return (id: string) => (el: HTMLElement | null) => { if (el) refs.current.set(id, el); else refs.current.delete(id); };
}
