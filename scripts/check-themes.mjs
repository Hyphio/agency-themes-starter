#!/usr/bin/env node
// A quick pre-check of every theme folder before you push, for the rules Hyphio checks when it builds
// (https://hyphio.com/docs/agency-themes/). Hyphio's own check is the one that counts: it may refuse more.
//
//   node scripts/check-themes.mjs              # every folder in themes/ with a hyphio-theme.json
//   node scripts/check-themes.mjs themes/cafe  # one theme
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, posix, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const BASES = ["blog", "marketing", "portfolio", "multilang"];
const PACKAGES = ["astro", "emdash", "react", "react-dom", "tailwindcss"];
const DIRS = ["src/components", "src/layouts", "src/pages", "src/styles", "public"];
const ROOT_FILES = /^(README|LICENSE|LICENCE|CHANGELOG)(\.[a-z]+)?$|^\.(gitignore|gitattributes|editorconfig|prettierrc|prettierignore)$/i;
const RESERVED = ["_hyphio", "_emdash", "_astro", "_image", "_headers", "_redirects", "_routes.json", "_worker.js"];
const IMAGES = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".ico", ".woff", ".woff2"];
const SRC_EXT = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".json", ".md", ...IMAGES];
const PUBLIC_EXT = [".css", ".js", ".json", ".txt", ".xml", ".webmanifest", ".pdf", ".mp4", ".webm", ".mp3", ...IMAGES];
const CODE_EXT = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"];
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
		if ([".git", ".github"].includes(e.name) || e.name === "hyphio-theme.json" || ROOT_FILES.test(e.name)) continue;
		if (["src", "public"].includes(e.name) && e.isDirectory()) continue;
		problems.push(`${e.name}: a theme folder holds only ${DIRS.join(", ")} and hyphio-theme.json`);
	}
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

const args = process.argv.slice(2);
const themes = args.length
	? args.map((a) => join(ROOT, a))
	: readdirSync(join(ROOT, "themes"), { withFileTypes: true })
			.filter((e) => e.isDirectory() && existsSync(join(ROOT, "themes", e.name, "hyphio-theme.json")))
			.map((e) => join(ROOT, "themes", e.name));

let failed = false;
for (const dir of themes) {
	const name = relative(ROOT, dir).replaceAll("\\", "/");
	const { problems, count, base } = checkTheme(dir);
	if (problems.length) {
		failed = true;
		console.error(`✗ ${name}\n  ${problems.join("\n  ")}`);
	} else console.log(`✓ ${name}: ${count} files, base ${base}`);
}
process.exit(failed ? 1 : 0);
