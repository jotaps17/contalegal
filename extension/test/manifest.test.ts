import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { BCB_SERIES } from "../src/engine/indices";
import { BCB_ORIGIN, parseRespostaBcb, combinarTabelas, ultimoMes } from "../src/shared/bcb";
// @ts-expect-error plain JS module without types
import { SERIES, parse as parseScript } from "../scripts/update-indices.mjs";
// @ts-expect-error plain JS module without types
import { ALLOWED_URL_PREFIXES } from "../scripts/verify.mjs";

const manifest = JSON.parse(readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"));
const locale = (l: string) =>
  JSON.parse(readFileSync(new URL(`../public/_locales/${l}/messages.json`, import.meta.url), "utf8"));

describe("manifest", () => {
  it("is MV3 with a minimum Chrome version", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(Number(manifest.minimum_chrome_version)).toBeGreaterThanOrEqual(116);
  });

  it("asks only for storage, with the BCB as the only optional host", () => {
    expect(manifest.permissions).toEqual(["storage"]);
    expect(manifest.optional_host_permissions).toEqual([BCB_ORIGIN]);
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.content_scripts).toBeUndefined();
    expect(manifest.web_accessible_resources).toBeUndefined();
  });

  it("has a strict CSP whose only network destination is the BCB", () => {
    const csp: string = manifest.content_security_policy.extension_pages;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toMatch(/connect-src https:\/\/api\.bcb\.gov\.br(;|$)/);
    expect(csp).not.toMatch(/unsafe-(eval|inline)/);
  });

  it("uses localized strings within store limits in every locale", () => {
    for (const l of ["pt_BR", "en"]) {
      const m = locale(l);
      for (const key of ["extName", "extDescription", "actionTitle"]) expect(m[key]?.message).toBeTruthy();
      expect(m.extName.message.length).toBeLessThanOrEqual(75);
      expect(m.extDescription.message.length).toBeLessThanOrEqual(132);
    }
  });
});

describe("BCB", () => {
  it("update script and engine use the same series codes", () => {
    expect(SERIES).toEqual(BCB_SERIES);
  });

  it("fetch URLs are covered by the package allowlist", () => {
    expect(ALLOWED_URL_PREFIXES).toEqual(["https://api.bcb.gov.br/dados/serie/bcdata.sgs."]);
  });

  it("parses a valid SGS response", () => {
    const r = [
      { data: "01/01/2024", valor: "0.42" },
      { data: "01/02/2024", valor: "-0.10" },
    ];
    expect(parseRespostaBcb(r)).toEqual({ "2024-01": "0.42", "2024-02": "-0.10" });
    expect(parseScript(r)).toEqual(parseRespostaBcb(r));
  });

  it.each([
    [{ erro: "x" }],
    [[{ data: "2024-01-01", valor: "0.4" }]],
    [[{ data: "01/01/2024", valor: 0.4 }]],
    [[{ data: "01/01/2024", valor: "1e5" }]],
    [[{ data: "01/01/2024", valor: "<script>" }]],
  ])("rejects an unexpected response %#", (bad) => {
    expect(() => parseRespostaBcb(bad)).toThrow();
    expect(() => parseScript(bad)).toThrow();
  });

  it("downloaded months override the bundled snapshot without losing old months", () => {
    const t = combinarTabelas({ IPCA: { "2024-01": "0.42" } }, { IPCA: { "2024-01": "0.43", "2024-02": "0.83" } });
    expect(t.IPCA).toEqual({ "2024-01": "0.43", "2024-02": "0.83" });
    expect(ultimoMes(t.IPCA)).toBe("2024-02");
    expect(ultimoMes(undefined)).toBeUndefined();
  });
});
