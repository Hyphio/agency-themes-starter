#!/usr/bin/env node
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { THEME_DIRS, THEME_SEED, THEME_SEED_MAX, checkThemeSeed, mergeSeed } from "./theme-seed.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

export const BASES = { blog: "apps/site-blog", marketing: "apps/site-marketing", portfolio: "apps/site-portfolio", multilang: "themes/multilang" };
export { THEME_DIRS };
const HYPHIO_PAGES = ["src/pages/llms.txt.ts"];
export const ALLOWED_PACKAGES = ["astro", "emdash", "react", "react-dom", "tailwindcss"];
const GAP = String.raw`(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/)*`;
const TAILWIND_REFUSED = new RegExp(String.raw`@(?:plugin|config|reference)${GAP}(?:["']|url\()|@source${GAP}(?:not\s+)?(?:["']|inline\b)|@import(?:(?!@import)[^;{}])*\bsource\s*\((?!\s*none\s*\))`, "i");
const ALLOWED_VIRTUAL = new Set(["astro:content", "astro:assets", "astro:transitions", "astro:transitions/client", "astro:i18n", "astro:middleware", "astro:prefetch"]);
const OFF_CONTRACT = [
  [/\bcaches\s*[.[]|["'`]caches["'`]/, "the Cache API (`caches`) is Hyphio's (page cache, image limits)"],
  [
    /\blocals\s*(?:\.\s*runtime\b|\[\s*["'`]runtime)|\bruntime\b(?:(?!\bruntime\b)[^;\n]){0,200}=\s*(?:Astro\s*\.\s*)?locals\b|\.\s*runtime\s*(?:\.\s*|\[\s*["'`])(?:env|ctx|cf|caches)\b/,
    "Astro.locals.runtime (env, bindings, ctx) is outside the theme contract",
  ],
  [/\bprocess\s*\.\s*env\b/, "process.env is outside the theme contract"],
  [/\.\s*storage\b|\[\s*["'`]storage["'`]\s*\]|[{,]\s*storage\s*(?=[,}:=])/, "EmDash's storage (`.storage`) is outside the theme contract: a theme only reads"],
  [
    /\bhandle(?:Media|Content|Import|Transfer|Settings|Schema|Menu|Taxonomy|Term|Plugin|Byline|Revision|Comment|Section|Widget|User|Backup)\w*/,
    "EmDash's write handlers (`handleMedia...`, `handleContent...`) are outside the theme contract: a theme only reads",
  ],
  [/\brequest\s*\.\s*method\b/, "a theme's pages answer GET only (Hyphio's front Worker refuses other methods)"],
  [/\bexport\s+(?:const|let|var|async\s+function|function)\s+(?:POST|PUT|PATCH|DELETE|ALL)\b|\bexport\s*\{[^{}]*\b(?:POST|PUT|PATCH|DELETE|ALL)\b/, "a theme's pages answer GET only: no POST, PUT, PATCH, DELETE or ALL endpoints"],
];
export const MANIFEST = "hyphio-theme.json";
export const MANIFEST_MAX = 64 * 1024;
export const LIMITS = { file: 5 * 1024 * 1024, total: 50 * 1024 * 1024, files: 2000 };
const MAX_PROBLEMS = 200;
export const DIST_LIMITS = { file: 25 * 1024 * 1024, total: 200 * 1024 * 1024, files: 20000 };

const IMAGES = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".ico"];
const FONTS = [".woff", ".woff2"];
const SRC_EXT = new Set([".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".json", ".md", ...IMAGES, ...FONTS]);
const PUBLIC_EXT = new Set([".css", ".js", ".json", ".txt", ".xml", ".webmanifest", ".pdf", ".mp4", ".webm", ".mp3", ...IMAGES, ...FONTS]);
const CODE_EXT = new Set([".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"]);
const RESERVED_PUBLIC = new Set(["_hyphio", "_emdash", "_astro", "_image", "_headers", "_redirects", "_routes.json", "_worker.js"]);
const ROOT_SKIPPED_FILES = /^(README|LICENSE|LICENCE|CHANGELOG|AGENTS|CLAUDE)(\.[a-z]+)?$|^\.(gitignore|gitattributes|editorconfig|prettierrc|prettierignore)$/i;
const ROOT_SKIPPED_DIRS = new Set([".git", ".github", ".claude", ".agents"]);
const SEGMENT = /^[A-Za-z0-9@()+_\-.[\]]+$/;
const BASE_SKIP = /^(node_modules|dist(-.*)?|dist-check|hyphio-build\.json|\.emdash|\.astro|\.wrangler|\.cloudflare|\.git|\.agents|\.claude|\.cursor|\.vscode|\.mcp\.json|\.dev\.vars.*|\.env.*)$/;

export class ThemeError extends Error {
  constructor(problems) {
    super(`Theme package refused:\n${problems.map((p) => `  - ${String(p).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, "?")}`).join("\n")}`);
    this.problems = problems;
  }
}

const packageOf = (spec) => (spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);

const AS_CSS = /[?#][^]*\.(?:css|less|sass|scss|styl|stylus|pcss|postcss|sss)\b/;

function checkSpecifier(spec, file) {
  if (spec.includes("\\")) return `${file}: import "${spec}" has an escape (write the path plainly)`;
  if (AS_CSS.test(spec)) return `${file}: import "${spec}" reads a file as CSS by its query (import the .css file itself)`;
  const bare = spec.split("?")[0];
  if (bare.startsWith("./") || bare.startsWith("../") || bare.startsWith("/")) {
    if (spec.includes("#")) return `${file}: import "${spec}" has a "#" (write the path plainly)`;
    const inSrc = (p) => (p.startsWith("/") ? posix.normalize(p.slice(1)) : posix.join(posix.dirname(file), p)).startsWith("src/");
    return inSrc(bare) && inSrc(spec) ? null : `${file}: import "${spec}" leaves src/`;
  }
  if (bare.split("/").some((s) => s === "" || s === "." || s === ".." || s === "node_modules")) return `${file}: import "${spec}" has a "..", "." or empty segment or node_modules (import the package plainly)`;
  if (ALLOWED_VIRTUAL.has(bare)) return null;
  if (bare.startsWith("node:") || NODE_BUILTINS.has(packageOf(bare))) return `${file}: Node built-in "${spec}" is not allowed`;
  if (bare.includes(":") || bare.startsWith("\0")) return `${file}: import "${spec}" is not allowed`;
  return ALLOWED_PACKAGES.includes(packageOf(bare)) ? null : `${file}: package "${packageOf(bare)}" is not allowed (allowed: ${ALLOWED_PACKAGES.join(", ")})`;
}
const NODE_BUILTINS = new Set(["fs", "path", "os", "child_process", "net", "http", "https", "crypto", "process", "vm", "worker_threads", "cluster", "dgram", "dns", "tls", "module", "url", "util", "stream", "zlib", "buffer", "events"]);

const OUTSIDE_ROOT = /^(@.*|bin|dev|etc|lib|lib32|lib64|libx32|opt|proc|root|run|sbin|site|sys|tmp|usr|var|hyphio.*)$/;
let baseNames = null;
function besideTheme() {
  if (baseNames) return baseNames;
  baseNames = { root: new Set(), packages: new Set() };
  for (const dir of Object.values(BASES)) {
    const abs = join(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const name of readdirSync(abs)) baseNames.root.add(name);
    const lock = join(abs, "package-lock.json");
    if (!existsSync(lock)) continue;
    for (const key of Object.keys(JSON.parse(readFileSync(lock, "utf8")).packages ?? {})) if (key.startsWith("node_modules/")) baseNames.packages.add(key.slice(13));
  }
  return baseNames;
}

function checkCssUrl(raw, file, themeFiles) {
  if (/^(?:https?:|data:|about:|blob:|#|[a-z]+:\/\/|\/\/)/i.test(raw) || /^[A-Z_][.\w-]*\(/i.test(raw)) return null;
  let path = raw.replace(/\\(\W)/g, "$1");
  try {
    path = decodeURI(path);
  } catch {
  }
  const shown = raw.length > 120 ? `${raw.slice(0, 120)}...` : raw;
  const outside = `${file}: url(${shown}) points outside the theme (use a file in src/, or "/name" for one in public/)`;
  const clean = path.replace(/[?#][^]*$/, "");
  const inside = (p) => p.startsWith("src/") || p.startsWith("public/");
  if (path.startsWith("/")) {
    if (themeFiles.has(`public${clean}`)) return null;
    for (const p of [path, clean]) {
      const target = posix.normalize(p.replace(/^\/+/, ""));
      const top = target.split("/")[0];
      if (top === ".." || (!inside(target) && (OUTSIDE_ROOT.test(top) || BASE_SKIP.test(top) || besideTheme().root.has(top)))) return outside;
    }
    return null;
  }
  for (const p of [path, clean]) if (p && !inside(posix.normalize(posix.join(posix.dirname(file), p)))) return outside;
  if (/^\.\.?\//.test(clean) || themeFiles.has(posix.normalize(posix.join(posix.dirname(file), clean)))) return null;
  return clean.startsWith("hyphio:") || besideTheme().packages.has(packageOf(clean)) ? outside : null;
}

function markdownLayout(fence, front, specs, problems) {
  if (fence === "+++") {
    if (front.trim()) problems.push("frontmatter between +++ is not allowed (use --- and plain `key: value` lines)");
    return;
  }
  const lines = front.split(/\r\n|\r|\n/);
  let first = true;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const indented = /^\s/.test(line);
    if (indented && !first) continue;
    first = false;
    const key = /^([A-Za-z_][\w -]*):(?:[ \t]|$)/.exec(line)?.[1].trim();
    if (key === undefined) {
      if (!indented && line.startsWith("- ")) continue;
      problems.push("frontmatter lines must be plain `key: value` (no quoted keys, braces or indented first line)");
      return;
    }
    if (key !== "layout") continue;
    const value = /^layout:[ \t]+(?:"([^"\\]+)"|'([^']+)'|([^\s"'&*!|>{}[\]#\\][^#\\]*?))[ \t]*(?:[ \t]#.*)?$/.exec(line);
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const next = lines[j];
    if (!value || (next && /^\s/.test(next))) {
      problems.push("write layout on one line: `layout: ../layouts/Name.astro`");
      return;
    }
    specs.push((value[1] ?? value[2] ?? value[3]).trim());
  }
}

export function scanImports(text, ext) {
  const specs = [];
  const problems = [];
  const urls = [];
  if (ext === ".css") {
    cssImports(text, specs, problems);
    cssModules(text, specs, problems);
    cssUrls(text, urls, problems);
    return { specs, problems, urls };
  }
  if (ext === ".md") {
    const found = /(?:^\uFEFF?|^\s*\n)(---|\+\+\+)([\s\S]*?\n)(?:---|\+\+\+)/.exec(text);
    if (found) markdownLayout(found[1], found[2], specs, problems);
    return { specs, problems, urls };
  }
  const runEnd = clauseRunEnd(text);
  const nextFrom = fromClauseAfter(text);
  const keyword = /\b(?:import|export)/g;
  const direct = /\s*(?:type\b\s*)?["']([^"']+)["']/y;
  for (let m; (m = keyword.exec(text)); ) {
    const at = keyword.lastIndex;
    const end = runEnd(at);
    direct.lastIndex = at;
    const d = direct.exec(text);
    if (d) {
      specs.push(d[1]);
      keyword.lastIndex = direct.lastIndex;
      continue;
    }
    const f = nextFrom(at);
    if (f.at <= at + 600 && f.at <= end) {
      specs.push(f.spec);
      keyword.lastIndex = f.end;
    }
  }
  const allRunEnd = clauseRunEnd(text);
  const braced = /\s*(?:type\s+)?(?:[\p{ID_Continue}$]+\s*,\s*)?\{/uy;
  let long = false;
  let hidden = null;
  for (let m; !(long && hidden) && (m = keyword.exec(text)); ) {
    const at = keyword.lastIndex;
    const end = allRunEnd(at);
    if (end - at >= 600) long = true;
    if (hidden || end - at > 600) continue;
    const comment = text[end] === "/" && (text[end + 1] === "*" || text[end + 1] === "/");
    if (!comment && text[end] !== '"' && text[end] !== "'") continue;
    if (/\w/.test(text[at] ?? "") || !startsStatement(text, m.index)) continue;
    if (comment) hidden = "a comment inside an import or export clause (move it out)";
    else {
      braced.lastIndex = at;
      if (braced.test(text) && braced.lastIndex <= end && !/\}\s*from\s*$/.test(text.slice(Math.max(at, end - 40), end))) hidden = "a quoted name inside an import or export clause (use a plain name)";
    }
  }
  keyword.lastIndex = 0;
  if (long) problems.push("an import or export clause over 600 characters (split it)");
  if (hidden) problems.push(hidden);
  if (/\bimport\s*\/[*/]/.test(text)) problems.push("a comment right after import (move it out)");
  for (const m of text.matchAll(/\bimport\s*\(\s*([^)]{0,300})(\)?)/g)) {
    if (!m[2]) {
      problems.push("an import() argument over 300 characters (shorten it)");
      continue;
    }
    const lit = m[1].trim().match(/^(["'])([^"'`]+)\1$/);
    if (lit) specs.push(lit[2]);
    else problems.push(`import(${m[1].trim().slice(0, 40)}) with a computed path`);
  }
  const glob = /import\s*\.\s*meta\s*\.\s*glob(?:Eager)?\s*(?:<[^(]{0,500})?\(\s*/g;
  const list = /\[(?:[^"'\]]|"[^"]*"|'[^']*')*\]/y;
  const options = /\s*(?:\)|,([^)]{0,500})\))/y;
  const quoted = /["'][^"']{0,500}["']/y;
  let bracket = -1;
  let unclosed = false;
  for (let m; (m = glob.exec(text)); ) {
    const at = glob.lastIndex;
    let arg = null;
    if (text[at] === "[") {
      if (bracket < at) {
        const i = text.indexOf("]", at + 1);
        bracket = i < 0 ? Infinity : i;
      }
      if (bracket - at - 1 <= 2000) {
        arg = text.slice(at, bracket + 1);
        if (!unclosed) {
          list.lastIndex = 0;
          const whole = list.exec(text.slice(at, at + 2002))?.[0];
          if (whole) arg = whole;
          else {
            unclosed = true;
            problems.push("an import.meta.glob() list that is not closed within 2000 characters (or has a lone quote in a comment)");
          }
        }
      }
    } else {
      quoted.lastIndex = at;
      arg = quoted.exec(text)?.[0] ?? null;
    }
    if (arg) glob.lastIndex = at + arg.length;
    if (!arg || arg.includes("`")) problems.push("import.meta.glob() takes plain quoted patterns only");
    else {
      for (const s of arg.matchAll(/["']!?([^"']+)["']/g)) specs.push(s[1]);
      options.lastIndex = glob.lastIndex;
      const o = options.exec(text);
      if (!o || /\bbase\b|\\|\/[*/]/.test(o[1] ?? "") || AS_CSS.test(o[1] ?? "")) problems.push("import.meta.glob() options are short and plain: no `base` (write the folder in the pattern), no comments, no .css query");
    }
  }
  metaUses(text, specs, problems);
  if (/\brequire\s*\(/.test(text)) problems.push("require() is not allowed");
  for (const [re, why] of OFF_CONTRACT) if (re.test(text)) problems.push(why);
  if (ext === ".astro") {
    if (/\blang\s*=\s*(?:"[^"]{0,200}|'[^']{0,200}|[^\s"'`;>]{0,200})module\./i.test(text)) problems.push("a <style lang=\"module...\"> block (put the CSS module in a .module.css file)");
    for (const m of text.matchAll(/<script\b([^>]{0,1000})(>?)/g)) {
      if (!m[2]) {
        problems.push("a <script> tag over 1000 characters (shorten it)");
        continue;
      }
      const src = m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/);
      if (src && !/^https?:\/\//.test(src[1])) specs.push(src[1]);
    }
    const open = /<style\b/gi;
    const close = /<\/style\s*>/gi;
    let gt = -1;
    for (let m; (m = open.exec(text)); ) {
      const after = open.lastIndex;
      if (gt < after) gt = text.indexOf(">", after);
      if (gt < 0) break;
      if (gt - after > 1000) continue;
      open.lastIndex = gt + 1;
      if (text[gt - 1] === "/") continue;
      close.lastIndex = open.lastIndex;
      const c = close.exec(text);
      cssImports(text.slice(open.lastIndex, c ? c.index : text.length), specs, problems);
      if (!c) break;
      open.lastIndex = close.lastIndex;
    }
    const seen = new Set(specs);
    for (const m of text.matchAll(CSS_IMPORT)) {
      const path = importPath(m);
      if (!m[1] && m[2] === undefined && m[3] === undefined) continue;
      if (!path) problems.push("an @import whose path is not read (write @import \"path\" or url(\"path\"))");
      else if (!/^https?:\/\//i.test(path) && !seen.has(path)) {
        seen.add(path);
        specs.push(path);
      }
    }
    const fence = /^\uFEFF?\s*---/.exec(text)?.[0].length ?? 0;
    const end = fence ? text.indexOf("---", fence) : -1;
    cssUrls(end < 0 ? text : text.slice(end + 3), urls, problems);
  }
  return { specs, problems, urls };
}

function metaUses(text, specs, problems) {
  const plain = "write import.meta.glob(...) and import.meta.url plainly (no comment, cast or parentheses inside)";
  const odd = /\bimport\s*\.\s*(?:(?:(?:\/\*(?:[^*]|\*(?!\/)){0,300}\*\/|\/\/[^\n]{0,300}\n)\s*){1,4}meta\b|meta\b(?!\s*\.\s*[\w$]|[\s\w!?)]{0,40}\.\s*env\b))/;
  if ((/\b(?:glob|globEager|url)\b/.test(text) && odd.test(text)) || /\bimport\s*\.\s*meta\s*\.\s*glob(?:Eager)?\s*(?:[/!?)]|as\b)/.test(text)) problems.push(plain);
  let from = 0;
  for (const m of text.matchAll(/\bimport\s*\.\s*meta\s*\.\s*url\b/g)) {
    const before = text.slice(from, m.index);
    from = m.index + m[0].length;
    let head = before.trimEnd();
    while (head.endsWith("(")) head = head.slice(0, -1).trimEnd();
    const comma = head.endsWith(",");
    const arg = comma ? head.slice(0, -1).trimEnd() : head;
    const quote = arg.at(-1);
    if (comma && (quote === '"' || quote === "'")) {
      const path = arg.slice(arg.lastIndexOf(quote, arg.length - 2) + 1, -1);
      if (/^[a-z][a-z0-9+.-]*:/i.test(path)) continue;
      if (path.startsWith("/") && !/(^|[\\/])\.\.([\\/]|$)/.test(path)) continue;
      specs.push(/^[./]/.test(path) ? path : `./${path}`);
      continue;
    }
    const comment = arg.endsWith("*/") || (/[\r\n]/.test(before.slice(arg.length)) && arg.slice(arg.lastIndexOf("\n") + 1).includes("//"));
    const call = comma || comment ? arg.lastIndexOf("URL") : -1;
    if (call >= 0 && /["'`]/.test(arg.slice(call))) problems.push("new URL(..., import.meta.url) takes a plain quoted path");
  }
}

function startsStatement(text, i) {
  let p = i - 1;
  for (; p >= 0 && /\s/.test(text[p]); p--) if (/[\r\n\u2028\u2029]/.test(text[p])) return true;
  return p < 0 || ";}>".includes(text[p]) || text.endsWith("*/", p + 1) || text.endsWith("---", p + 1);
}

function clauseRunEnd(text) {
  const run = /[\w*${}\s,\\\u00aa-\u1fff\u200c\u200d\u2070-\u2fff\u3005-\u3007\u3021-\uffff]*/y;
  let end = -1;
  return (i) => {
    if (i > end) {
      run.lastIndex = i;
      run.test(text);
      end = run.lastIndex;
    }
    return end;
  };
}

function fromClauseAfter(text) {
  const word = /\bfrom/g;
  const clause = /\bfrom\s*["']([^"']+)["']/y;
  let found = { at: -1, end: -1, spec: "" };
  return (i) => {
    if (found.at >= i) return found;
    found = { at: Infinity, end: Infinity, spec: "" };
    word.lastIndex = Math.max(i, word.lastIndex);
    for (let w; (w = word.exec(text)); ) {
      clause.lastIndex = w.index;
      const c = clause.exec(text);
      if (c) {
        found = { at: w.index, end: clause.lastIndex, spec: c[1] };
        word.lastIndex = w.index + 4;
        break;
      }
    }
    return found;
  };
}

const CSS_IMPORT = /@import\b\s*(url\(\s*)?(?:"(?=([^"]*))|'(?=([^']*))|(?<=\(\s*)((?:[^"')@]|@(?!import\b))*)|([^"')\s;]*))/gi;
const importPath = (m) => (m[2] ?? m[3] ?? m[4] ?? m[5] ?? "").trim();

function cssImports(text, specs, problems) {
  for (const m of text.matchAll(CSS_IMPORT)) {
    const path = importPath(m);
    if (!path) problems.push("an @import whose path is not read (write @import \"path\" or url(\"path\"))");
    else if (!/^https?:\/\//i.test(path)) specs.push(path);
  }
}

function cssModules(text, specs, problems) {
  const from = /\bfrom(?=[\s"'/])\s*/g;
  const space = /\s*/y;
  let odd = false;
  let close = -1;
  let after = -1;
  while (from.exec(text)) {
    let at = from.lastIndex;
    let comments = 0;
    for (; text.startsWith("/*", at) && comments < 20; comments++) {
      if (close < at + 2) {
        const end = text.indexOf("*/", at + 2);
        close = end < 0 ? Infinity : end;
        space.lastIndex = end < 0 ? text.length : end + 2;
        space.test(text);
        after = space.lastIndex;
      }
      at = after;
    }
    if (comments === 20) odd = true;
    const quote = text[at];
    if (quote !== '"' && quote !== "'") continue;
    const end = text.indexOf(quote, at + 1);
    const path = end < 0 ? "" : text.slice(at + 1, end);
    if (!path.includes("/")) continue;
    if (/[?#"']/.test(path)) odd = true;
    else specs.push(path);
  }
  if (odd) problems.push("a composes path with a quote, ?, # or many comments (write from \"./name.css\")");
  if (/:import\s*\(/.test(text)) problems.push(":import() is not allowed (use composes: name from \"./name.css\")");
  for (const m of text.matchAll(/@([^\s@"#'()/;[\\\]{}]*value[^\s@"#'()/;[\\\]{}]*)(?:([\w\s,"'\u0080-\uffff-]{0,300})\{)?/gi)) {
    if (/^font-feature-values$/i.test(m[1]) && m[2] !== undefined && !/\b(?:from|import)\b/.test(m[2])) continue;
    problems.push("@value of CSS modules is not allowed (use a CSS variable: --name)");
    break;
  }
}

function cssUrls(text, urls, problems) {
  const seen = new Set();
  const add = (path) => {
    if (path && !seen.has(path)) {
      seen.add(path);
      urls.push(path);
    }
  };
  let comment = false;
  let nested = false;
  const open = /(?<![\w\-\u0080-\uffff])url\(\s*/g;
  const bare = /(?:\\[^]|(?!url\()[^'")\\])*/y;
  for (let m; (m = open.exec(text)); ) {
    const at = open.lastIndex;
    const quote = text[at];
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, at + 1);
      if (end > 0) add(text.slice(at + 1, end));
      open.lastIndex = at + 1;
      continue;
    }
    bare.lastIndex = at;
    const path = bare.exec(text)[0].trim();
    open.lastIndex = Math.max(at, bare.lastIndex);
    if (text.startsWith("url(", bare.lastIndex)) nested = true;
    if (path.includes("/*") && !/^(?:data:|https?:\/\/)/i.test(path)) comment = true;
    else add(path);
  }
  const set = /image-set\(/g;
  const part = /"[^"]*"|'[^']*'|\/\*|[^]/y;
  let odd = false;
  while (set.exec(text)) {
    const start = set.lastIndex;
    const next = text.indexOf("image-set(", start);
    const body = text.slice(start, next < 0 ? text.length : next);
    let depth = 1;
    let rest = "";
    let p = 0;
    for (; p < body.length && depth > 0; p = part.lastIndex) {
      part.lastIndex = p;
      const s = part.exec(body)[0];
      if (s === "/*") {
        comment = true;
        break;
      }
      if (s.length > 1) add(s.slice(1, -1).trim());
      else if (s === "(") depth++;
      else if (s === ")") depth--;
      rest += s.length > 1 ? '"' : s;
    }
    if (depth > 0 && next >= 0) nested = true;
    if (/\.\.|\\|%2|\/[A-Za-z_.@]/.test(rest.replace(/(?<![\w-])url\([^()]*\)/g, " "))) odd = true;
  }
  if (comment) problems.push("a comment inside url() or image-set() (move it out)");
  if (nested) problems.push("a url( or image-set( that is not closed before the next one");
  if (odd) problems.push("an image-set() path without quotes (write image-set(\"path\" 1x))");
}

export function baseSeed(base, root = ROOT) {
  const file = join(root, BASES[base], THEME_SEED);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "base-seeds.json"), "utf8"))[base];
}

export function checkTheme(themeDir, { samples = true } = {}) {
  const problems = [];
  const files = [];
  const cssPaths = [];
  let total = 0;
  if (!existsSync(themeDir) || !lstatSync(themeDir).isDirectory()) throw new ThemeError([`${themeDir} is not a folder`]);

  let manifest = { base: "blog", packages: [] };
  let linked = false;
  for (const e of readdirSync(themeDir, { withFileTypes: true })) {
    if (problems.length >= MAX_PROBLEMS) break;
    if (e.isDirectory() && ROOT_SKIPPED_DIRS.has(e.name)) continue;
    if (e.isFile() && ROOT_SKIPPED_FILES.test(e.name)) continue;
    if (e.name === MANIFEST && e.isFile()) continue;
    if ((e.name === "src" || e.name === "public" || e.name === "seed") && e.isDirectory()) continue;
    if (e.isSymbolicLink()) linked = true;
    problems.push(e.isSymbolicLink() ? `${e.name} (symlink): symlinks are not allowed` : `${e.name}: a theme holds only ${THEME_DIRS.join(", ")}, ${THEME_SEED} and ${MANIFEST}`);
  }
  if (linked) throw new ThemeError(problems);

  const manifestPath = join(themeDir, MANIFEST);
  const manifestStat = lstatSync(manifestPath, { throwIfNoEntry: false }) ?? null;
  if (manifestStat && (!manifestStat.isFile() || manifestStat.size > MANIFEST_MAX)) {
    if (manifestStat.isFile()) problems.push(`${MANIFEST}: larger than ${MANIFEST_MAX} bytes`);
  } else if (manifestStat) {
    try {
      const m = JSON.parse(readFileSync(manifestPath, "utf8"));
      const extra = Object.keys(m).filter((k) => !["base", "packages", "version"].includes(k));
      if (extra.length) problems.push(`${MANIFEST}: unknown keys ${extra.join(", ")}`);
      if (m.base !== undefined && (typeof m.base !== "string" || !Object.hasOwn(BASES, m.base))) problems.push(`${MANIFEST}: base must be one of ${Object.keys(BASES).join(", ")}`);
      if (m.version !== undefined && (typeof m.version !== "string" || !/^v?\d[A-Za-z0-9.+-]{0,29}$/.test(m.version))) problems.push(`${MANIFEST}: version must be text such as "1.2.0"`);
      if (m.packages !== undefined && !Array.isArray(m.packages)) problems.push(`${MANIFEST}: packages must be a list`);
      for (const p of Array.isArray(m.packages) ? m.packages : []) {
        if (!ALLOWED_PACKAGES.includes(p)) problems.push(`${MANIFEST}: package "${p}" is not allowed (allowed: ${ALLOWED_PACKAGES.join(", ")})`);
      }
      manifest = { base: m.base ?? "blog", packages: Array.isArray(m.packages) ? m.packages : [] };
    } catch (e) {
      problems.push(`${MANIFEST}: not valid JSON`);
    }
  }

  let seed = null;
  const seedDir = join(themeDir, "seed");
  if (existsSync(seedDir)) {
    const names = readdirSync(seedDir);
    for (const name of names.slice(0, 20)) if (name !== "seed.json") problems.push(`seed/${name}: a theme's seed folder holds only seed.json`);
    const st = names.includes("seed.json") ? lstatSync(join(seedDir, "seed.json")) : null;
    if (st && !st.isFile()) problems.push(`${THEME_SEED}: not a regular file`);
    else if (st && st.size > THEME_SEED_MAX * 4) problems.push(`${THEME_SEED}: larger than ${THEME_SEED_MAX * 4} bytes`);
    else if (st) {
      let raw;
      try {
        raw = JSON.parse(readFileSync(join(seedDir, "seed.json"), "utf8"));
      } catch {
        problems.push(`${THEME_SEED}: not valid JSON`);
      }
      if (raw !== undefined && Object.hasOwn(BASES, manifest.base)) {
        const r = checkThemeSeed(raw, baseSeed(manifest.base));
        problems.push(...r.problems.slice(0, 50));
        if (samples) problems.push(...r.missing.slice(0, 50));
        else for (const m of r.missing.slice(0, 20)) console.log(`::warning::${m}`);
        seed = r.seed;
      }
    }
  }

  const srcDir = join(themeDir, "src");
  if (existsSync(srcDir) && lstatSync(srcDir).isDirectory()) {
    for (const e of readdirSync(srcDir, { withFileTypes: true })) {
      if (problems.length >= MAX_PROBLEMS) break;
      if (!(e.isDirectory() && THEME_DIRS.includes(`src/${e.name}`))) problems.push(`src/${e.name}: a theme holds only ${THEME_DIRS.join(", ")}`);
    }
  }
  if (!existsSync(join(themeDir, "src/pages"))) problems.push("src/pages is missing: a theme brings all of its pages");

  const full = () => problems.length >= MAX_PROBLEMS || files.length > LIMITS.files;
  const walk = (rel) => {
    if (full()) return;
    const abs = join(themeDir, ...rel.split("/"));
    const st = lstatSync(abs);
    if (st.isSymbolicLink()) return problems.push(`${rel}: symlinks are not allowed`);
    if (st.isDirectory()) {
      for (const name of readdirSync(abs)) {
        if (full()) return;
        const child = `${rel}/${name}`;
        const inPublic = rel === "public";
        if (!SEGMENT.test(name) || name === "." || name === "..") problems.push(`${child}: name not allowed`);
        else if (name.startsWith(".") && !(inPublic && name === ".well-known")) problems.push(`${child}: hidden files are not allowed`);
        else if (inPublic && RESERVED_PUBLIC.has(name)) problems.push(`${child}: reserved for Hyphio, EmDash or Astro`);
        else if (name.toLowerCase().startsWith("hyphio")) problems.push(`${child}: names starting with "hyphio" are Hyphio's`);
        else walk(child);
      }
      return;
    }
    if (!st.isFile()) return problems.push(`${rel}: not a regular file`);
    const ext = extname(rel).toLowerCase();
    const allowed = rel.startsWith("public/") ? PUBLIC_EXT : SRC_EXT;
    if (!allowed.has(ext)) return problems.push(`${rel}: file type ${ext || "(none)"} is not allowed here`);
    if (st.size > LIMITS.file) return problems.push(`${rel}: ${st.size} bytes, over the ${LIMITS.file} limit per file`);
    total += st.size;
    files.push({ rel, abs, size: st.size });
    if (rel.startsWith("src/") && (CODE_EXT.has(ext) || ext === ".css" || ext === ".md")) {
      const text = readFileSync(abs, "utf8");
      if ((ext === ".css" || ext === ".astro") && TAILWIND_REFUSED.test(text)) problems.push(`${rel}: @plugin, @config, @reference, @source and source() are not allowed`);
      const { specs, problems: found, urls } = scanImports(text, ext);
      for (const p of found) problems.push(`${rel}: ${p}`);
      if (urls.length) cssPaths.push([rel, urls]);
      for (const s of specs) {
        const p = checkSpecifier(s, rel);
        if (p) problems.push(p);
      }
    }
  };
  for (const dir of THEME_DIRS) {
    if (!existsSync(join(themeDir, dir))) continue;
    const st = lstatSync(join(themeDir, dir));
    if (st.isSymbolicLink() || !st.isDirectory()) problems.push(`${dir}: must be a real folder`);
    else walk(dir);
  }
  const themeFiles = new Set(files.map((f) => f.rel));
  for (const [rel, urls] of cssPaths) {
    for (const u of urls) {
      if (full()) break;
      const p = checkCssUrl(u, rel, themeFiles);
      if (p) problems.push(p);
    }
  }
  if (problems.length >= MAX_PROBLEMS) problems.push(`the list stops at ${MAX_PROBLEMS} problems: fix these, then check again`);
  if (files.length > LIMITS.files) problems.push(`more than ${LIMITS.files} files, over the ${LIMITS.files} limit`);
  if (total > LIMITS.total) problems.push(`${total} bytes in all, over the ${LIMITS.total} limit`);
  if (problems.length) throw new ThemeError(problems);
  return { manifest, files, seed };
}

export function mergeTheme({ theme, out, base, root = ROOT }) {
  const { manifest, files, seed } = checkTheme(theme, { samples: false });
  const key = base ?? manifest.base;
  if (!Object.hasOwn(BASES, key)) throw new ThemeError([`unknown base ${key}`]);
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const baseDir = join(root, BASES[key]);
  cpSync(baseDir, out, {
    recursive: true,
    filter: (src) => {
      const rel = src.slice(baseDir.length + 1);
      if (rel && lstatSync(src).isSymbolicLink()) return false;
      return !rel.split(sep).some((seg) => BASE_SKIP.test(seg));
    },
  });
  for (const dir of THEME_DIRS) {
    const abs = join(out, ...dir.split("/"));
    if (dir === "public") {
      mkdirSync(abs, { recursive: true });
      for (const name of readdirSync(abs)) if (name !== "_hyphio") rmSync(join(abs, name), { recursive: true, force: true });
    } else {
      rmSync(abs, { recursive: true, force: true });
      mkdirSync(abs, { recursive: true });
    }
  }
  for (const f of files) {
    const dest = join(out, ...f.rel.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(f.abs, dest);
  }
  for (const rel of HYPHIO_PAGES) {
    const src = join(baseDir, ...rel.split("/"));
    const stem = rel.replace(/\.ts$/, ".");
    if (existsSync(src) && !files.some((f) => f.rel.startsWith(stem))) copyFileSync(src, join(out, ...rel.split("/")));
  }
  if (seed) writeFileSync(join(out, THEME_SEED), JSON.stringify(mergeSeed(baseSeed(key, root), seed), null, 2));
  writeFileSync(join(out, "hyphio-agency.json"), JSON.stringify({ base: key, files: files.length }, null, 2));
  return { base: key, files: files.length, seed };
}

export function checkDist(dist, config = null) {
  const problems = [];
  let files = 0;
  let bytes = 0;
  const top = lstatSync(dist);
  if (top.isSymbolicLink() || !top.isDirectory()) throw new ThemeError([`${dist} is not a real folder`]);
  for (const name of readdirSync(dist)) if (!["client", "server"].includes(name)) problems.push(`${name}: only client/ and server/ may be in the build`);
  for (const name of ["_routes.json", "_worker.js"]) if (existsSync(join(dist, "client", name))) problems.push(`client/${name}: reserved for Hyphio, EmDash or Astro`);
  const walk = (rel) => {
    const abs = join(dist, ...rel.split("/"));
    const st = lstatSync(abs);
    if (st.isSymbolicLink()) return problems.push(`${rel}: symlink`);
    if (st.isDirectory()) {
      for (const name of readdirSync(abs)) {
        if (name.startsWith(".") && !(rel === "client" && name === ".well-known")) problems.push(`${rel}/${name}: hidden name`);
        else walk(`${rel}/${name}`);
      }
      return;
    }
    if (!st.isFile()) return problems.push(`${rel}: not a regular file`);
    if (st.size > DIST_LIMITS.file) problems.push(`${rel}: ${st.size} bytes, over ${DIST_LIMITS.file}`);
    if (/\.m?js$/.test(rel) && st.size <= DIST_LIMITS.file) {
      const tail = readFileSync(abs, "utf8").slice(-2048);
      for (const m of tail.matchAll(/\/\/[#@]\s*sourceMappingURL=(\S+)/g)) {
        const u = m[1];
        if (!u.startsWith("data:") && (/(^|[\\/])\.\.([\\/]|$)/.test(u) || /^([\\/]|[a-z]:|[a-z][a-z0-9+.-]*:)/i.test(u))) problems.push(`${rel}: sourceMappingURL leaves the build`);
      }
    }
    files++;
    bytes += st.size;
  };
  for (const name of ["client", "server"]) if (existsSync(join(dist, name))) walk(name);
  if (files > DIST_LIMITS.files) problems.push(`${files} files, over ${DIST_LIMITS.files}`);
  if (bytes > DIST_LIMITS.total) problems.push(`${bytes} bytes, over ${DIST_LIMITS.total}`);
  if (config) {
    const serverDir = resolve(dist, "server");
    const inside = (p) => p === resolve(dist) || p.startsWith(resolve(dist) + sep);
    const main = resolve(serverDir, config.main ?? "");
    if (!config.main || !inside(main) || !existsSync(main) || !lstatSync(main).isFile()) problems.push(`server/${config.main}: the main module is missing`);
    if (config.assets?.directory && !inside(resolve(serverDir, config.assets.directory))) problems.push("assets folder outside the build");
  }
  if (problems.length) throw new ThemeError(problems);
  return { files, bytes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [command, ...rest] = process.argv.slice(2);
  const args = Object.fromEntries(rest.map((a) => a.replace(/^--/, "").split(/=(.*)/s)).map(([k, v]) => [k, v ?? true]));
  const out = process.env.GITHUB_OUTPUT;
  try {
    if (command === "check") {
      const { manifest, files, seed } = checkTheme(resolve(String(args.theme)));
      console.log(`Theme ok: ${files.length} files, base ${manifest.base}${seed ? `, content types ${(seed.collections ?? []).map((c) => c.slug).join(", ") || "none"}` : ""}`);
    } else if (command === "merge") {
      const r = mergeTheme({ theme: resolve(String(args.theme)), out: resolve(String(args.out)), base: typeof args.base === "string" ? args.base : undefined });
      console.log(`Merged ${r.files} theme files onto ${BASES[r.base]} in ${args.out}`);
      if (out) writeFileSync(out, `base=${r.base}\ndir=${BASES[r.base]}\nseed=${r.seed ? JSON.stringify(r.seed) : ""}\n`, { flag: "a" });
    } else if (command === "check-dist") {
      const r = checkDist(resolve(String(args.dist)));
      console.log(`Build ok: ${r.files} files, ${r.bytes} bytes`);
    } else {
      console.error("Usage: agency-theme.mjs check --theme=<dir> | merge --theme=<dir> --out=<dir> [--base=blog|marketing|portfolio|multilang] | check-dist --dist=<dir>");
      process.exit(2);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(e instanceof ThemeError ? 1 : 3);
  }
}
