#!/usr/bin/env node
/**
 * Refreshes src/data/indices.json, the snapshot bundled in the extension, from the Banco
 * Central's SGS API. Run with network access to api.bcb.gov.br:  npm run indices
 *
 * Every response is validated before it is written; one bad series fails the whole run, so
 * a partial or malformed snapshot is never committed. The TJSP table is not on the SGS API
 * and is kept as it is (it comes from calculolegal/data/tjsp.csv).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/** Must match BCB_SERIES in src/engine/indices.ts (a test checks this). */
export const SERIES = {
  IPCA: 433,
  "IPCA-E": 10764,
  "IPCA-15": 10773,
  INPC: 188,
  "IGP-M": 189,
  "IGP-DI": 190,
  SELIC: 4390,
  TR: 226,
};

const BASE = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.";
const DATA_BCB = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const VALOR = /^-?\d{1,4}(\.\d{1,8})?$/;
const INICIO = 2000;
const JANELA = 10;

export function parse(json) {
  if (!Array.isArray(json)) throw new Error("resposta não é uma lista");
  const out = {};
  for (const item of json) {
    const m = typeof item?.data === "string" ? DATA_BCB.exec(item.data) : null;
    if (!m || typeof item?.valor !== "string" || !VALOR.test(item.valor)) {
      throw new Error(`item inesperado: ${JSON.stringify(item).slice(0, 80)}`);
    }
    out[`${m[3]}-${m[2]}`] = item.valor;
  }
  return out;
}

async function buscar(codigo, hoje) {
  const serie = {};
  for (let ano = INICIO; ano <= hoje.getFullYear(); ano += JANELA) {
    const fim = Math.min(ano + JANELA - 1, hoje.getFullYear());
    const url = `${BASE}${codigo}/dados?formato=json&dataInicial=01/01/${ano}&dataFinal=31/12/${fim}`;
    const resp = await fetch(url, { headers: { accept: "application/json" } });
    if (resp.status === 404) continue;
    if (!resp.ok) throw new Error(`série ${codigo}: HTTP ${resp.status}`);
    Object.assign(serie, parse(await resp.json()));
  }
  if (Object.keys(serie).length === 0) throw new Error(`série ${codigo} veio vazia`);
  return Object.fromEntries(Object.entries(serie).sort(([a], [b]) => a.localeCompare(b)));
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const arquivo = join(root, "src/data/indices.json");
  const atual = JSON.parse(readFileSync(arquivo, "utf8"));
  const hoje = new Date();
  const series = {};
  for (const [nome, codigo] of Object.entries(SERIES)) {
    process.stdout.write(`${nome} (${codigo})… `);
    series[nome] = await buscar(codigo, hoje);
    const meses = Object.keys(series[nome]);
    console.log(`${meses[0]} a ${meses[meses.length - 1]}`);
  }
  if (atual.series?.TJSP) series.TJSP = atual.series.TJSP;
  const novo = {
    geradoEm: hoje.toISOString().slice(0, 10),
    fonte: "Banco Central do Brasil, SGS (api.bcb.gov.br), e Tabela Prática TJSP (calculolegal/data/tjsp.csv).",
    series,
  };
  writeFileSync(arquivo, JSON.stringify(novo, null, 1) + "\n");
  console.log(`Gravado ${arquivo}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(`Falhou: ${e.message}`);
    process.exit(1);
  });
}
