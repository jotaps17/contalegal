import type { Decimal } from "../engine/decimal";

/** R$ 1.234,56 */
export function brl(v: Decimal): string {
  const [int, dec] = v.toFixed(2).split(".");
  const neg = int!.startsWith("-");
  const digits = neg ? int!.slice(1) : int!;
  const withDots = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}R$ ${withDots},${dec}`;
}

/** Decimal with comma, fixed places: 1,16114592 */
export const num = (v: Decimal, casas: number): string => v.toFixed(casas).replace(".", ",");

/** Parses a Brazilian-formatted number typed by the user: "1.234,56" or "1234.56". */
export function parseNumeroBR(texto: string): string {
  const t = texto.trim().replace(/^R\$\s*/, "").replace(/\s/g, "");
  if (!t) throw new Error("Preencha os valores obrigatórios.");
  const normalizado = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  if (!/^-?\d+(\.\d+)?$/.test(normalizado)) throw new Error(`Número inválido: "${texto}".`);
  return normalizado;
}

export const mesAno = (ano: number, mes: number): string => `${String(mes).padStart(2, "0")}/${ano}`;
