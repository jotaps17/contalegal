import snapshot from "../data/indices.json";
import {
  Decimal,
  DESCRICOES,
  INDICES,
  calcular,
  calcularCdaMt,
  formatDateBR,
  isIndice,
  parseDate,
  type ParcelaCorrecao,
  type ResultadoCalculo,
  type ResultadoCdaMt,
  type TabelaIndices,
} from "../engine";
import { atualizarIndices, combinarTabelas, lerIndicesSalvos, pedirPermissao, ultimoMes } from "../shared/bcb";
import { brl, mesAno, num, parseNumeroBR } from "../shared/format";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let tabela: TabelaIndices = snapshot.series as TabelaIndices;
let textoMemoria = "";

/** Builds an element with text only (never HTML), so no input can inject markup. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

function linha(cells: string[], numericFrom = 1, header = false): HTMLTableRowElement {
  const tr = el("tr");
  cells.forEach((c, i) => tr.append(el(header ? "th" : "td", c, i >= numericFrom ? "n" : undefined)));
  return tr;
}

// ── Indices ──────────────────────────────────────────────────────────────────

async function carregarIndices(): Promise<void> {
  const salvos = await lerIndicesSalvos();
  tabela = combinarTabelas(snapshot.series as TabelaIndices, salvos?.series);
  const status = $("statusIndices");
  status.textContent = salvos
    ? `Índices do BCB atualizados em ${formatDateBR(salvos.atualizadoEm)}`
    : `Índices embutidos (${formatDateBR(snapshot.geradoEm)})`;
  preencherIndices();
}

function preencherIndices(): void {
  const sel = $<HTMLSelectElement>("indice");
  const atual = sel.value || "IPCA-E";
  sel.replaceChildren();
  for (const idx of INDICES) {
    const ultimo = ultimoMes(tabela[idx]);
    const opt = el("option", `${DESCRICOES[idx]}${ultimo ? ` — até ${ultimo.slice(5)}/${ultimo.slice(0, 4)}` : " — sem dados"}`);
    opt.value = idx;
    sel.append(opt);
  }
  sel.value = atual;
}

$("atualizarIndices").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("atualizarIndices");
  const status = $("statusIndices");
  try {
    // The permission prompt must come straight from the click.
    if (!(await pedirPermissao())) {
      status.textContent = "Acesso ao Banco Central não autorizado. Usando índices embutidos.";
      return;
    }
    btn.disabled = true;
    await atualizarIndices((i) => (status.textContent = `Baixando ${i}…`));
    await carregarIndices();
  } catch (e) {
    status.textContent = `Falha ao atualizar: ${(e as Error).message}`;
  } finally {
    btn.disabled = false;
  }
});

// ── Tabs ─────────────────────────────────────────────────────────────────────

function mostrarAba(qual: "judicial" | "cda"): void {
  $("abaJudicial").setAttribute("aria-selected", String(qual === "judicial"));
  $("abaCda").setAttribute("aria-selected", String(qual === "cda"));
  $("painelJudicial").hidden = qual !== "judicial";
  $("painelCda").hidden = qual !== "cda";
  $("resultado").hidden = true;
  $("erro").hidden = true;
}
$("abaJudicial").addEventListener("click", () => mostrarAba("judicial"));
$("abaCda").addEventListener("click", () => mostrarAba("cda"));

// ── Reading the forms ────────────────────────────────────────────────────────

function campo(form: HTMLFormElement, nome: string): string {
  return ((form.elements.namedItem(nome) as HTMLInputElement | null)?.value ?? "").trim();
}
function dec(texto: string): Decimal {
  return new Decimal(parseNumeroBR(texto));
}
function decOpcional(texto: string): Decimal | undefined {
  return texto ? dec(texto) : undefined;
}
function data(texto: string, rotulo: string): string {
  if (!texto) throw new Error(`Preencha a ${rotulo}.`);
  parseDate(texto);
  return texto;
}

function mostrarErro(e: unknown): void {
  const p = $("erro");
  p.textContent = e instanceof Error ? e.message : String(e);
  p.hidden = false;
  $("resultado").hidden = true;
}

// ── Judicial debt ────────────────────────────────────────────────────────────

$("formJudicial").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.currentTarget as HTMLFormElement;
  try {
    const indice = campo(f, "indice");
    if (!isIndice(indice)) throw new Error("Escolha um índice.");
    const multaPct = (f.elements.namedItem("multa523") as HTMLInputElement).checked
      ? new Decimal(10)
      : decOpcional(campo(f, "multaPct"));
    const honPct = decOpcional(campo(f, "honPct"));
    const honBase = campo(f, "honBase") === "causa" ? "causa" : "condenacao";
    const r = calcular(tabela, {
      valorPrincipal: dec(campo(f, "valor")),
      indice,
      dataIniCorrecao: data(campo(f, "dataIni"), "data inicial"),
      dataFimCorrecao: data(campo(f, "dataFim"), "data final"),
      taxaJurosAm: decOpcional(campo(f, "juros")) ?? new Decimal(0),
      dataIniJuros: campo(f, "jurosIni") || undefined,
      dataFimJuros: campo(f, "jurosFim") || undefined,
      multa: multaPct && multaPct.gt(0)
        ? { percentual: multaPct, tipo: (f.elements.namedItem("multa523") as HTMLInputElement).checked ? "523" : "generica", base: "atualizado" }
        : undefined,
      honorarios: honPct && honPct.gt(0)
        ? { percentual: honPct, base: honBase, valorCausa: decOpcional(campo(f, "valorCausa")) }
        : undefined,
      despesasAdicionais: decOpcional(campo(f, "despesas")),
    });
    mostrarResultadoJudicial(r);
  } catch (e) {
    mostrarErro(e);
  }
});

function tabelaParcelas(parcelas: ParcelaCorrecao[]): HTMLTableElement {
  const t = el("table");
  t.append(linha(["Mês/Ano", "Variação %", "Fator", "Saldo"], 1, true));
  for (const p of parcelas) t.append(linha([mesAno(p.ano, p.mes), num(p.taxaPct, 4), num(p.fator, 8), brl(p.valorFim)]));
  return t;
}

function mostrarResultadoJudicial(r: ResultadoCalculo): void {
  $("erro").hidden = true;
  const p = r.parametros;
  $("tituloResultado").textContent = `Débito judicial — ${p.indice}, ${formatDateBR(p.dataIniCorrecao)} a ${formatDateBR(p.dataFimCorrecao)}`;
  const linhas: [string, string][] = [
    ["Principal", brl(r.valorPrincipal)],
    [`Correção monetária (fator ${num(r.correcao.fatorAcumulado, 8)}; ${num(r.correcao.variacaoPct, 4)}%)`, brl(r.valorCorrigido.minus(r.valorPrincipal))],
    ["Valor corrigido", brl(r.valorCorrigido)],
    [`Juros de mora (${r.juros.nMeses} meses × ${num(r.juros.taxaAm, 2)}% a.m., ${formatDateBR(r.juros.dataIni)} a ${formatDateBR(r.juros.dataFim)})`, brl(r.valorJuros)],
    ["Subtotal", brl(r.valorSubtotal)],
  ];
  if (!r.valorMulta.isZero()) linhas.push([p.multa?.tipo === "523" ? "Multa do art. 523 do CPC (10%)" : `Multa (${num(p.multa!.percentual, 2)}%)`, brl(r.valorMulta)]);
  if (!r.valorHonorarios.isZero()) linhas.push([`Honorários (${num(p.honorarios!.percentual, 2)}% sobre ${p.honorarios!.base === "causa" ? "a causa corrigida" : "a condenação"})`, brl(r.valorHonorarios)]);
  if (!r.valorDespesas.isZero()) linhas.push(["Despesas adicionais", brl(r.valorDespesas)]);
  linhas.push(["Total atualizado", brl(r.valorTotal)]);
  renderResumo(linhas);

  const mem = $("memoria");
  mem.replaceChildren(el("p", DESCRICOES[p.indice]), tabelaParcelas(r.correcao.parcelas));
  textoMemoria = [
    $("tituloResultado").textContent,
    ...linhas.map(([a, b]) => `${a}: ${b}`),
    "",
    "Mês/Ano\tVariação %\tFator\tSaldo",
    ...r.correcao.parcelas.map((x) => `${mesAno(x.ano, x.mes)}\t${num(x.taxaPct, 4)}\t${num(x.fator, 8)}\t${brl(x.valorFim)}`),
  ].join("\n");
  $("resultado").hidden = false;
}

// ── CDA-MT ───────────────────────────────────────────────────────────────────

$("formCda").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.currentTarget as HTMLFormElement;
  try {
    const r = calcularCdaMt(tabela, dec(campo(f, "valor")), data(campo(f, "dataIni"), "data inicial"), data(campo(f, "dataFim"), "data final"));
    mostrarResultadoCda(r, campo(f, "dataIni"), campo(f, "dataFim"));
  } catch (e) {
    mostrarErro(e);
  }
});

function mostrarResultadoCda(r: ResultadoCdaMt, ini: string, fim: string): void {
  $("erro").hidden = true;
  $("tituloResultado").textContent = `CDA — Mato Grosso, ${formatDateBR(ini)} a ${formatDateBR(fim)}`;
  const linhas: [string, string][] = [["Valor original", brl(r.valorOriginal)]];
  for (const f of r.fases) linhas.push([`${f.nome} (${formatDateBR(f.dataIni)} a ${formatDateBR(f.dataFim)})`, brl(f.valorSaida)]);
  linhas.push([`Diferença (fator ${num(r.fatorTotal, 8)}; ${num(r.variacaoPct, 4)}%)`, brl(r.diferenca)]);
  linhas.push(["Valor atualizado", brl(r.valorAtualizado)]);
  renderResumo(linhas);

  const mem = $("memoria");
  mem.replaceChildren();
  const texto: string[] = [$("tituloResultado").textContent ?? "", ...linhas.map(([a, b]) => `${a}: ${b}`)];
  for (const f of r.fases) {
    const bloco = el("div", undefined, "memoria-fase");
    bloco.append(el("h4", f.nome), el("p", `Fundamento: ${f.fundamentoLegal}. Entrada: ${brl(f.valorEntrada)}.`));
    if (f.juros) bloco.append(el("p", `Juros: ${f.juros.nMeses} meses × 1% a.m. = ${brl(f.juros.valorJuros)} sobre ${brl(f.juros.baseCalculo)}.`));
    bloco.append(tabelaParcelas(f.correcao.parcelas));
    mem.append(bloco);
    texto.push("", f.nome, `Fundamento: ${f.fundamentoLegal}`, "Mês/Ano\tVariação %\tFator\tSaldo",
      ...f.correcao.parcelas.map((x) => `${mesAno(x.ano, x.mes)}\t${num(x.taxaPct, 4)}\t${num(x.fator, 8)}\t${brl(x.valorFim)}`));
  }
  textoMemoria = texto.join("\n");
  $("resultado").hidden = false;
}

function renderResumo(linhas: [string, string][]): void {
  const t = $("resumo");
  t.replaceChildren();
  linhas.forEach(([a, b], i) => {
    const tr = linha([a, b]);
    if (i === linhas.length - 1) tr.className = "total";
    t.append(tr);
  });
}

// ── Actions ──────────────────────────────────────────────────────────────────

$("copiar").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(textoMemoria);
    $("copiar").textContent = "Copiado";
    setTimeout(() => ($("copiar").textContent = "Copiar memória"), 1500);
  } catch {
    mostrarErro(new Error("Não foi possível copiar. Selecione a tabela e copie manualmente."));
  }
});
$("imprimir").addEventListener("click", () => window.print());
$("versao").textContent = `v${chrome.runtime.getManifest().version}`;

void carregarIndices();
