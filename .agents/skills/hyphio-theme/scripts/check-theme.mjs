#!/usr/bin/env node
// A quick pre-check of the theme before you push, for the rules Hyphio checks when it builds
// (https://hyphio.com/docs/agency-themes/). Hyphio's own check is the one that counts: it may refuse more.
//
//   node .agents/skills/hyphio-theme/scripts/check-theme.mjs          # the theme at the repo root, or every themes/<name>
//   node .agents/skills/hyphio-theme/scripts/check-theme.mjs <folder>  # a theme in a folder
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, posix, resolve } from "node:path";

const BASES = ["blog", "marketing", "portfolio", "multilang"];
const PACKAGES = ["astro", "emdash", "react", "react-dom", "tailwindcss"];
const DIRS = ["src/components", "src/layouts", "src/pages", "src/styles", "public"];
const ROOT_FILES = /^(README|LICENSE|LICENCE|CHANGELOG)(\.[a-z]+)?$|^\.(gitignore|gitattributes|editorconfig|prettierrc|prettierignore)$/i;
const RESERVED = ["_hyphio", "_emdash", "_astro", "_image", "_headers", "_redirects", "_routes.json", "_worker.js"];
const IMAGES = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".ico", ".woff", ".woff2"];
const SRC_EXT = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".json", ".md", ...IMAGES];
const PUBLIC_EXT = [".css", ".js", ".json", ".txt", ".xml", ".webmanifest", ".pdf", ".mp4", ".webm", ".mp3", ...IMAGES];
const CODE_EXT = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"];
const FIELD_TYPES = ["string", "text", "number", "integer", "boolean", "datetime", "select", "multiSelect", "portableText", "image", "file", "reference", "json", "slug", "url", "repeater"];
const MB = 1024 * 1024;

function checkTheme(dir) {
	const problems = [];
	let manifest = {};
	try {
		manifest = JSON.parse(readFileSync(join(dir, "hyphio-theme.json"), "utf8"));
	} catch (e) {
		problems.push(`hyphio-theme.json: ${e.code === "ENOENT" ? "missing" : "not valid JSON"}`);
	}
	if (manifest.base !== undefined && !BASES.includes(manifest.base)) problems.push(`hyphio-theme.json: base must be one of ${BASES.join(", ")}`);
	for (const p of manifest.packages ?? []) if (!PACKAGES.includes(p)) problems.push(`hyphio-theme.json: package "${p}" is not allowed`);
	if ((manifest.packages ?? []).includes("tailwindcss") && manifest.base !== "multilang") problems.push("hyphio-theme.json: tailwindcss works on the multilang base only");

	for (const e of readdirSync(dir, { withFileTypes: true })) {
		if ([".git", ".github", ".claude", ".agents", "AGENTS.md", "CLAUDE.md"].includes(e.name) || e.name === "hyphio-theme.json" || ROOT_FILES.test(e.name)) continue;
		if (["src", "public", "seed"].includes(e.name) && e.isDirectory()) continue;
		problems.push(`${e.name}: a theme folder holds only ${DIRS.join(", ")}, seed/seed.json and hyphio-theme.json`);
	}
	if (manifest.version !== undefined && typeof manifest.version !== "string") problems.push('hyphio-theme.json: version must be text, such as "1.0.0"');
	if (existsSync(join(dir, "seed"))) checkSeed(dir, problems);
	if (!existsSync(join(dir, "src/pages"))) problems.push("src/pages: missing (a theme brings every page of the site)");

	let count = 0;
	let total = 0;
	const walk = (rel) => {
		for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
			const path = posix.join(rel, e.name);
			const full = join(dir, path);
			if (lstatSync(full).isSymbolicLink()) problems.push(`${path}: symlinks are refused`);
			else if (e.name.startsWith(".") && !path.startsWith("public/.well-known")) problems.push(`${path}: hidden names are refused`);
			else if (e.name.toLowerCase().startsWith("hyphio")) problems.push(`${path}: names starting with "hyphio" are refused`);
			else if (e.isDirectory()) walk(path);
			else {
				count++;
				const size = lstatSync(full).size;
				total += size;
				if (size > 5 * MB) problems.push(`${path}: over 5 MB`);
				const ext = extname(e.name).toLowerCase();
				const inPublic = path.startsWith("public/");
				if (!(inPublic ? PUBLIC_EXT : SRC_EXT).includes(ext)) problems.push(`${path}: file type ${ext || "(none)"} is not allowed here`);
				if (inPublic && RESERVED.includes(path.split("/")[1])) problems.push(`${path}: ${path.split("/")[1]} is reserved by Hyphio, EmDash or Astro`);
				if (!inPublic && CODE_EXT.includes(ext)) checkCode(path, readFileSync(full, "utf8"), problems);
			}
		}
	};
	for (const top of ["src", "public"]) {
		if (!existsSync(join(dir, top))) continue;
		for (const e of readdirSync(join(dir, top), { withFileTypes: true })) {
			if (top === "src" && !DIRS.includes(`src/${e.name}`)) {
				problems.push(`src/${e.name}: a theme holds only ${DIRS.join(", ")}`);
				continue;
			}
		}
		walk(top);
	}
	if (count > 2000) problems.push(`${count} files: at most 2,000`);
	if (total > 50 * MB) problems.push(`${(total / MB).toFixed(1)} MB in all: at most 50 MB`);
	return { problems, count, base: manifest.base ?? "blog" };
}

