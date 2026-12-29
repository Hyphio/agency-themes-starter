#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { THEME_DIRS, checkThemeSeed, mergeSeed } from "./theme-seed.mjs";

const PACKED = join(import.meta.dirname, "preview-files.json");

export function readTheme(dir) {
  const read = (name) => {
    try {
      return JSON.parse(readFileSync(join(dir, name), "utf8"));
    } catch (e) {
      throw new Error(`${name}: ${e.code === "ENOENT" ? `not found in ${dir}` : "not valid JSON"}`);
    }
  };
  const base = read("hyphio-theme.json").base ?? "blog";
  const files = THEME_DIRS.filter((d) => existsSync(join(dir, d))).flatMap((d) =>
    readdirSync(join(dir, d), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .map((abs) => ({ abs, rel: relative(dir, abs).split(sep).join("/") })),
  );
  return { base, files, seed: existsSync(join(dir, "seed/seed.json")) ? read("seed/seed.json") : null };
}

const STUBS = {
  "src/hyphio-design.ts": 'export const hyphioDesignCss = async (): Promise<string> => "";\n',
  "src/hyphio-badge.ts": 'export const hostedByLabel = (_lang: string) => "Managed by";\nexport const hyphioBadgeOn = async (): Promise<boolean> => true;\n',
  "src/hyphio-identity.ts": "export const localIdentity = (_lang: string): { title?: string; tagline?: string } => ({});\n",
  "src/hyphio-host.ts": "export const canonicalFor = (url: URL, _env?: unknown): string => url.origin + url.pathname;\n",
  "src/live.config.ts": 'import { defineLiveCollection } from "astro:content";\nimport { emdashLoader } from "emdash/runtime";\n\nexport const collections = { _emdash: defineLiveCollection({ loader: emdashLoader() }) };\n',
  "tsconfig.json": '{ "extends": "astro/tsconfigs/base", "include": ["src", ".astro/types.d.ts", "emdash-env.d.ts"] }\n',
};

export async function previewFiles(base, root = join(import.meta.dirname, "../..")) {
  if (existsSync(PACKED)) return JSON.parse(readFileSync(PACKED, "utf8"))[base];
  const { BASES, baseSeed } = await import("./agency-theme.mjs");
  if (!Object.hasOwn(BASES, base)) return undefined;
  const dir = join(root, BASES[base]);
  const files = {};
  for (const rel of ["src/i18n.ts", "emdash-env.d.ts", ...readdirSync(join(dir, "src/utils")).map((n) => `src/utils/${n}`)]) files[rel] = readFileSync(join(dir, rel), "utf8");
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  const wanted = ["@astrojs/react", "astro", "emdash", "lightningcss", "react", "react-dom", "@tailwindcss/vite", "tailwindcss"];
  const fonts = /^\s*(fonts: \[[\s\S]*?^\t\],)/m.exec(readFileSync(join(dir, "astro.config.mjs"), "utf8"))[1];
  return { files, fonts, seed: baseSeed(base, root), packages: Object.fromEntries(wanted.filter((n) => all[n]).map((n) => [n, all[n]])) };
}

const config = (languages, tailwind) => `import react from "@astrojs/react";
${tailwind ? 'import tailwindcss from "@tailwindcss/vite";\n' : ""}import { defineConfig, fontProviders } from "astro/config";
import emdash, { local } from "emdash/astro";
import { sqlite } from "emdash/db";
import { Features } from "lightningcss";

export default defineConfig({
  output: "server",
  i18n: ${JSON.stringify({ defaultLocale: languages[0], locales: languages, fallback: Object.fromEntries(languages.slice(1).map((l) => [l, languages[0]])) })},
  image: { layout: "constrained", responsiveStyles: true },
  vite: { ${tailwind ? "plugins: [tailwindcss()], " : ""}css: { lightningcss: { exclude: Features.LightDark } } },
  integrations: [react(), emdash({ database: sqlite({ url: "file:./data.db" }), storage: local({ directory: "./uploads", baseUrl: "/_emdash/api/media/file" }) })],
  FONTS
  devToolbar: { enabled: false },
});
`;

export async function writePreview({ theme, out, languages = ["en"], root }) {
  const { base: name, files, seed } = readTheme(theme);
  const base = await previewFiles(name, root);
  if (!base) throw new Error(`hyphio-theme.json: "base" must be blog, marketing, portfolio or multilang, not "${name}"`);
  if (seed) {
    const { problems, missing } = checkThemeSeed(seed, base.seed);
    if (problems.length) throw new Error(problems.join("\n"));
    for (const m of missing) console.warn(`Hyphio needs this: ${m}`);
  }
  const put = (rel, text) => {
    const file = join(out, ...rel.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
  };
  for (const [rel, text] of Object.entries({ ...STUBS, ...base.files })) put(rel, text);
  put("astro.config.mjs", config(languages, Boolean(base.packages.tailwindcss)).replace("  FONTS\n", () => `  ${base.fonts}\n`));
  const merged = seed ? mergeSeed(base.seed, seed) : structuredClone(base.seed);
  merged.content = { ...base.seed.content, ...seed?.content };
  if (base.seed.bylines) merged.bylines = base.seed.bylines;
  if (base.seed.taxonomies) merged.taxonomies = base.seed.taxonomies;
  const seedText = JSON.stringify(merged, null, 2);
  const seedFile = join(out, "seed/seed.json");
  const reseed = existsSync(seedFile) && readFileSync(seedFile, "utf8") !== seedText;
  put("seed/seed.json", seedText);
  copyTheme(files, out);
  const pkg = JSON.stringify({ name: "theme-preview", private: true, type: "module", emdash: { seed: "seed/seed.json" }, dependencies: base.packages }, null, 2);
  const install = !existsSync(join(out, "node_modules")) || !existsSync(join(out, "package.json")) || readFileSync(join(out, "package.json"), "utf8") !== pkg;
  put("package.json", pkg);
  return { install, reseed, files: files.length };
}

function copyTheme(files, out) {
  const keep = new Set(files.map((f) => f.rel));
  for (const dir of THEME_DIRS) {
    const abs = join(out, ...dir.split("/"));
    if (!existsSync(abs)) continue;
    for (const e of readdirSync(abs, { recursive: true, withFileTypes: true })) {
      const file = join(e.parentPath, e.name);
      if (e.isFile() && !keep.has(relative(out, file).split(sep).join("/"))) rmSync(file);
    }
  }
  for (const f of files) {
    const dest = join(out, ...f.rel.split("/"));
    if (existsSync(dest) && statSync(dest).size === statSync(f.abs).size && readFileSync(dest).equals(readFileSync(f.abs))) continue;
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(f.abs, dest);
  }
}

export function previewDir(theme) {
  let top = theme;
  for (let d = theme; dirname(d) !== d; d = dirname(d)) if (existsSync(join(d, ".git"))) { top = d; break; }
  const name = top === theme ? basename(top) : `${basename(top)}-${basename(theme)}`;
  return join(dirname(top), `${name}-preview`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
  const languages = String(args.languages ?? "en").split(",").map((l) => l.trim()).filter(Boolean);
  const port = Number(args.port ?? 4321);
  if (typeof args.theme !== "string" || !languages.every((l) => /^[a-z]{2}$/.test(l)) || !Number.isInteger(port)) {
    console.error("Usage: preview-theme.mjs --theme=<dir> [--languages=en,vi] [--port=4321]");
    process.exit(2);
  }
  const theme = resolve(args.theme);
  const out = previewDir(theme);
  let first;
  try {
    first = await writePreview({ theme, out, languages });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  if (first.reseed) for (const n of ["data.db", "data.db-shm", "data.db-wal"]) rmSync(join(out, n), { force: true });
  if (first.install) {
    console.log("Installing Astro and EmDash (the first time only)...");
    if (spawnSync("npm install --no-audit --no-fund", { cwd: out, stdio: "inherit", shell: true }).status !== 0) process.exit(1);
  }
  const open = `http://localhost:${port}/_emdash/api/setup/dev-bypass?redirect=/`;
  console.log(`\nPreview: ${out}\nOpen this first, it fills in the sample content: ${open}\nAdmin: http://localhost:${port}/_emdash/admin/\nEvery save shows at once. Changed seed/seed.json: stop with Ctrl+C and start again.\n`);
  const dev = spawn(process.execPath, [join(out, "node_modules/astro/bin/astro.mjs"), "dev", "--port", String(port)], { cwd: out, stdio: "inherit" });
  dev.on("exit", (code) => process.exit(code ?? 0));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => dev.kill(s));
  let timer;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        copyTheme(readTheme(theme).files, out);
      } catch (e) {
        console.error(e.message); // a file saved or moved mid-read: the next save copies it
      }
    }, 150);
  };
  for (const dir of ["src", "public"]) if (existsSync(join(theme, dir))) watch(join(theme, dir), { recursive: true }, changed);
}
