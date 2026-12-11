import { Decimal, ONE, HUNDRED, money, factor8, round } from "./decimal";
import { getTaxas, type Indice, type TabelaIndices } from "./indices";

/** One month of the correction: the "memória de cálculo" filed with the court. */
export interface ParcelaCorrecao {
  ano: number;
  mes: number;
  taxaPct: Decimal;
  fator: Decimal;
  valorInicio: Decimal;
  valorFim: Decimal;
}

export interface ResultadoCorrecao {
  indice: Indice;
  dataIni: string;
  dataFim: string;
  valorOriginal: Decimal;
  valorCorrigido: Decimal;
  fatorAcumulado: Decimal;
  parcelas: ParcelaCorrecao[];
  /** Total change in percent, 4 places. */
  variacaoPct: Decimal;
}

/**
 * Monetary correction month by month, every month from dataIni to dataFim included:
 * valor × Π (1 + taxa/100). Factors at 8 places, balance at 2 places, both half up.
 * Port of calculolegal/engine/correcao.py.
 */
export function calcularCorrecao(
  tabela: TabelaIndices,
  valor: Decimal,
  dataIni: string,
  dataFim: string,
  indice: Indice
): ResultadoCorrecao {
  const taxas = getTaxas(tabela, indice, dataIni, dataFim);
  let fatorAcumulado = ONE;
  let corrente = valor;
  const parcelas: ParcelaCorrecao[] = [];
  for (const t of taxas) {
    const taxaPct = new Decimal(t.taxa);
    const fator = factor8(ONE.plus(taxaPct.div(HUNDRED)));
    const antes = corrente;
    corrente = money(corrente.times(fator));
    fatorAcumulado = factor8(fatorAcumulado.times(fator));
    parcelas.push({ ano: t.ano, mes: t.mes, taxaPct, fator, valorInicio: antes, valorFim: corrente });
  }
  return {
    indice,
    dataIni,
    dataFim,
    valorOriginal: valor,
    valorCorrigido: corrente,
    fatorAcumulado,
    parcelas,
    variacaoPct: round(fatorAcumulado.minus(ONE).times(HUNDRED), 4),
  };
}

export interface Trecho {
  dataIni: string;
  dataFim: string;
  indice: Indice;
}

/** Correction with a change of index along the way: each stretch starts from the previous result. */
export function calcularCorrecaoEncadeada(tabela: TabelaIndices, valor: Decimal, trechos: Trecho[]): ResultadoCorrecao[] {
  const out: ResultadoCorrecao[] = [];
  let atual = valor;
  for (const t of trechos) {
    const r = calcularCorrecao(tabela, atual, t.dataIni, t.dataFim, t.indice);
    out.push(r);
    atual = r.valorCorrigido;
  }
  return out;
}
