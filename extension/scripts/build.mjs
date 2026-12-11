/**
 * Builds the extension into dist/.
 *   node scripts/build.mjs [--dev]
 * Production (default) is minified with no source maps. The manifest version comes
 * from package.json, the only place it is set.
 */
import * as esbuild from "esbuild";
import { cpSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist");
const dev = process.argv.includes("--dev");

rmSync(OUT, { recursive: true, force: true });
cpSync(join(ROOT, "public"), OUT, { recursive: true });

await esbuild.build({
  entryPoints: {
    app: join(ROOT, "src/app/app.ts"),
    "service-worker": join(ROOT, "src/background/service-worker.ts"),
  },
  outdir: OUT,
  bundle: true,
  format: "iife",
  target: "chrome116",
  charset: "utf8",
  minify: !dev,
  sourcemap: dev ? "inline" : false,
  legalComments: "none",
});

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(ROOT, "public/manifest.json"), "utf8"));
manifest.version = pkg.version;
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, dev ? 2 : 0));
console.log(`Build complete → dist/ (${dev ? "dev" : "production"}, v${pkg.version})`);
