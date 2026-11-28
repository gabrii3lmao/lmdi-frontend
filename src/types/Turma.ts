export type Turma = {
  _id: string;
  name: string;
  source?: "manual" | "suap";
  suapDiarioId?: number;
  suapAnoLetivo?: number;
  suapPeriodoLetivo?: number;
};
