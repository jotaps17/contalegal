import { monthKey, monthsInRange, compareDates } from "./dates";

/** Indices supported, as in the ContaLegal Python engine. */
export const INDICES = ["IPCA", "IPCA-E", "IPCA-15", "INPC", "IGP-M", "IGP-DI", "SELIC", "TR", "TJSP"] as const;
export type Indice = (typeof INDICES)[number];

export const isIndice = (v: unknown): v is Indice => typeof v === "string" && (INDICES as readonly string[]).includes(v);

/** BCB/SGS series codes (https://www3.bcb.gov.br/sgspub/). TJSP comes from the court's own table. */
export const BCB_SERIES: Record<Exclude<Indice, "TJSP">, number> = {
  IPCA: 433,
  "IPCA-E": 10764,
  "IPCA-15": 10773,
  INPC: 188,
  "IGP-M": 189,
  "IGP-DI": 190,
  SELIC: 4390,
  TR: 226,
};

export const DESCRICOES: Record<Indice, string> = {
  IPCA: "IPCA – Índice de Preços ao Consumidor Amplo (IBGE)",
  "IPCA-E": "IPCA-E – Referência padrão JF e Previdenciário (IBGE)",
  "IPCA-15": "IPCA-15 – Variação dos primeiros 15 dias (IBGE)",
  INPC: "INPC – Índice Nacional de Preços ao Consumidor (IBGE)",
  "IGP-M": "IGP-M – Índice Geral de Preços do Mercado (FGV)",
  "IGP-DI": "IGP-DI – Índice Geral de Preços - Disp. Interna (FGV)",
  SELIC: "SELIC – Taxa Selic acumulada no mês (BCB)",
  TR: "TR – Taxa Referencial (BCB)",
  TJSP: "TJSP – Tabela Prática do Tribunal de Justiça de SP",
};

/** Monthly rate in percent, as a decimal string, keyed by "AAAA-MM". */
export type SerieMensal = Record<string, string>;
/** All series available to a calculation. */
export type TabelaIndices = Partial<Record<Indice, SerieMensal>>;

export interface TaxaMensal {
  ano: number;
  mes: number;
  /** Monthly change in percent, e.g. "0.35" = 0.35% in the month. */
  taxa: string;
}

/** A month the calculation needs but the table does not have. */
export class IndiceIndisponivelError extends Error {
  constructor(public indice: Indice, public faltantes: string[]) {
    super(
      `Taxa ${indice} não disponível para ${faltantes.join(", ")}. ` +
        "Atualize os índices do Banco Central ou verifique se o índice já foi divulgado."
    );
    this.name = "IndiceIndisponivelError";
  }
}

/** Monthly rates of `indice` from `ini` to `fim` (months included). Throws if any month is missing. */
export function getTaxas(tabela: TabelaIndices, indice: Indice, ini: string, fim: string): TaxaMensal[] {
  if (compareDates(fim, ini) < 0) throw new Error("A data final deve ser igual ou posterior à inicial.");
  const serie = tabela[indice] ?? {};
  const meses = monthsInRange(ini, fim);
  const faltantes = meses.map((m) => monthKey(m.ano, m.mes)).filter((k) => !(k in serie));
  if (faltantes.length) throw new IndiceIndisponivelError(indice, faltantes);
  return meses.map(({ ano, mes }) => ({ ano, mes, taxa: serie[monthKey(ano, mes)]! }));
}