// The content types the theme adds to its base: collections, relations, menus and their sample entries.
function checkSeed(dir, problems) {
	const say = (m) => problems.push(`seed/seed.json: ${m}`);
	for (const name of readdirSync(join(dir, "seed"))) if (name !== "seed.json") problems.push(`seed/${name}: only seed/seed.json goes in this folder`);
	let seed;
	try {
		seed = JSON.parse(readFileSync(join(dir, "seed/seed.json"), "utf8"));
	} catch (e) {
		return say(e.code === "ENOENT" ? "missing" : "not valid JSON");
	}
	if (seed === null || typeof seed !== "object" || Array.isArray(seed)) return say("must be a JSON object");
	for (const k of Object.keys(seed)) if (!["$schema", "version", "collections", "relations", "menus", "content"].includes(k)) say(`"${k}": a theme brings collections, relations, menus and content only`);
	const list = (v, name) => (v === undefined ? [] : Array.isArray(v) && v.every((x) => x && typeof x === "object") ? v : (say(`${name} must be a list of objects`), []));
	const slugOk = (s) => /^[a-z][a-z0-9_]{0,62}$/.test(s ?? "");
	const relations = new Set(list(seed.relations, "relations").map((r) => r.slug));
	for (const c of list(seed.collections, "collections")) {
		if (!slugOk(c.slug)) say(`collection "${c.slug}": slug must be lowercase letters, digits and _`);
		if (c.urlPattern !== undefined && !/^\/(?:[\w-]+\/)*\{slug\}\/?$/.test(c.urlPattern)) say(`collection ${c.slug}: urlPattern must look like "/recipes/{slug}"`);
		for (const f of list(c.fields, `collection ${c.slug}: fields`)) {
			const at = `collection ${c.slug}, field ${f.slug}`;
			if (!slugOk(f.slug)) say(`${at}: slug must be lowercase letters, digits and _`);
			if (!f.label) say(`${at}: label is missing`);
			if (!FIELD_TYPES.includes(f.type)) say(`${at}: type must be one of ${FIELD_TYPES.join(", ")}`);
			if (f.type === "reference" && !relations.has(f.validation?.relation)) say(`${at}: validation.relation must name one of the theme's relations`);
		}
	}
	const content = seed.content ?? {};
	if (typeof content !== "object" || Array.isArray(content)) return say('content must be an object: { "recipes": [ ... ] }');
	const own = list(seed.collections, "collections").map((c) => c.slug).filter((s) => !["posts", "pages", "projects"].includes(s));
	const ids = new Set(Object.values(content).flat().map((e) => e?.id));
	for (const slug of own) if (!content[slug]?.length) say(`collection ${slug}: add sample entries in content.${slug}, so a site shows full pages when the theme is applied`);
	for (const [slug, entries] of Object.entries(content)) {
		if (!own.includes(slug)) say(`content.${slug}: samples are only for the collections the theme adds`);
		if (list(entries, `content.${slug}`).length > 12) say(`content.${slug}: at most 12 samples`);
		for (const e of list(entries, `content.${slug}`)) {
			if (!e.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug ?? "") || !e.data) say(`content.${slug}: a sample needs an id, a slug (lowercase-words) and data`);
			for (const [, id] of JSON.stringify(e.data ?? {}).matchAll(/"\$ref:([^"]*)"/g)) if (!ids.has(id)) say(`content.${slug}, ${e.slug}: $ref:${id} names no sample`);
		}
	}
	for (const m of list(seed.menus, "menus")) for (const i of list(m.items, `menu ${m.name}: items`)) if (i.type !== "custom" || !i.label || !i.url) say(`menu ${m.name}: an item is { "type": "custom", "label": "Recipes", "url": "/recipes" }`);
}

