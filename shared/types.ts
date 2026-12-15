export type Identity = { name: string; student: string; kelas: string };

export type Item = { id: string; name: string; price: number; category: string };
export type Theme = { id: string; label: string; items: Item[] };

export type Option = { id: string; text: string };
export type Question = {
  id: string;
  number: number;
  title: string;
  context: string;
  instruction: string;
  kind: "single" | "match" | "order";
  options: Option[];
  rows?: string[];
};
export type Answer = string | string[];

export type TicketStatus = "todo" | "active" | "done";

export type Ticket1State = {
  status: TicketStatus;
  fallback: boolean;
  score: number;
  deadline: number;
};
export type Ticket2State = {
  status: TicketStatus;
  fallback: boolean;
  score: number;
  // deadline 0 = belum beneran mulai jalan (nunggu client confirm lewat action "ready",
  // atau nunggu grace period abis). Lihat effectiveDeadline() di server/api.ts.
  deadline: number;
  activatedAt: number;
  favorites: string[];
};
export type Ticket3State = {
  status: TicketStatus;
  fallback: boolean;
  // Skor per-soal 0..1 (partial credit buat match/order), bukan boolean lagi.
  answers: number[];
  questionIds: string[];
  deadline: number;
  activatedAt: number;
};

export type Run = {
  v: 1;
  id: string;
  identity: Identity;
  theme: Theme;
  startedAt: number;
  expiresAt: number;
  revision: number;
  t1: Ticket1State;
  t2: Ticket2State;
  t3: Ticket3State;
};

export type Receipt = {
  v: 1;
  id: string;
  identity: Identity;
  theme: string;
  t1Score: number;
  t2Score: number;
  t3Score: number;
  total: number;
  startedAt: number;
  finishedAt: number;
};
