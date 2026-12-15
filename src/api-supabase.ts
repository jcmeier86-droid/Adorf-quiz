import { createClient } from "@supabase/supabase-js";
import type { Answer, Api, HostPatch, Player, Room, ScoreEntry, Session, Snapshot } from "./types";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;
export const hasBackend = Boolean(url && key);

const ms = (v: string | null) => (v ? new Date(v).getTime() : 0);

export function makeSupabaseApi(): Api {
  const sb = createClient(url!, key!, { auth: { persistSession: false } });
  const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data as T;
  };
  return {
    mode: "online",
    async serverNow() { return ms(await rpc<string>("server_now", {})); },
    async createRoom(name) {
      const d = await rpc<any>("create_room", { p_name: name });
      return { code: d.code, playerId: d.player_id, token: d.token, hostToken: d.host_token };
    },
    async joinRoom(code, name) {
      const d = await rpc<any>("join_room", { p_code: code, p_name: name });
      return { code: d.code, playerId: d.player_id, token: d.token };
    },
    async hostSet(s, p: HostPatch) {
      await rpc("host_set", { p_code: s.code, p_host_token: s.hostToken, p_phase: p.phase, p_round: p.round ?? null, p_qi: p.qi ?? null, p_sec: p.sec ?? null, p_king: p.king ?? null });
    },
    async submit(s, qkey, answer) {
      await rpc("submit_answer", { p_code: s.code, p_player: s.playerId, p_token: s.token, p_qkey: qkey, p_answer: answer });
    },
    async applyScores(s, scores: ScoreEntry[]) {
      await rpc("apply_scores", { p_code: s.code, p_host_token: s.hostToken, p_scores: scores });
    },
    async fetch(code): Promise<Snapshot> {
      const [r, p, a] = await Promise.all([
        sb.from("rooms").select("*").eq("code", code).maybeSingle(),
        sb.from("players").select("id,name,points").eq("room_code", code),
        sb.from("answers").select("*").eq("room_code", code),
      ]);
      if (r.error) throw new Error(r.error.message);
      const row = r.data;
      const room: Room | null = row ? { code: row.code, phase: row.phase, round: row.round, qi: row.qi, sec: row.sec, qStartedAt: ms(row.q_started_at), answered: row.answered, king: row.king, hostPlayer: row.host_player } : null;
      const players: Player[] = (p.data ?? []).map((x: any) => ({ id: x.id, name: x.name, points: x.points }));
      const answers: Answer[] = (a.data ?? []).map((x: any) => ({ playerId: x.player_id, qkey: x.qkey, answer: x.answer, answeredAt: ms(x.answered_at), points: x.points, correct: x.correct }));
      return { room, players, answers };
    },
    subscribe(code, onChange) {
      let t: ReturnType<typeof setTimeout> | undefined;
      const kick = () => { clearTimeout(t); t = setTimeout(onChange, 80); };
      const ch = sb.channel(`quiz-${code}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${code}` }, kick)
        .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `room_code=eq.${code}` }, kick)
        .on("postgres_changes", { event: "*", schema: "public", table: "answers", filter: `room_code=eq.${code}` }, kick)
        .subscribe();
      const poll = setInterval(onChange, 3000); // Sicherheitsnetz, falls Realtime hakt
      return () => { clearTimeout(t); clearInterval(poll); void sb.removeChannel(ch); };
    },
  };
}
