# Hyphio Starter Theme

Start a theme for your clients' [Hyphio](https://hyphio.com) sites with an AI coding agent. The rules it must follow
are already here, so you do not need to write code.

[Tiếng Việt](.github/README.vi.md) · Rules: [Agency themes](https://hyphio.com/docs/agency-themes/)

## Start

1. Click **Use this template** to make your own copy (private is fine), then `git clone` it.
2. Open the folder in [Claude Code](https://claude.com/claude-code), Codex, Cursor or another coding agent.
3. Say what you want, for example:
   - "Make a theme for a dental clinic: calm blue, use the logo file I put in the folder."
   - "Match the colours of this website: <address>."
   - "The build failed in Hyphio with this message: <paste it>. Fix it."
4. In Hyphio: **Settings** → **Custom themes** → connect your repo (folder left empty) → **Apply to sites**.
   Try a test site first. A private repo also needs Hyphio's GitHub App.

## Where the theme goes

| Your repository holds | `hyphio-theme.json` goes in | Theme folder in Hyphio |
|---|---|---|
| One theme (this starter) | The root | Leave empty |
| Several themes | `themes/<name>`, one folder per theme | `themes/<name>` |

To hold several, move `hyphio-theme.json`, `src`, `public` and `seed` (if any) into `themes/<name>`, and add the next theme beside it.
The rule files stay at the root. The check below then runs on every theme.

## The rules your AI follows

Claude Code reads [`CLAUDE.md`](CLAUDE.md), which loads [`AGENTS.md`](AGENTS.md); the step by step guide is the
[`hyphio-theme` skill](.agents/skills/hyphio-theme/SKILL.md). In short:

- A theme is the look plus its content types. A page that needs its own kind of content (recipes, apps) brings the
  collection in `seed/seed.json`, and Hyphio creates it in the admin when you apply the theme.
  It also brings sample entries, so the site shows full pages at once.
- It only changes what Hyphio builds, and adds no packages.
- Content comes from your site's admin, not from the theme.
- Readable colours in light and dark, comfortable on a phone.
- It asks before pushing, because a push can update live sites when auto-update is on.
- It never writes passwords or tokens into files, never force pushes, never invents reviews or figures.

Add your agency's own rules to `AGENTS.md` (your fonts, your footer line, how you name things).

## What you get

A blog theme in one or several languages, styled with **Tailwind CSS v4**: home, posts, pages, categories, tags,
search, RSS, menus, light and dark. Set your colours and font in `src/styles/theme.css`.

`version` in `hyphio-theme.json` shows in Hyphio next to the theme: raise it with each push.

## See it on your computer

```sh
node .agents/skills/hyphio-theme/scripts/preview-theme.mjs --theme=.
```

Needs [Node.js](https://nodejs.org) 22.23.4 or newer. Open the first address it prints: it fills in sample content. A saved
change shows within seconds and uses none of your builds. On Hyphio, a site takes 3 theme changes a day and an account
300 builds a month, so apply once the look is right.

## Check before you push

```sh
node .agents/skills/hyphio-theme/scripts/check-theme.mjs
```

Hyphio checks the theme again and compiles it when it builds.

## Licence

MIT. Use it for your own and your clients' sites.
