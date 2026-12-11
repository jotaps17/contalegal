/**
 * Checks a built extension folder before it is packaged.
 *
 * Idea adapted from chrome-padlock's scripts/package.mjs (Miguel Nischor, Apache-2.0),
 * rewritten for the ContaLegal extension.
 *
 * Fails when: a file the manifest points to is missing, the manifest uses an undefined
 * __MSG_ string, the version differs from package.json, development files slipped in, an
 * HTML page has an inline script or loads a missing one, or the JavaScript contains dynamic
 * code evaluation or a URL other than the Banco Central API. fetch() is allowed, because the
 * index update needs it, but only service-worker-free code (app.js) may use it, and the CSP
 * limits it to api.bcb.gov.br.
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";

/** Files that must never ship. */
export const FORBIDDEN_FILES = /(^|\/)(node_modules|\.git)(\/|$)|\.(map|ts|tsx|mjs|md|log)$/;

/** Constructs the shipped JavaScript must not contain. */
export const FORBIDDEN_CODE = [
  [/XMLHttpRequest/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bEventSource\b/, "EventSource"],
  [/sendBeacon/, "navigator.sendBeacon"],
  [/\bimportScripts\b/, "importScripts"],
  [/\beval\s*\(/, "eval()"],
  [/\bnew\s+Function\s*\(/, "new Function()"],
];

/** URLs allowed in the JavaScript: only the Banco Central's SGS API. */
export const ALLOWED_URL_PREFIXES = ["https://api.bcb.gov.br/dados/serie/bcdata.sgs."];
/** Exact URLs allowed: the host pattern used to ask for the optional permission. */
export const ALLOWED_URLS_EXACT = ["https://api.bcb.gov.br/*"];

/** Files allowed to call fetch(): the calculator page, which updates the indices. */
export const FETCH_ALLOWED_IN = ["app.js"];

export function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split("\\").join("/")];
  });
}

function manifestFiles(m) {
  return [
    ...Object.values(m.icons ?? {}),
    ...Object.values(m.action?.default_icon ?? {}),
    m.action?.default_popup,
    m.options_ui?.page,
    m.background?.service_worker,
    ...(m.background?.scripts ?? []),
  ].filter(Boolean);
}

/** Returns a list of problems for the built folder `dist`; empty when sound. */
export function verify(dist, expectedVersion) {
  const problems = [];
  const files = listFiles(dist);
  const fileSet = new Set(files);
  const read = (f) => readFileSync(join(dist, f), "utf8");

  if (!fileSet.has("manifest.json")) return ["manifest.json is missing"];
  const manifest = JSON.parse(read("manifest.json"));

  if (expectedVersion && manifest.version !== expectedVersion) {
    problems.push(`manifest version ${manifest.version} != package version ${expectedVersion}`);
  }
  for (const f of manifestFiles(manifest)) {
    if (!fileSet.has(f)) problems.push(`manifest references a missing file: ${f}`);
  }
  if (manifest.default_locale) {
    const msgFile = `_locales/${manifest.default_locale}/messages.json`;
    if (!fileSet.has(msgFile)) {
      problems.push(`missing default locale: ${msgFile}`);
    } else {
      const messages = JSON.parse(read(msgFile));
      for (const [, key] of JSON.stringify(manifest).matchAll(/__MSG_([A-Za-z0-9_@]+)__/g)) {
        if (!(key in messages)) problems.push(`manifest uses an undefined message: ${key}`);
      }
    }
  }

  for (const f of files) {
    if (FORBIDDEN_FILES.test(f)) problems.push(`development file in the package: ${f}`);
    if (f.endsWith(".html")) {
      const html = read(f);
      const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/") + 1) : "";
      for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
        if (!fileSet.has(dir + src)) problems.push(`${f} loads a missing script: ${src}`);
      }
      if (/<script\b(?![^>]*\bsrc=)[^>]*>/.test(html)) problems.push(`${f} contains an inline script`);
    }
    if (f.endsWith(".js")) {
      const code = read(f);
      for (const [pattern, label] of FORBIDDEN_CODE) {
        if (pattern.test(code)) problems.push(`${f} contains ${label}`);
      }
      if (/\bfetch\s*\(/.test(code) && !FETCH_ALLOWED_IN.includes(f)) problems.push(`${f} contains fetch()`);
      for (const [url] of code.matchAll(/https?:\/\/[^\s"'`)]+/g)) {
        if (!ALLOWED_URLS_EXACT.includes(url) && !ALLOWED_URL_PREFIXES.some((p) => url.startsWith(p))) problems.push(`${f} contains an unexpected URL: ${url}`);
      }
    }
  }
  return problems;
}
