export type Phase = "lobby" | "question" | "reveal" | "board" | "stech" | "final";

export interface Room {
  code: string;
  phase: Phase;
  round: number;
  qi: number;
  sec: number;
  qStartedAt: number; // ms, Serverzeit
  answered: number;
  king: string | null;
  hostPlayer: string | null;
}
export interface Player { id: string; name: string; points: number }
export interface Answer { playerId: string; qkey: string; answer: string; answeredAt: number; points: number; correct: boolean }
export interface Snapshot { room: Room | null; players: Player[]; answers: Answer[] }
export interface Session { code: string; playerId: string; token: string; hostToken?: string }
export interface ScoreEntry { player_id: string; qkey: string; points: number; correct: boolean }
export interface HostPatch { phase: Phase; round?: number; qi?: number; sec?: number; king?: string }

export interface Api {
  mode: "online" | "lokal";
  serverNow(): Promise<number>;
  createRoom(name: string): Promise<Session>;
  joinRoom(code: string, name: string): Promise<Session>;
  hostSet(s: Session, patch: HostPatch): Promise<void>;
  submit(s: Session, qkey: string, answer: string): Promise<void>;
  applyScores(s: Session, scores: ScoreEntry[]): Promise<void>;
  fetch(code: string): Promise<Snapshot>;
  subscribe(code: string, onChange: () => void): () => void;
}
