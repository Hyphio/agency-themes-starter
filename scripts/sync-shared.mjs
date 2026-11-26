#!/usr/bin/env node
// Copies shared/ into every theme, because Hyphio builds each theme folder on its own and a theme may not
// import files outside its own src/.
//
//   shared/components/*  ->  themes/<name>/src/components/shared/*
//   shared/styles/*      ->  themes/<name>/src/styles/shared/*
//
//   node scripts/sync-shared.mjs          # write the copies (commit them with your change)
//   node scripts/sync-shared.mjs --check  # exit 1 when a copy differs from shared/ (CI)
//
// Edit files in shared/, never the copies: the next sync overwrites them.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const PAIRS = [
	["shared/components", "src/components/shared"],
	["shared/styles", "src/styles/shared"],
];
const check = process.argv.includes("--check");

const files = (dir) =>
	existsSync(dir)
		? readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile()).sort()
		: [];

const themes = readdirSync(join(ROOT, "themes"), { withFileTypes: true })
	.filter((e) => e.isDirectory() && existsSync(join(ROOT, "themes", e.name, "hyphio-theme.json")))
	.map((e) => e.name);

const stale = [];
for (const theme of themes) {
	for (const [from, to] of PAIRS) {
		const src = join(ROOT, from);
		const dest = join(ROOT, "themes", theme, to);
		const want = files(src);
		const have = files(dest);
		for (const f of want) {
			const body = readFileSync(join(src, f));
			const target = join(dest, f);
			if (existsSync(target) && readFileSync(target).equals(body)) continue;
			stale.push(relative(ROOT, target));
			if (!check) {
				mkdirSync(join(target, ".."), { recursive: true });
				writeFileSync(target, body);
			}
		}
		for (const f of have.filter((f) => !want.includes(f))) {
			stale.push(`${relative(ROOT, join(dest, f))} (no longer in ${from})`);
			if (!check) rmSync(join(dest, f));
		}
	}
}

if (check && stale.length) {
	console.error(`Shared copies out of date, run \`node scripts/sync-shared.mjs\` and commit:\n  ${stale.join("\n  ")}`);
	process.exit(1);
}
console.log(stale.length ? `Updated ${stale.length} file(s) in ${themes.length} theme(s).` : `${themes.length} theme(s) up to date.`);
