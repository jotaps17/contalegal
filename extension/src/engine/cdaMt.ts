import { Decimal, ONE, HUNDRED, money, factor8, round } from "./decimal";
import { compareDates, maxDate, minDate } from "./dates";
import { calcularCorrecao, type ResultadoCorrecao } from "./correcao";
import { calcularJurosSimples, type ResultadoJuros } from "./juros";
import type { Indice, TabelaIndices } from "./indices";

/**
 * Update of Mato Grosso state tax-debt certificates (CDA-MT), in three phases fixed by law.
 * Port of calculolegal/engine/calculo_cda_mt.py.
 *
 *   Phase 1: IGP-DI + 1% a.m. until Apr/2021 (art. 47-A Lei 7.098/98)
 *   Phase 2: IPCA + 1% a.m. May/2021 to Feb/2024 (Lei 11.329/2021, Portaria SEFAZ-MT 094/2021)
 *   Phase 3: SELIC (correction and interest together) from Mar/2024 (Lei 12.358/2023, Decreto 762/2024)
 */
const FIM_IGPDI = "2021-04-01";
const INI_IPCA = "2021-05-01";
const FIM_IPCA = "2024-02-01";
const INI_SELIC = "2024-03-01";

export interface FaseCdaMt {
  nome: string;
  indice: Indice;
  dataIni: string;
  dataFim: string;
  valorEntrada: Decimal;
  correcao: ResultadoCorrecao;
  /** Absent in phase 3 (SELIC already includes interest). */
  juros?: ResultadoJuros;
  valorSaida: Decimal;
  fundamentoLegal: string;
}

export interface ResultadoCdaMt {
  valorOriginal: Decimal;
  valorAtualizado: Decimal;
  fases: FaseCdaMt[];
  fatorTotal: Decimal;
  variacaoPct: Decimal;
  diferenca: Decimal;
}

export function calcularCdaMt(tabela: TabelaIndices, valorCda: Decimal, dataInicio: string, dataFim: string): ResultadoCdaMt {
  if (!valorCda.isFinite() || valorCda.lte(0)) throw new Error("O valor da CDA deve ser positivo.");
  if (compareDates(dataFim, dataInicio) < 0) throw new Error("A data final deve ser igual ou posterior à inicial.");

  const fases: FaseCdaMt[] = [];
  let atual = valorCda;

  const faseComJuros = (nome: string, indice: Indice, ini: string, fim: string, fundamento: string) => {
    const cm = calcularCorrecao(tabela, atual, ini, fim, indice);
    const j = calcularJurosSimples(cm.valorCorrigido, ONE, ini, fim);
    const saida = money(cm.valorCorrigido.plus(j.valorJuros));
    fases.push({ nome, indice, dataIni: ini, dataFim: fim, valorEntrada: atual, correcao: cm, juros: j, valorSaida: saida, fundamentoLegal: fundamento });
    atual = saida;
  };

  let encerrado = false;
  if (compareDates(dataInicio, FIM_IGPDI) <= 0) {
    faseComJuros("Fase 1 — IGP-DI + 1% a.m.", "IGP-DI", dataInicio, minDate(dataFim, FIM_IGPDI),
      "Art. 47-A Lei 7.098/98 (redação anterior à Lei 11.329/2021)");
    if (compareDates(dataFim, FIM_IGPDI) <= 0) encerrado = true;
  }

  if (!encerrado) {
    const iniF2 = maxDate(dataInicio, INI_IPCA);
    if (compareDates(iniF2, FIM_IPCA) <= 0 && compareDates(dataFim, INI_IPCA) >= 0) {
      faseComJuros("Fase 2 — IPCA + 1% a.m.", "IPCA", iniF2, minDate(dataFim, FIM_IPCA),
        "Lei 11.329/2021 + Portaria SEFAZ-MT 094/2021 + Decreto 916/2021");
    }
    if (compareDates(dataFim, INI_SELIC) >= 0) {
      const iniF3 = maxDate(dataInicio, INI_SELIC);
      const cm = calcularCorrecao(tabela, atual, iniF3, dataFim, "SELIC");
      fases.push({
        nome: "Fase 3 — SELIC (correção + juros unificados)",
        indice: "SELIC",
        dataIni: iniF3,
        dataFim,
        valorEntrada: atual,
        correcao: cm,
        valorSaida: cm.valorCorrigido,
        fundamentoLegal: "Lei 12.358/2023 + Decreto 762/2024 (vigência Mar/2024)",
      });
      atual = cm.valorCorrigido;
    }
  }

  const fatorTotal = factor8(atual.div(valorCda));
  return {
    valorOriginal: valorCda,
    valorAtualizado: atual,
    fases,
    fatorTotal,
    variacaoPct: round(fatorTotal.minus(ONE).times(HUNDRED), 4),
    diferenca: atual.minus(valorCda).toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN),
  };
}
