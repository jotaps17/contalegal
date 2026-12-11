import { describe, expect, it } from "vitest";
import ref from "./referencia-python.json";
import snapshot from "../src/data/indices.json";
import {
  Decimal,
  calcular,
  calcularCdaMt,
  calcularCorrecao,
  calcularCorrecaoEncadeada,
  calcularJurosSimples,
  IndiceIndisponivelError,
  monthsBetween,
  monthsInRange,
  parseDate,
  type TabelaIndices,
} from "../src/engine";

const tabela = snapshot.series as TabelaIndices;
const D = (v: string | number) => new Decimal(v);

/**
 * Every expected value below was produced by the ContaLegal Python engine
 * (calculolegal/engine) on the same index data. The TypeScript port must match to the cent.
 */
describe("matches the Python engine", () => {
  it("full calculation with IPCA-E, interest from a later date, art. 523 fine, fees and expenses", () => {
    const r = calcular(tabela, {
      valorPrincipal: D("10000"),
      dataIniCorrecao: "2022-01-10",
      dataFimCorrecao: "2024-12-20",
      indice: "IPCA-E",
      taxaJurosAm: D("1"),
      dataIniJuros: "2022-03-05",
      honorarios: { percentual: D("10"), base: "condenacao" },
      multa: { percentual: D("10"), tipo: "523", base: "atualizado" },
      despesasAdicionais: D("350.555"),
    });
    const e = ref.calculo_ipcae;
    expect(r.valorCorrigido.toFixed(2)).toBe(e.corrigido);
    expect(r.correcao.fatorAcumulado.toFixed(8)).toBe(e.fator);
    expect(r.correcao.variacaoPct.toFixed(4)).toBe(e.variacao);
    expect(r.valorJuros.toFixed(2)).toBe(e.juros);
    expect(String(r.juros.nMeses)).toBe(e.meses_juros);
    expect(r.valorSubtotal.toFixed(2)).toBe(e.subtotal);
    expect(r.valorMulta.toFixed(2)).toBe(e.multa);
    expect(r.valorHonorarios.toFixed(2)).toBe(e.honorarios);
    expect(r.valorDespesas.toFixed(2)).toBe(e.despesas);
    expect(r.valorTotal.toFixed(2)).toBe(e.total);
    expect(String(r.correcao.parcelas.length)).toBe(e.n_parcelas);
  });

  it("TJSP table over 10 years, fine and fees on the corrected value of the claim", () => {
    const r = calcular(tabela, {
      valorPrincipal: D("123456.78"),
      dataIniCorrecao: "2015-01-01",
      dataFimCorrecao: "2025-05-31",
      indice: "TJSP",
      taxaJurosAm: D("0.5"),
      honorarios: { percentual: D("15"), base: "causa", valorCausa: D("50000") },
      multa: { percentual: D("2"), tipo: "generica", base: "causa", valorCausa: D("50000") },
    });
    const e = ref.calculo_tjsp_causa;
    expect(r.valorCorrigido.toFixed(2)).toBe(e.corrigido);
    expect(r.correcao.fatorAcumulado.toFixed(8)).toBe(e.fator);
    expect(r.valorJuros.toFixed(2)).toBe(e.juros);
    expect(r.valorSubtotal.toFixed(2)).toBe(e.subtotal);
    expect(r.valorMulta.toFixed(2)).toBe(e.multa);
    expect(r.valorHonorarios.toFixed(2)).toBe(e.honorarios);
    expect(r.valorTotal.toFixed(2)).toBe(e.total);
  });

  it.each(["cda_3fases", "cda_fase1", "cda_fase23", "cda_fase3"] as const)("CDA-MT %s", (nome) => {
    const e = ref[nome];
    const r = calcularCdaMt(tabela, D("5000"), e.ini, e.fim);
    expect(r.valorAtualizado.toFixed(2)).toBe(e.atualizado);
    expect(r.fatorTotal.toFixed(8)).toBe(e.fator);
    expect(r.variacaoPct.toFixed(4)).toBe(e.variacao);
    expect(r.diferenca.toFixed(2)).toBe(e.diferenca);
    expect(r.fases.map((f) => [f.indice, f.dataIni, f.dataFim, f.valorSaida.toFixed(2)])).toEqual(e.fases);
  });

  it("chained correction IGP-DI then IPCA", () => {
    const rs = calcularCorrecaoEncadeada(tabela, D("1000"), [
      { dataIni: "2005-01-01", dataFim: "2021-04-01", indice: "IGP-DI" },
      { dataIni: "2021-05-01", dataFim: "2024-02-01", indice: "IPCA" },
    ]);
    expect(rs.map((r) => [r.valorCorrigido.toFixed(2), r.fatorAcumulado.toFixed(8)])).toEqual(ref.encadeada);
  });

  it("rounding on one cent", () => {
    const c = calcularCorrecao(tabela, D("0.01"), "2024-03-01", "2026-06-01", "SELIC");
    expect([c.valorCorrigido.toFixed(2), c.fatorAcumulado.toFixed(8)]).toEqual(ref.selic_centavo);
  });
});

describe("rules", () => {
  it("counts correction months inclusively and interest months by calendar difference", () => {
    expect(monthsInRange("2024-01-31", "2024-03-01")).toHaveLength(3);
    expect(monthsBetween("2024-01-31", "2024-03-01")).toBe(2);
    expect(monthsBetween("2024-01-01", "2024-01-31")).toBe(0);
  });

  it("simple interest is linear on the base", () => {
    const j = calcularJurosSimples(D("1000"), D("1"), "2024-01-01", "2025-01-01");
    expect(j.nMeses).toBe(12);
    expect(j.valorJuros.toFixed(2)).toBe("120.00");
    expect(j.percentualTotal.toFixed(2)).toBe("12.00");
  });

  it("names the missing months when an index is not available", () => {
    expect(() => calcularCorrecao(tabela, D("100"), "2026-05-01", "2026-08-01", "SELIC")).toThrow(IndiceIndisponivelError);
    try {
      calcularCorrecao(tabela, D("100"), "2026-05-01", "2026-08-01", "SELIC");
    } catch (e) {
      expect((e as IndiceIndisponivelError).faltantes).toEqual(["2026-07", "2026-08"]);
    }
  });

  it("rejects bad input", () => {
    expect(() => parseDate("2024-02-30")).toThrow();
    expect(() => parseDate("30/01/2024")).toThrow();
    expect(() =>
      calcular(tabela, { valorPrincipal: D("0"), dataIniCorrecao: "2022-01-01", dataFimCorrecao: "2022-02-01", indice: "IPCA-E" })
    ).toThrow(/positivo/);
    expect(() =>
      calcular(tabela, { valorPrincipal: D("10"), dataIniCorrecao: "2022-03-01", dataFimCorrecao: "2022-02-01", indice: "IPCA-E" })
    ).toThrow(/posterior/);
    expect(() =>
      calcular(tabela, {
        valorPrincipal: D("10"), dataIniCorrecao: "2022-01-01", dataFimCorrecao: "2022-02-01", indice: "IPCA-E",
        honorarios: { percentual: D("10"), base: "causa" },
      })
    ).toThrow(/valor da causa/);
  });
});
