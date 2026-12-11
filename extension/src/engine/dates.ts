/** Calendar helpers. Dates are ISO strings "AAAA-MM-DD"; only year and month matter here. */

export interface YearMonth {
  ano: number;
  mes: number;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses "AAAA-MM-DD" and checks it is a real calendar date. Throws otherwise. */
export function parseDate(iso: string): YearMonth & { dia: number } {
  const m = ISO.exec(iso);
  if (!m) throw new Error(`Data inválida: "${iso}". Use AAAA-MM-DD.`);
  const ano = Number(m[1]), mes = Number(m[2]), dia = Number(m[3]);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) {
    throw new Error(`Data inválida: "${iso}".`);
  }
  return { ano, mes, dia };
}

/** Compares two ISO dates (string order works for AAAA-MM-DD). */
export const compareDates = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const monthKey = (ano: number, mes: number): string => `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}`;

export function nextMonth({ ano, mes }: YearMonth): YearMonth {
  return mes === 12 ? { ano: ano + 1, mes: 1 } : { ano, mes: mes + 1 };
}

/** Months from `ini` to `fim`, both included (days ignored). */
export function monthsInRange(ini: string, fim: string): YearMonth[] {
  const a = parseDate(ini), b = parseDate(fim);
  const out: YearMonth[] = [];
  let cur: YearMonth = { ano: a.ano, mes: a.mes };
  while (cur.ano < b.ano || (cur.ano === b.ano && cur.mes <= b.mes)) {
    out.push(cur);
    cur = nextMonth(cur);
  }
  return out;
}

/** Whole months between two dates, counting by calendar month (Jan→Mar = 2, Jan→Jan = 0). */
export function monthsBetween(ini: string, fim: string): number {
  const a = parseDate(ini), b = parseDate(fim);
  return (b.ano - a.ano) * 12 + (b.mes - a.mes);
}

export const minDate = (a: string, b: string): string => (compareDates(a, b) <= 0 ? a : b);
export const maxDate = (a: string, b: string): string => (compareDates(a, b) >= 0 ? a : b);

/** "AAAA-MM-DD" → "DD/MM/AAAA" */
export function formatDateBR(iso: string): string {
  const { ano, mes, dia } = parseDate(iso);
  return `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`;
}