function checkCode(path, code, problems) {
	for (const m of code.matchAll(/\b(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
		const spec = m[1] ?? m[2] ?? m[3];
		if (spec.startsWith(".")) {
			const target = posix.normalize(posix.join(posix.dirname(path), spec));
			if (!target.startsWith("src/")) problems.push(`${path}: import "${spec}" leaves src/`);
		} else if (/^astro:[a-z/-]+$/.test(spec)) continue;
		else {
			const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
			if (!PACKAGES.includes(pkg)) problems.push(`${path}: import "${spec}": only ${PACKAGES.join(", ")} and astro:* are allowed`);
		}
	}
	if (/\brequire\s*\(/.test(code)) problems.push(`${path}: require() is refused`);
	if (/\bimport\s*\(\s*[^"'\s)]/.test(code)) problems.push(`${path}: import() with a computed path is refused`);
	for (const bad of ["process.env", "cloudflare:workers", "Astro.locals.runtime", "request.method"]) if (code.includes(bad)) problems.push(`${path}: ${bad} is outside the theme contract`);
	if (/\bcaches\s*[.[]|\.\s*storage\b/.test(code)) problems.push(`${path}: the cache and storage are Hyphio's: a theme only reads`);
	if (/\bexport\s*\{[^{}]*\b(POST|PUT|PATCH|DELETE|ALL)\b/.test(code)) problems.push(`${path}: endpoints answer GET, HEAD and OPTIONS only`);
	if (path.startsWith("src/layouts/") && path.endsWith(".astro") && !/name=["']generator["']/.test(code)) problems.push(`${path}: keep <meta name="generator" content={Astro.generator} />`);
	if (/^export\s+(const|async function|function)\s+(POST|PUT|PATCH|DELETE|ALL)\b/m.test(code)) problems.push(`${path}: endpoints answer GET, HEAD and OPTIONS only`);
	if (path.startsWith("src/layouts/") && path.endsWith(".astro"))
		for (const part of ["EmDashHead", "EmDashBodyStart", "EmDashBodyEnd"]) if (!code.includes(`<${part}`)) problems.push(`${path}: renders no <${part}> (analytics, verification tags and the cookie banner go missing)`);
}

// One theme sits at the root, several in themes/<name>.
const several = !process.argv[2] && !existsSync("hyphio-theme.json") && existsSync("themes");
const dirs = several ? readdirSync("themes", { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `themes/${e.name}`) : [process.argv[2] ?? "."];
if (!dirs.length) console.error("✗ themes: no theme folder in it");
let failed = !dirs.length;
for (const dir of dirs) {
	const { problems, count, base } = checkTheme(resolve(dir));
	const name = several ? `${dir}: ` : "";
	if (problems.length) {
		failed = true;
		console.error(problems.map((p) => `✗ ${name}${p}`).join("\n"));
	} else console.log(`✓ ${name}Theme ok: ${count} files, base ${base}`);
}
process.exit(failed ? 1 : 0);
