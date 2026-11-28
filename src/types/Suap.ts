export interface SuapPeriodo {
  ano_letivo: number;
  periodo_letivo: number;
}

export interface SuapDiarioSummary {
  id: number;
  anoLetivo: number;
  periodoLetivo: number;
  componenteCurricular: string;
  locaisDeAula: string[];
  dataInicio: string;
  dataFim: string;
}

export interface SuapStatus {
  connected: boolean;
  username: string | null;
  lastSyncAt: string | null;
}

export interface SuapAuthenticateResponse {
  connected: boolean;
  username: string;
  periods: SuapPeriodo[];
  currentPeriod: SuapPeriodo | null;
}

export interface SuapPeriodsResponse {
  periods: SuapPeriodo[];
  currentPeriod: SuapPeriodo | null;
}

export interface SuapImportResponse {
  created: number;
  updated: number;
}
