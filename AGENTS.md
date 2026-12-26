# Hyphio agency themes

Themes for EmDash sites hosted on [Hyphio](https://hyphio.com). Each folder in `themes/` is one complete theme;
Hyphio builds one folder at a time and deploys it to the sites the agency picks. Reply in the user's language
(Vietnamese users: Vietnamese, address them as "bạn"). The people here are often not developers: explain in plain
words and do the commands yourself.

For any change to a theme, read `.agents/skills/hyphio-theme/SKILL.md` first.

## Map

- `themes/cafe/`: a blog theme (base `blog`). `themes/studio/`: a portfolio theme (base `portfolio`).
- `shared/`: header, footer, pagination, words and base CSS. Edit here, then `node scripts/sync-shared.mjs`.
  Never edit `src/components/shared/` or `src/styles/shared/` inside a theme: the next sync overwrites them.
- A theme's colours and fonts: its `src/styles/theme.css`.

## Before you say a change is done

```sh
node scripts/sync-shared.mjs
node scripts/check-themes.mjs
```

Both must pass. There is no local preview: a theme is seen by applying it to a test site in Hyphio.

## Ask the user first

- **Before `git push`.** A theme with auto-update on in Hyphio rebuilds its live client sites from a push. Say
  which themes changed and ask.
- Before deleting or renaming a theme folder (Hyphio is connected to that folder).

## Never

- Write a password, token or key into a file, a commit, a remote URL or a chat reply.
- `git push --force`.
- Invent testimonials, client logos, prices or figures. Use clear placeholders and tell the user to replace them.
- Add an npm package, a `package.json` or a build step to a theme folder: Hyphio supplies them.
