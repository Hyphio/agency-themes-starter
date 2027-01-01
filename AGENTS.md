# Hyphio Starter Theme: the rules

This repository is one theme for EmDash sites hosted on [Hyphio](https://hyphio.com). Hyphio builds it and deploys it
to the sites the agency picks. Claude Code reads these rules through `CLAUDE.md`; other agents read this file.

For any change to the theme, also follow `.agents/skills/hyphio-theme/SKILL.md`.

## How to work with the user

- Reply in the user's language (Vietnamese users: Vietnamese, address them as "bạn").
- They are often not developers: use plain words and run the commands yourself.
- Ask only what you cannot read in this repository. Do not stop for small choices.

## Where things are

| What | Where |
|---|---|
| Colours, font, width (Tailwind `@theme`) | `src/styles/theme.css` (start here) |
| Page frame, `<head>` | `src/layouts/Base.astro` |
| Header, footer | `src/components/SiteHeader.astro`, `SiteFooter.astro` |
| Words the theme prints | `src/components/strings.ts` |
| Pages | `src/pages/[...lang]/` |
| Base template, version, packages | `hyphio-theme.json` |
| Content types and forms the theme adds (collections, fields, menus, samples) | `seed/seed.json` |

## A theme is the look plus its content types

A page that shows something the base has no collection for (recipes, apps, team members) gets that collection, its
fields and its menu link in `seed/seed.json`, in the same change. Hyphio creates them in the EmDash admin when the theme
is applied. Never tell the user to create a collection or field by hand. Every such collection also brings sample entries
(`content`), enough to show full pages at once: the check refuses a theme without them. True facts only. Format: the skill, section 3.

## See it on this computer first

`node .agents/skills/hyphio-theme/scripts/preview-theme.mjs --theme=.` runs the theme with sample content (needs Node.js 22.23.4 or
newer). Use it for every change: a site takes 3 theme changes a day and an account 300 builds a month.

## What Hyphio accepts

- Only `hyphio-theme.json`, `seed/seed.json`, `src/components`, `src/layouts`, `src/pages`, `src/styles` and `public` are built.
- Imports: `astro`, `emdash`, `react`, `react-dom`, `tailwindcss`, `astro:*` basics, and relative files inside `src/`.
  No other npm package, no `package.json`, no build step: Hyphio supplies them.
- Posts and pages live at `/<slug>`, never under `/posts/` or `/pages/`: `"urlPattern": "/{slug}"` for both in `seed/seed.json`, served by `src/pages/[...lang]/[slug].astro`; `/posts` is the list. A site that moves to Hyphio keeps the addresses it had.
- Pages only read. No form handlers, no POST, no `env`, `process.env`, `caches` or storage.
- No names starting with `hyphio`, no hidden files in `src/` or `public/`.

## Styling: Tailwind CSS v4

- Utility classes in the `.astro` files; tokens in `@theme` in `src/styles/theme.css` (`bg-paper`, `text-ink`,
  `text-muted`, `text-brand`, `border-line`, `max-w-page`, and the `tap`, `button`, `field` utilities).
- No `tailwind.config.js`; `@plugin`, `@config`, `@reference` and `@source` are refused, so no Tailwind plugins.
- Tailwind works on every base. This starter is `multilang`: before changing `"base"`, ask the user, as the pages and addresses change with it.

## Design and motion

- Start from a theme or block that already works and restyle it; never from a blank page.
- Icons are Lucide paths in one `Icon.astro`. Colours come from the customer's logo and trade.
- Motion is smooth: one curve `cubic-bezier(.22, 1, .36, 1)`, only `transform` and `opacity`. Cards lift 6px over a fading shadow; menus fade and slide; nothing appears in one frame.
- `prefers-reduced-motion` stops it all; phones get no blur and no slow zoom.
- Up to 60rem the menu is a hamburger (Lucide `menu` and `x`) opening a `popover` panel that fades and slides.
- Every picture is lazy (`loading="lazy"`, `decoding="async"`), except the first screen's. One still loading arrives blurred and turns sharp; on phones it only fades in.
- Pick a font for this customer's trade and context (Inter is only the default). Its `woff2` files and licence live in the theme (`public/fonts/`, `@font-face`), never a CDN link; name them `--font-heading` and `--font-body`.
- A mockup follows the same rules as the theme.
- Look at every open state (hover, drop-down, phone menu) at 1280, 768 and 390 before showing it.

## Designed pages stay editable

- A designed page (home, landing, about, list heading) is an entry in a collection, laid out with a `blocks` field: one block type per section. Its words and pictures are never written in `.astro`.
- Spread `{...page.edit.content}` on the blocks' wrapper and `{...page.edit.title}` on the title, and print field text as saved, so it can be edited on the page.
- Every public collection supports `seo` and has a `urlPattern` matching its route, so its pages are in `/sitemap.xml`.

## What every change keeps

- `EmDashHead`, `EmDashBodyStart`, `EmDashBodyEnd` and the `generator` meta tag in every layout (analytics,
  verification tags and the cookie banner come through them).
- Menus, titles and texts come from EmDash, never written into the theme.
- The logo and favicon are the site's own settings (`getSiteSettings().logo` / `.favicon`), never fixed in the theme:
  a file in `public/` shows only while the setting is empty, and its `<link rel="icon">` is left out once one is set.
- Pictures through `Image` from `emdash/ui` with `sizes`.
- Colours as `light-dark(light, dark)` tokens (no `dark:` classes, no raw palette colours), contrast at least 4.5:1.
- On a phone: no sideways scrolling, links and buttons at least 44px tall, one `h1` per page, visible focus.
- Language links keep `hreflang`.

## The client guide stays true

Hyphio shows one section of the theme's `README.md` to the people who run the site, in the site's **Guide** tab: the text
under `## Website guide` or `## Hướng dẫn quản lý website`. When you change a content type, field, label, menu, setting or
limit, edit that section in the same commit. No such section yet and a client will run the site: offer to write it. How:
the skill, "The client guide".

## Ask the user first

- Before `git push`: with auto-update on in Hyphio, a push rebuilds live client sites.

## Never

- Write a password, token or key into a file, a commit, a remote URL or a chat reply.
- `git push --force`.
- Invent testimonials, client logos, prices or figures: use clear placeholders and say so.

## Before you say a change is done

```sh
node .agents/skills/hyphio-theme/scripts/check-theme.mjs
```
