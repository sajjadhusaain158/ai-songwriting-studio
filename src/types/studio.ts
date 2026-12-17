export type GenerationType = "lyrics" | "music_prompt";

export type LyricInput = {
  topic: string;
  genre: string;
  mood: string;
  language: string;
};

export type MusicPromptInput = {
  idea: string;
  genre: string;
  mood: string;
  instruments: string;
  vocalStyle: string;
  tempo: string;
};

export type GenerationRecord = {
  id: string;
  type: GenerationType;
  input: unknown;
  output: string;
  createdAt: string;
};

export type GenerationSuccess = {
  output: string;
  persisted: boolean;
  warning?: string;
  balance?: number;
  id?: string;
};

export type StudioAccount = {
  id: string;
  email: string | null;
  displayName: string | null;
  profileWarning: string | null;
};

export type HistoryData = {
  entries: GenerationRecord[];
  page: number;
  pageSize: number;
  total: number;
  skipped: number;
};

export type DashboardData = {
  balance: number;
  lyricCount: number;
  musicCount: number;
  recent: GenerationRecord[];
};

export type LoadState<T> =
  | { status: "unconfigured"; message: string }
  | { status: "unauthenticated" }
  | { status: "error"; message: string }
  | { status: "ok"; data: T };
