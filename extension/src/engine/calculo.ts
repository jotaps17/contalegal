import { Decimal, ZERO, HUNDRED, money, moneyEven } from "./decimal";
import { compareDates } from "./dates";
import { calcularCorrecao, type ResultadoCorrecao } from "./correcao";
import { calcularJurosSimples, type ResultadoJuros } from "./juros";
import type { Indice, TabelaIndices } from "./indices";

/** Attorney's fees (art. 85 CPC). */
export interface ParametrosHonorarios {
  percentual: Decimal;
  base: "condenacao" | "causa";
  /** Required when base is "causa". */
  valorCausa?: Decimal;
}

/** Procedural fine (CPC/2015), e.g. 10% under art. 523. */
export interface ParametrosMulta {
  percentual: Decimal;
  tipo: "generica" | "523" | "astreinte";
  base: "atualizado" | "causa";
  valorCausa?: Decimal;
}

export interface ParametrosCalculo {
  valorPrincipal: Decimal;
  dataIniCorrecao: string;
  dataFimCorrecao: string;
  indice: Indice;
  /** Monthly default interest in percent. Default 1. */
  taxaJurosAm?: Decimal;
  /** Defaults to dataIniCorrecao. */
  dataIniJuros?: string;
  /** Defaults to dataFimCorrecao. */
  dataFimJuros?: string;
  honorarios?: ParametrosHonorarios;
  multa?: ParametrosMulta;
  despesasAdicionais?: Decimal;
}

export interface ResultadoCalculo {
  parametros: ParametrosCalculo;
  correcao: ResultadoCorrecao;
  juros: ResultadoJuros;
  valorPrincipal: Decimal;
  valorCorrigido: Decimal;
  valorJuros: Decimal;
  valorSubtotal: Decimal;
  valorMulta: Decimal;
  valorHonorarios: Decimal;
  valorDespesas: Decimal;
  valorTotal: Decimal;
}

/** Checks the inputs the same way the Python dataclasses do. Throws with a message for the user. */
export function validarParametros(p: ParametrosCalculo): void {
  if (!p.valorPrincipal.isFinite() || p.valorPrincipal.lte(0)) throw new Error("O valor principal deve ser positivo.");
  if (compareDates(p.dataFimCorrecao, p.dataIniCorrecao) < 0) {
    throw new Error("A data final da correção deve ser igual ou posterior à inicial.");
  }
  if (p.honorarios?.base === "causa" && !p.honorarios.valorCausa) {
    throw new Error("Informe o valor da causa quando os honorários incidirem sobre a causa.");
  }
  for (const [nome, v] of [
    ["taxa de juros", p.taxaJurosAm],
    ["percentual dos honorários", p.honorarios?.percentual],
    ["percentual da multa", p.multa?.percentual],
    ["despesas adicionais", p.despesasAdicionais],
  ] as const) {
    if (v !== undefined && (!v.isFinite() || v.lt(0))) throw new Error(`O campo ${nome} não pode ser negativo.`);
  }
}

/**
 * Full update of a court debt: correction → interest on the corrected value → fine →
 * fees → total. Port of calculolegal/engine/calculo.py.
 */
export function calcular(tabela: TabelaIndices, p: ParametrosCalculo): ResultadoCalculo {
  validarParametros(p);
  const cm = calcularCorrecao(tabela, p.valorPrincipal, p.dataIniCorrecao, p.dataFimCorrecao, p.indice);
  const valorCorrigido = cm.valorCorrigido;

  const juros = calcularJurosSimples(
    valorCorrigido,
    p.taxaJurosAm ?? new Decimal(1),
    p.dataIniJuros ?? p.dataIniCorrecao,
    p.dataFimJuros ?? p.dataFimCorrecao
  );
  const valorSubtotal = moneyEven(valorCorrigido.plus(juros.valorJuros));

  const corrigirCausa = (v: Decimal) =>
    calcularCorrecao(tabela, v, p.dataIniCorrecao, p.dataFimCorrecao, p.indice).valorCorrigido;

  let valorMulta = ZERO;
  if (p.multa) {
    const base = p.multa.base === "causa" && p.multa.valorCausa ? corrigirCausa(p.multa.valorCausa) : valorSubtotal;
    valorMulta = money(base.times(p.multa.percentual).div(HUNDRED));
  }

  let valorHonorarios = ZERO;
  if (p.honorarios) {
    const base = p.honorarios.base === "condenacao" ? valorSubtotal : corrigirCausa(p.honorarios.valorCausa!);
    valorHonorarios = money(base.times(p.honorarios.percentual).div(HUNDRED));
  }

  const valorDespesas = moneyEven(p.despesasAdicionais ?? ZERO);
  const valorTotal = moneyEven(valorSubtotal.plus(valorMulta).plus(valorHonorarios).plus(valorDespesas));

  return {
    parametros: p,
    correcao: cm,
    juros,
    valorPrincipal: p.valorPrincipal,
    valorCorrigido,
    valorJuros: juros.valorJuros,
    valorSubtotal,
    valorMulta,
    valorHonorarios,
    valorDespesas,
    valorTotal,
  };
}
