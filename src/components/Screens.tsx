import { useEffect, useState } from "react";
import type { Answer, Api, Player, Room, Session } from "../types";
import { DEFAULT_SEC, ROUNDS, STECH, TOTAL, questionOf, titleFor, type Question } from "../quiz";
import { basePoints, parseNumber } from "../scoring";
import { Ring, Stamp, SYMBOLS } from "./Bits";
import { Board } from "./Board";
import { places, rankRows, reduced } from "../util";

export interface Ctx { api: Api; session: Session; room: Room; players: Player[]; answers: Answer[]; isHost: boolean; now: number; me: Player | undefined; act: (f: () => Promise<unknown>) => void; busy: boolean }

const pts = (n: number) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`;

export function Home({ api, onSession }: { api: Api; onSession: (s: Session) => void }) {
  const [name, setName] = useState(() => localStorage.getItem("adorf-quiz-name") ?? "");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<Session>) => {
    if (!name.trim()) { setErr("Bitte erst deinen Namen eintragen."); return; }
    setBusy(true); setErr("");
    try { localStorage.setItem("adorf-quiz-name", name.trim()); onSession(await f()); }
    catch (e) { setErr(e instanceof Error ? e.message : "Das hat nicht geklappt."); }
    finally { setBusy(false); }
  };
  const local = api.mode === "lokal";
  return (
    <div className="stack">
      <h2>Wer spielt?</h2>
      {local && <p className="note">Übungsmodus: Das Spiel läuft nur auf diesem Gerät, drei Computer-Mitspieler (Anna, Bernd, Carl) spielen mit. Fürs Spiel mit allen Handys braucht die App noch ihre Datenbank.</p>}
      <label htmlFor="name">Dein Name</label>
      <input id="name" value={name} maxLength={20} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="z. B. Heino" />
      <button className="btn" disabled={busy} onClick={() => run(() => api.createRoom(name))}>{local ? "Übungsspiel starten" : "Neues Spiel starten"}</button>
      {!local && (
        <>
          <div className="or">oder</div>
          <label htmlFor="code">Code vom Spielleiter</label>
          <input id="code" inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="4 Ziffern" />
          <button className="btn alt" disabled={busy || code.length !== 4} onClick={() => run(() => api.joinRoom(code, name))}>Mit Code beitreten</button>
        </>
      )}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}

export function Lobby({ c }: { c: Ctx }) {
  const [sec, setSec] = useState(DEFAULT_SEC);
  const start = () => c.act(() => c.api.hostSet(c.session, { phase: "question", round: 0, qi: 0, sec }));
  return (
    <div className="stack">
      <p className="hint">{c.api.mode === "lokal" ? "Übungsspiel" : "Raumcode, sag ihn deinen Mitspielern"}</p>
      <div className="code" aria-label={`Raumcode ${c.room.code}`}>{c.room.code}</div>
      <h2>Mitspieler ({c.players.length})</h2>
      <ul className="plist">
        {c.players.map((p) => <li key={p.id} className={p.id === c.session.playerId ? "me" : ""}>{p.name}{p.id === c.room.hostPlayer ? " ♛" : ""}</li>)}
      </ul>
      {c.isHost ? (
        <>
          <label htmlFor="sec">Zeit je Frage</label>
          <select id="sec" value={sec} onChange={(e) => setSec(+e.target.value)}>
            {[20, 30, 45, 60].map((s) => <option key={s} value={s}>{s} Sekunden</option>)}
          </select>
          <button className="btn" disabled={c.players.length < 2 || c.busy} onClick={start}>Los geht's</button>
          {c.players.length < 2 && <p className="hint">Es braucht mindestens zwei Spieler.</p>}
        </>
      ) : <p className="hint pulse">Warte auf den Spielleiter …</p>}
    </div>
  );
}

function QuestionBody({ q, children }: { q: Question; children?: React.ReactNode }) {
  return (
    <>
      <div className="lv">{q.type === "mc" ? `${"★".repeat(q.points)} · ${pts(q.points)}` : "◎ Schätzfrage · bis 5 Punkte"}</div>
      <p className="big">{q.text}</p>
      {q.image && <figure className="pic"><img src={q.image} alt="Foto aus der Ortschronik" /><figcaption>{q.imageCaption}</figcaption></figure>}
      {children}
    </>
  );
}

export function Ask({ c, stech }: { c: Ctx; stech?: boolean }) {
  const r = c.room;
  const q = stech ? undefined : questionOf(r.round, r.qi)!;
  const qkey = stech ? STECH.key : q!.key;
  const mine = c.answers.find((a) => a.playerId === c.session.playerId && a.qkey === qkey);
  const [sent, setSent] = useState<string | null>(null);
  const [text, setText] = useState("");
  const left = (r.qStartedAt + r.sec * 1000 - c.now) / 1000;
  const done = sent !== null || Boolean(mine);
  useEffect(() => { setSent(null); setText(""); }, [qkey]);
  const send = (a: string) => { setSent(a); void c.api.submit(c.session, qkey, a); };
  const shown = sent ?? mine?.answer ?? null;
  return (
    <div className="stack">
      <div className="qhead">
        <span className="lv">{stech ? "Stechfrage" : `Frage ${r.qi + 1} von 5`}</span>
        <Ring left={left} total={r.sec} />
      </div>
      {stech ? (
        <>
          <div className="lv">◎ Schätzfrage · wer näher dran ist, wird König</div>
          <p className="big">{STECH.text}</p>
          <NumberInput disabled={done || left <= 0} value={text} onChange={setText} onSend={() => send(text)} maxLength={4} placeholder="Jahreszahl" />
        </>
      ) : (
        <QuestionBody q={q!}>
          {q!.type === "mc" ? (
            <div className="tiles">
              {q!.options.map((o, i) => (
                <button key={i} className={`tile c${i}${shown === String(i) ? " picked" : ""}${done && shown !== String(i) ? " dim" : ""}`} disabled={done || left <= 0} onClick={() => send(String(i))}>
                  <i>{SYMBOLS[i]}</i>{o}
                </button>
              ))}
            </div>
          ) : (
            <NumberInput disabled={done || left <= 0} value={text} onChange={setText} onSend={() => send(text)} placeholder="Deine Schätzung" />
          )}
        </QuestionBody>
      )}
      {done ? <p className="wait pulse">Antwort gespeichert. {c.room.answered} von {c.players.length} haben geantwortet.</p>
        : left <= 0 ? <p className="wait">Zeit abgelaufen.</p> : null}
      {c.isHost && <button className="btn alt" onClick={() => c.act(() => c.api.hostSet(c.session, { phase: stech ? "final" : "reveal" }))}>Jetzt auflösen</button>}
    </div>
  );
}

function NumberInput(p: { value: string; onChange: (v: string) => void; onSend: () => void; disabled: boolean; placeholder: string; maxLength?: number }) {
  return (
    <div className="numrow">
      <input inputMode="numeric" value={p.value} maxLength={p.maxLength ?? 12} disabled={p.disabled} placeholder={p.placeholder} aria-label={p.placeholder} onChange={(e) => p.onChange(e.target.value.replace(/[^\d.]/g, ""))} />
      <button className="btn" disabled={p.disabled || !parseNumber(p.value)} onClick={p.onSend}>Senden</button>
    </div>
  );
}

export function Reveal({ c }: { c: Ctx }) {
  const r = c.room;
  const q = questionOf(r.round, r.qi)!;
  const mine = c.answers.find((a) => a.playerId === c.session.playerId && a.qkey === q.key);
  const scored = c.answers.filter((a) => a.qkey === q.key).length >= c.players.length;
  const base = mine ? basePoints(q, mine.answer) : 0;
  const bonus = mine ? Math.max(0, mine.points - base) : 0;
  const ok = scored && mine && mine.points > 0;
  const next = () => c.act(() => (r.qi < 4
    ? c.api.hostSet(c.session, { phase: "question", qi: r.qi + 1, sec: r.sec })
    : c.api.hostSet(c.session, { phase: "board" })));
  const given = mine && mine.answer !== "" ? (q.type === "mc" ? `${"ABCD"[Number(mine.answer)]}) ${q.options[Number(mine.answer)]}` : Number(mine.answer).toLocaleString("de-DE")) : null;
  const top = rankRows(c.players, c.answers, r.round).slice(0, 3);
  return (
    <div className="stack">
      <div className={`result ${!scored ? "wait" : ok ? "ok" : "no"}`} role="status">
        {!scored ? "Wird ausgewertet …" : ok ? <>Richtig! <b>+{mine!.points}</b></> : mine && mine.answer !== "" ? "Leider falsch" : "Keine Antwort"}
        {scored && ok && <small>{pts(base)}{bonus > 0 ? ` + ${bonus} Schnelligkeitsbonus` : ""}</small>}
        {scored && !ok && given && <small>Du hattest: {given}</small>}
      </div>
      <QuestionBody q={q} />
      <div className="sol">
        <b>{q.type === "mc" ? `${"ABCD"[q.correct]}) ${q.options[q.correct]}` : q.value.toLocaleString("de-DE")}</b>
        <p>{q.explanation} <small>Chronik S. {q.page}</small></p>
      </div>
      {scored && (
        <ol className="mini">
          {top.map((t, i) => <li key={t.id}><span>{i + 1}.</span> {t.name}<b>{t.total}</b></li>)}
        </ol>
      )}
      {c.isHost
        ? <button className="btn" disabled={!scored || c.busy} onClick={next}>{r.qi < 4 ? "Nächste Frage" : "Zwischenstand zeigen"}</button>
        : <p className="hint pulse">Der Spielleiter geht gleich weiter …</p>}
    </div>
  );
}

export function BoardScreen({ c }: { c: Ctx }) {
  const r = c.room;
  const rows = rankRows(c.players, c.answers, r.round);
  const last = r.round >= ROUNDS.length - 1;
  const lead = rows[0];
  const [stamp, setStamp] = useState(reduced());
  useEffect(() => { if (reduced()) return; const t = setTimeout(() => setStamp(true), 2800); return () => clearTimeout(t); }, []);
  const tied = rows.length > 1 && rows[0].total === rows[1].total;
  const next = () => c.act(() => (last
    ? c.api.hostSet(c.session, { phase: tied ? "stech" : "final" })
    : c.api.hostSet(c.session, { phase: "question", round: r.round + 1, qi: 0, sec: r.sec })));
  return (
    <div className="stack">
      <h2>Zwischenstand nach Runde {r.round + 1}</h2>
      <Board rows={rows} animate />
      {stamp && lead && lead.total > 0 && !tied && <Stamp>{lead.name}</Stamp>}
      {c.isHost
        ? <button className="btn" disabled={c.busy} onClick={next}>{last ? (tied ? "Zur Stechfrage" : "Zum Endstand") : `Runde ${r.round + 2} starten`}</button>
        : <p className="hint pulse">Der Spielleiter geht gleich weiter …</p>}
    </div>
  );
}

export function Final({ c }: { c: Ctx }) {
  const rows = rankRows(c.players, c.answers, ROUNDS.length - 1);
  const dist = (id: string) => { const a = c.answers.find((x) => x.playerId === id && x.qkey === STECH.key); const g = a ? parseNumber(a.answer) : null; return g === null || !a ? Infinity : Math.abs(g - STECH.value); };
  const sorted = [...rows].sort((a, b) => b.total - a.total || dist(a.id) - dist(b.id) || a.name.localeCompare(b.name, "de"));
  const top = sorted.filter((r) => r.total === sorted[0].total && dist(r.id) === dist(sorted[0].id));
  const kingId = top.length === 1 ? top[0].id : top.some((t) => t.id === c.room.king) ? c.room.king : null;
  const ordered = kingId ? [sorted.find((r) => r.id === kingId)!, ...sorted.filter((r) => r.id !== kingId)] : sorted;
  const pl = places(ordered.map((r) => ({ total: r.total })));
  const king = ordered.find((r) => r.id === kingId);
  const guess = (id: string) => c.answers.find((a) => a.playerId === id && a.qkey === STECH.key)?.answer;
  return (
    <div className="stack">
      <h2>Endstand</h2>
      {king ? (
        <>
          <div className="crown" aria-hidden="true">♛</div>
          <p className="king">{king.name}</p>
          <p className="hint center">ist König von Adorf · {king.total} von {TOTAL} Punkten</p>
          <Stamp>König</Stamp>
        </>
      ) : (
        <div className="callout">
          <b>Immer noch Gleichstand!</b> {top.map((t) => t.name).join(" und ")} sind auch bei der Stechfrage gleichauf.
          {c.isHost ? <div className="stack">{top.map((t) => <button key={t.id} className="btn" onClick={() => c.act(() => c.api.hostSet(c.session, { phase: "final", king: t.id }))}>{t.name} krönen</button>)}<p className="hint">Münzwurf oder Schnick-Schnack-Schnuck, dann den König antippen.</p></div>
            : <p className="hint pulse">Der Spielleiter entscheidet …</p>}
        </div>
      )}
      <p className="hint center">Stechfrage: {STECH.text} <b>{STECH.value}</b> (Chronik S. {STECH.page})</p>
      <ol className="final">
        {ordered.map((r, i) => (
          <li key={r.id} className={r.id === kingId ? "king-row" : ""}>
            <span className="pl">{pl[i]}.</span>
            <span className="nm">{r.id === kingId ? "♛ " : ""}{r.name}<small>{titleFor(r.total)}{guess(r.id) ? ` · Tipp ${guess(r.id)}` : ""}</small></span>
            <b>{r.total}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}
