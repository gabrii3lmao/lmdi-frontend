import api from "./api";
import type {
  SuapAuthenticateResponse,
  SuapDiarioSummary,
  SuapImportResponse,
  SuapPeriodsResponse,
  SuapStatus,
} from "@/types/Suap";

export const suapService = {
  authenticate: (username: string, password: string) =>
    api.post<SuapAuthenticateResponse>("/suap/authenticate", {
      username,
      password,
    }),

  getPeriods: () => api.get<SuapPeriodsResponse>("/suap/periods"),

  getDiarios: (ano: number, periodo: number) =>
    api.get<{ diarios: SuapDiarioSummary[] }>("/suap/diarios", {
      params: { ano, periodo },
    }),

  importClasses: (ano: number, periodo: number, diarioIds?: number[]) =>
    api.post<SuapImportResponse>("/suap/import", {
      ano,
      periodo,
      diarioIds,
    }),

  getStatus: () => api.get<SuapStatus>("/suap/status"),

  disconnect: () => api.delete("/suap/connection"),
};
