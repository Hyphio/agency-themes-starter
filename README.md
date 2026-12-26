# Hyphio agency themes starter

One GitHub repository for all of your agency's [Hyphio](https://hyphio.com) themes: each theme lives in its own folder under `themes/`, and code the themes share lives once in `shared/`.

[Tiếng Việt](README.vi.md) · Guide: [Several themes in one repo](https://hyphio.com/docs/theme-monorepo/) · Rules: [Agency themes](https://hyphio.com/docs/agency-themes/)

## What is inside

```
themes/
  cafe/      a blog theme (base "blog"): posts, categories, tags, search, RSS
  studio/    a portfolio theme (base "portfolio"): projects, page sections, RSS
shared/      header, footer and base CSS, copied into every theme
AGENTS.md, CLAUDE.md, .agents/, .claude/   rules your AI coding agent follows
scripts/
  sync-shared.mjs   copies shared/ into each theme
  check-themes.mjs  checks each theme against Hyphio's rules before you push
.github/workflows/check.yml  runs both scripts on every push
```

Each folder in `themes/` is a complete theme: `hyphio-theme.json`, `src/pages`, `src/layouts`, `src/components`, `src/styles` and `public`. Hyphio builds one folder at a time and never reads the rest of the repo.

## Start your own repo

1. Click **Use this template** on GitHub to make your own copy, public or private.
2. Rename or delete `themes/cafe` and `themes/studio`, and change the colours in each theme's `src/styles/theme.css`.
3. In Hyphio, open **Settings** → **Custom themes**, enter your repo as `owner/name` and the folder as `themes/cafe`. Connect the same repo again with `themes/studio` for the second theme.

A private repo also needs Hyphio's GitHub App: see [Agency themes](https://hyphio.com/docs/agency-themes/).

## Make a theme with AI

You do not need to write code. The rules are already in this repo (`AGENTS.md`, `CLAUDE.md` and the
`hyphio-theme` skill), so the AI knows what Hyphio accepts.

1. Make your copy (above) and download it: `git clone <your repo address>`.
2. Open the folder in [Claude Code](https://claude.com/claude-code), Codex, Cursor or another coding agent.
3. Say what you want, for example:
   - "Make a theme for a dental clinic, copy it from cafe, calm blue, use the logo file I put in the folder."
   - "Change the studio theme's colours to match this website: <address>."
   - "Add an FAQ section style to the studio pages."
   - "The build failed in Hyphio with this message: <paste it>. Fix it."
4. Let it run the checks. It asks before pushing, because a push can update live sites when auto-update is on.
5. In Hyphio: **Settings** → **Custom themes** → refresh the theme → **Apply to sites**. Try a test site first.

Never paste a password or token into the chat or into a file.

## Share code between themes

A theme may only import files inside its own `src/`, so a theme cannot import `shared/` directly. Edit the file in `shared/`, then run:

```sh
node scripts/sync-shared.mjs
```

It copies `shared/components` into each theme's `src/components/shared` and `shared/styles` into `src/styles/shared`. Commit the copies with your change: Hyphio builds the copies. Never edit a copy by hand, the next sync overwrites it.

## Check before you push

```sh
node scripts/check-themes.mjs
```

It checks the folders, file types and sizes, imports, the 3 EmDash parts and the generator tag every layout renders, and that the shared copies are current. Hyphio runs its own, stricter check when it builds, so a theme that passes here can still be refused there.

## Add a theme

1. Copy a theme folder whose base you want, for example `themes/cafe` to `themes/bakery`.
2. Set `base` in `themes/bakery/hyphio-theme.json`: `blog`, `marketing`, `portfolio` or `multilang`.
3. Run `node scripts/sync-shared.mjs`, commit, push, and connect `themes/bakery` in Hyphio.

Each connected folder counts as 1 of the 10 themes an account can connect.

## Licence

MIT. Use it for your own and your clients' sites.
