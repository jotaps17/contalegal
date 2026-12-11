import { BCB_SERIES, type Indice, type SerieMensal, type TabelaIndices } from "../engine/indices";

/**
 * Access to the Banco Central's public SGS API, the only network destination of the
 * extension. Host access is an optional permission, asked for only when the user clicks
 * "Atualizar índices"; without it the calculator uses the indices bundled in the package.
 */
export const BCB_ORIGIN = "https://api.bcb.gov.br/*";
const BCB_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.";
const STORAGE_KEY = "indicesBcb";
/** First month fetched when updating. */
export const INICIO_SERIES = { ano: 2000, mes: 1 };
/** The API limits each query window; 10 years is safe for monthly series. */
const JANELA_ANOS = 10;

const DATA_BCB = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const VALOR = /^-?\d{1,4}(\.\d{1,8})?$/;

/**
 * Validates and converts an SGS response ([{data:"DD/MM/AAAA", valor:"0.35"}, …]) into
 * {"AAAA-MM": "0.35"}. Anything unexpected throws: the response is untrusted input.
 */
export function parseRespostaBcb(json: unknown): SerieMensal {
  if (!Array.isArray(json)) throw new Error("Resposta inesperada do Banco Central.");
  const out: SerieMensal = {};
  for (const item of json) {
    const data = (item as { data?: unknown })?.data;
    const valor = (item as { valor?: unknown })?.valor;
    const m = typeof data === "string" ? DATA_BCB.exec(data) : null;
    if (!m || typeof valor !== "string" || !VALOR.test(valor)) {
      throw new Error("Resposta inesperada do Banco Central.");
    }
    out[`${m[3]}-${m[2]}`] = valor;
  }
  return out;
}

const fmt = (ano: number, mes: number, dia: number) =>
  `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`;

/** Fetches one series from INICIO_SERIES to `hoje`, in windows of JANELA_ANOS. */
export async function buscarSerie(codigo: number, hoje = new Date()): Promise<SerieMensal> {
  const serie: SerieMensal = {};
  for (let ano = INICIO_SERIES.ano; ano <= hoje.getFullYear(); ano += JANELA_ANOS) {
    const fimAno = Math.min(ano + JANELA_ANOS - 1, hoje.getFullYear());
    const url =
      `${BCB_URL}${codigo}/dados?formato=json` +
      `&dataInicial=${encodeURIComponent(fmt(ano, 1, 1))}&dataFinal=${encodeURIComponent(fmt(fimAno, 12, 31))}`;
    const resp = await fetch(url, { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
    if (resp.status === 404) continue; // no data in this window
    if (!resp.ok) throw new Error(`Banco Central respondeu ${resp.status}.`);
    Object.assign(serie, parseRespostaBcb(await resp.json()));
  }
  return serie;
}

export interface IndicesSalvos {
  atualizadoEm: string;
  series: TabelaIndices;
}

/** Asks for access to api.bcb.gov.br. Must be called from a click handler. */
export function pedirPermissao(): Promise<boolean> {
  return chrome.permissions.request({ origins: [BCB_ORIGIN] });
}

export function temPermissao(): Promise<boolean> {
  return chrome.permissions.contains({ origins: [BCB_ORIGIN] });
}

/** Downloads every BCB series and saves them in local storage. */
export async function atualizarIndices(onProgresso?: (indice: Indice) => void): Promise<IndicesSalvos> {
  const series: TabelaIndices = {};
  for (const [indice, codigo] of Object.entries(BCB_SERIES) as [Indice, number][]) {
    onProgresso?.(indice);
    series[indice] = await buscarSerie(codigo);
  }
  const salvos: IndicesSalvos = { atualizadoEm: new Date().toISOString().slice(0, 10), series };
  await chrome.storage.local.set({ [STORAGE_KEY]: salvos });
  return salvos;
}

export async function lerIndicesSalvos(): Promise<IndicesSalvos | undefined> {
  const r = await chrome.storage.local.get(STORAGE_KEY);
  const v = r[STORAGE_KEY] as IndicesSalvos | undefined;
  if (!v || typeof v.atualizadoEm !== "string" || typeof v.series !== "object" || v.series === null) return undefined;
  // Re-validate what was stored before trusting it in a calculation.
  const series: TabelaIndices = {};
  for (const [k, s] of Object.entries(v.series)) {
    if (k in BCB_SERIES && s && typeof s === "object" && Object.values(s).every((x) => typeof x === "string" && VALOR.test(x))) {
      series[k as Indice] = s as SerieMensal;
    }
  }
  return { atualizadoEm: v.atualizadoEm, series };
}

/** Bundled snapshot first, then any newer downloaded months on top. */
export function combinarTabelas(base: TabelaIndices, extra?: TabelaIndices): TabelaIndices {
  const out: TabelaIndices = {};
  for (const [k, v] of Object.entries(base)) out[k as Indice] = { ...v };
  for (const [k, v] of Object.entries(extra ?? {})) out[k as Indice] = { ...(out[k as Indice] ?? {}), ...v };
  return out;
}

/** Last month available for an index, "AAAA-MM", or undefined. */
export function ultimoMes(serie?: SerieMensal): string | undefined {
  const ks = Object.keys(serie ?? {});
  return ks.length ? ks.sort()[ks.length - 1] : undefined;
}
