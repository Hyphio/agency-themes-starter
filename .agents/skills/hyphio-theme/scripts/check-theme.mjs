#!/usr/bin/env node
// The check Hyphio runs when it builds a theme (agency-theme.mjs, a copy of it), before you push.
//
//   node .agents/skills/hyphio-theme/scripts/check-theme.mjs          # the theme at the repo root, or every themes/<name>
//   node .agents/skills/hyphio-theme/scripts/check-theme.mjs <folder>  # a theme in a folder
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { checkTheme, ThemeError } from "./agency-theme.mjs";

const given = process.argv[2]?.replace(/^--theme=/, "");
const several = !given && !existsSync("hyphio-theme.json") && existsSync("themes");
const dirs = several ? readdirSync("themes", { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `themes/${e.name}`) : [given ?? "."];
if (!dirs.length) console.error("✗ themes: no theme folder in it");
let failed = !dirs.length;
for (const dir of dirs) {
	const name = several ? `${dir}: ` : "";
	try {
		const { manifest, files } = checkTheme(resolve(dir));
		console.log(`✓ ${name}Theme ok: ${files.length} files, base ${manifest.base}`);
	} catch (e) {
		if (!(e instanceof ThemeError)) throw e;
		failed = true;
		console.error(`✗ ${name}${e.message}`);
	}
}
process.exit(failed ? 1 : 0);
