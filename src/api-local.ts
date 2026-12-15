import type { Answer, Api, HostPatch, Player, Room, ScoreEntry, Session, Snapshot } from "./types";
import { keyOf, questionOf } from "./quiz";

/** Übungsmodus: alles im Speicher dieses Geräts, drei Computer-Mitspieler antworten von selbst. */
const BOTS = ["Anna", "Bernd", "Carl"];
type Rec = { room: Room; hostToken: string; players: Player[]; tokens: Record<string, string>; answers: Answer[]; bots: Set<string> };
const rooms = new Map<string, Rec>();
const listeners = new Map<string, Set<() => void>>();
const uid = () => crypto.randomUUID();
const emit = (code: string) => listeners.get(code)?.forEach((f) => setTimeout(f, 0));

function submitInto(rec: Rec, playerId: string, qkey: string, answer: string): boolean {
  const r = rec.room;
  if (r.phase !== "question" && r.phase !== "stech") return false;
  const cur = r.phase === "stech" ? "stech" : keyOf(r.round, r.qi);
  if (qkey !== cur || Date.now() > r.qStartedAt + (r.sec + 3) * 1000) return false;
  if (rec.answers.some((a) => a.playerId === playerId && a.qkey === qkey)) return false;
  rec.answers.push({ playerId, qkey, answer, answeredAt: Date.now(), points: 0, correct: false });
  r.answered += 1;
  return true;
}

function botAnswer(round: number, qi: number, stech: boolean): string {
  if (stech) return String(1883 + Math.round((Math.random() - 0.5) * 30));
  const q = questionOf(round, qi)!;
  if (q.type === "mc") return String(Math.random() < 0.6 ? q.correct : Math.floor(Math.random() * 4));
  return String(Math.round(q.value * (1 + (Math.random() - 0.5) * 0.5)));
}

function scheduleBots(rec: Rec) {
  const r = rec.room;
  const qkey = r.phase === "stech" ? "stech" : keyOf(r.round, r.qi);
  const started = r.qStartedAt;
  rec.bots.forEach((id) => {
    const delay = 2000 + Math.random() * Math.max(2000, r.sec * 1000 * 0.6);
    setTimeout(() => {
      if (rec.room.qStartedAt !== started) return;
      if (submitInto(rec, id, qkey, botAnswer(r.round, r.qi, r.phase === "stech"))) emit(rec.room.code);
    }, delay);
  });
}

export function makeLocalApi(): Api {
  const need = (code: string) => { const r = rooms.get(code); if (!r) throw new Error("Diesen Code gibt es nicht."); return r; };
  return {
    mode: "lokal",
    async serverNow() { return Date.now(); },
    async createRoom(name) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const host: Player = { id: uid(), name: name.trim().slice(0, 20), points: 0 };
      const rec: Rec = { room: { code, phase: "lobby", round: 0, qi: 0, sec: 30, qStartedAt: 0, answered: 0, king: null, hostPlayer: host.id }, hostToken: uid(), players: [host], tokens: { [host.id]: uid() }, answers: [], bots: new Set() };
      BOTS.filter((b) => b.toLowerCase() !== host.name.toLowerCase()).forEach((b) => { const p = { id: uid(), name: b, points: 0 }; rec.players.push(p); rec.bots.add(p.id); });
      rooms.set(code, rec);
      return { code, playerId: host.id, token: rec.tokens[host.id], hostToken: rec.hostToken };
    },
    async joinRoom(code, name) {
      const rec = need(code);
      if (rec.room.phase !== "lobby") throw new Error("Das Spiel läuft schon.");
      if (rec.players.some((p) => p.name.toLowerCase() === name.trim().toLowerCase())) throw new Error("Der Name ist schon vergeben.");
      const p = { id: uid(), name: name.trim().slice(0, 20), points: 0 };
      rec.players.push(p); rec.tokens[p.id] = uid(); emit(code);
      return { code, playerId: p.id, token: rec.tokens[p.id] };
    },
    async hostSet(s, p: HostPatch) {
      const rec = need(s.code);
      if (rec.hostToken !== s.hostToken) throw new Error("Nur der Spielleiter darf das.");
      const r = rec.room;
      r.phase = p.phase; r.round = p.round ?? r.round; r.qi = p.qi ?? r.qi; r.sec = p.sec ?? r.sec; r.king = p.king ?? r.king;
      if (p.phase === "question" || p.phase === "stech") { r.qStartedAt = Date.now(); r.answered = 0; scheduleBots(rec); }
      emit(s.code);
    },
    async submit(s, qkey, answer) {
      const rec = need(s.code);
      if (rec.tokens[s.playerId] !== s.token) throw new Error("Unbekannter Spieler.");
      if (submitInto(rec, s.playerId, qkey, answer)) emit(s.code);
    },
    async applyScores(s, scores: ScoreEntry[]) {
      const rec = need(s.code);
      if (rec.hostToken !== s.hostToken) throw new Error("Nur der Spielleiter darf das.");
      for (const e of scores) {
        const a = rec.answers.find((x) => x.playerId === e.player_id && x.qkey === e.qkey);
        if (a) { a.points = e.points; a.correct = e.correct; }
        else rec.answers.push({ playerId: e.player_id, qkey: e.qkey, answer: "", answeredAt: 0, points: e.points, correct: e.correct });
      }
      rec.players.forEach((p) => { p.points = rec.answers.filter((a) => a.playerId === p.id).reduce((t, a) => t + a.points, 0); });
      emit(s.code);
    },
    async fetch(code): Promise<Snapshot> {
      const rec = rooms.get(code);
      if (!rec) return { room: null, players: [], answers: [] };
      const r = rec.room;
      const hide = r.phase === "question" ? keyOf(r.round, r.qi) : r.phase === "stech" ? "stech" : "";
      return { room: { ...r }, players: rec.players.map((p) => ({ ...p })), answers: rec.answers.filter((a) => a.qkey !== hide).map((a) => ({ ...a })) };
    },
    subscribe(code, onChange) {
      if (!listeners.has(code)) listeners.set(code, new Set());
      listeners.get(code)!.add(onChange);
      return () => { listeners.get(code)?.delete(onChange); };
    },
  };
}
