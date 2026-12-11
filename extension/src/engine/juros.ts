import { Decimal, HUNDRED, money, round } from "./decimal";
import { compareDates, monthsBetween } from "./dates";

export interface ResultadoJuros {
  tipo: "simples";
  dataIni: string;
  dataFim: string;
  baseCalculo: Decimal;
  taxaAm: Decimal;
  nMeses: number;
  valorJuros: Decimal;
  percentualTotal: Decimal;
}

/**
 * Simple default interest at a fixed monthly rate: base × taxa/100 × months.
 * Months are counted by calendar month (Jan→Mar = 2). Port of calculolegal/engine/juros.py.
 */
export function calcularJurosSimples(base: Decimal, taxaAm: Decimal, dataIni: string, dataFim: string): ResultadoJuros {
  if (compareDates(dataFim, dataIni) < 0) {
    throw new Error("A data final dos juros deve ser igual ou posterior à inicial.");
  }
  const n = monthsBetween(dataIni, dataFim);
  return {
    tipo: "simples",
    dataIni,
    dataFim,
    baseCalculo: base,
    taxaAm,
    nMeses: n,
    valorJuros: money(base.times(taxaAm).div(HUNDRED).times(n)),
    percentualTotal: round(taxaAm.times(n), 2),
  };
}
