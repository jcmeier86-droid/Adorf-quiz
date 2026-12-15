import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { makeApi } from "./api";
import type { Session, Snapshot } from "./types";
import { ROUNDS, questionOf } from "./quiz";
import { totalFor } from "./scoring";
import { Footer, Header } from "./components/Bits";
import { Ask, BoardScreen, Final, Home, Lobby, Reveal, type Ctx } from "./components/Screens";
import { useNow } from "./util";

const SKEY = "adorf-quiz-session";
const loadSession = (): Session | null => { try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch { return null; } };
const EMPTY: Snapshot = { room: null, players: [], answers: [] };

export default function App() {
  const api = useMemo(makeApi, []);
  const [session, setSession] = useState<Session | null>(() => (api.mode === "online" ? loadSession() : null));
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now = useNow(offset);

  const leave = useCallback(() => { localStorage.removeItem(SKEY); setSession(null); setSnap(EMPTY); setLoaded(false); }, []);
  const choose = (s: Session) => { if (api.mode === "online") localStorage.setItem(SKEY, JSON.stringify(s)); setSession(s); };

  useEffect(() => { api.serverNow().then((t) => setOffset(t - Date.now())).catch(() => {}); }, [api]);

  const code = session?.code;
  useEffect(() => {
    if (!code) return;
    let alive = true;
    const pull = () => api.fetch(code).then((s) => { if (alive) { setSnap(s); setLoaded(true); } }).catch(() => {});
    pull();
    const off = api.subscribe(code, pull);
    return () => { alive = false; off(); };
  }, [api, code]);

  useEffect(() => { if (session && loaded && !snap.room) leave(); }, [session, loaded, snap.room, leave]);

  const act = useCallback((f: () => Promise<unknown>) => {
    setBusy(true); setError("");
    f().catch((e) => setError(e instanceof Error ? e.message : "Das hat nicht geklappt.")).finally(() => setBusy(false));
  }, []);

  const { room, players, answers } = snap;
  const isHost = Boolean(session?.hostToken);
  const guarded = useRef("");

  // Spielleiter: Frage automatisch beenden und Punkte vergeben
  useEffect(() => {
    if (!isHost || !session || !room) return;
    if (room.phase === "question" || room.phase === "stech") {
      const deadline = room.qStartedAt + room.sec * 1000;
      const key = `${room.phase}${room.round}${room.qi}${room.qStartedAt}`;
      if ((now >= deadline + 600 || (room.answered >= players.length && players.length > 0)) && guarded.current !== key) {
        guarded.current = key;
        act(() => api.hostSet(session, { phase: room.phase === "stech" ? "final" : "reveal" }));
      }
    }
    if (room.phase === "reveal") {
      const q = questionOf(room.round, room.qi);
      if (!q) return;
      const key = `score${q.key}${room.qStartedAt}`;
      if (guarded.current === key) return;
      guarded.current = key;
      const sec = room.sec;
      const scores = players.map((p) => {
        const a = answers.find((x) => x.playerId === p.id && x.qkey === q.key);
        const t = totalFor(q, a?.answer, a ? a.answeredAt - room.qStartedAt : Infinity, sec);
        return { player_id: p.id, qkey: q.key, points: t.points, correct: t.correct };
      });
      act(() => api.applyScores(session, scores));
    }
  }, [isHost, session, room, players, answers, now, api, act]);

  const me = players.find((p) => p.id === session?.playerId);
  const ctx: Ctx | null = session && room ? { api, session, room, players, answers, isHost, now, me, act, busy } : null;
  const sub = !room ? "Pubquiz zur Dorfgeschichte" : room.phase === "lobby" ? "Warteraum" : room.phase === "stech" ? "Stechfrage" : room.phase === "final" ? "Endstand" : ROUNDS[room.round].title;
  const roundIdx = room ? (room.phase === "final" || room.phase === "stech" ? ROUNDS.length : room.round) : 0;

  let body;
  if (!session) body = <Home api={api} onSession={choose} />;
  else if (!ctx) body = <p className="hint pulse center">Lädt …</p>;
  else if (room!.phase === "lobby") body = <Lobby c={ctx} />;
  else if (room!.phase === "question") body = <Ask c={ctx} />;
  else if (room!.phase === "reveal") body = <Reveal c={ctx} />;
  else if (room!.phase === "board") body = <BoardScreen c={ctx} />;
  else if (room!.phase === "stech") body = <Ask c={ctx} stech />;
  else body = <Final c={ctx} />;

  return (
    <>
      <Header sub={sub} round={roundIdx} />
      <main className="w" key={room?.phase ? `${room.phase}${room.round}${room.qi}` : "x"}>
        {error && <p className="err" role="alert">{error}</p>}
        {body}
        {session && <p className="center"><button className="link" onClick={leave}>Spiel verlassen</button>{me ? ` · ${me.name}` : ""}</p>}
      </main>
      <Footer />
    </>
  );
}
