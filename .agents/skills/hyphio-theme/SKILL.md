---
name: hyphio-theme
description: Make, change or fix a Hyphio agency theme in this repository (an Astro theme for an EmDash site hosted on Hyphio), check it and get it onto the sites. Use for "make a theme", "new client theme", "làm giao diện", "giao diện cho khách", "đổi màu", "đổi font", "thêm trang", "sửa header", "build bị lỗi", "đẩy giao diện lên", or any change under src/ or public/.
---

# Hyphio theme

## 1. Find out what is wanted

Ask only what you cannot read here: which client the theme is for, the kind of site (blog, portfolio,
marketing, several languages), colours, logo, font, and a site they like. Then work without stopping for small choices.

## 2. The base decides the content

`hyphio-theme.json`: `{ "base": "...", "packages": ["astro", "emdash", "tailwindcss"] }`. The base brings the content types; the
pages must serve these addresses.

| base | content and addresses | menus | taxonomies |
|---|---|---|---|
| `blog` | `posts` `/posts/{slug}` (title, featured_image, content, excerpt); `pages` `/pages/{slug}` | primary | category `/category/{slug}`, tag `/tag/{slug}` |
| `multilang` | as `blog`, in several languages | primary | category, tag |
| `marketing` | `pages` `/{slug}` (title, content as page sections) | primary, footer_product, footer_company, footer_support | none |
| `portfolio` | `projects` `/work/{slug}` (title, featured_image, summary, client, year, content, gallery); `pages` `/{slug}` (title, content, layout sections) | primary, footer | tag |

This starter is a `multilang` theme (a blog in one or several languages) styled with Tailwind CSS v4. Tailwind works
on `multilang` only: moving to another base means rewriting the styles as plain CSS, so ask the user first.

## 3. What a theme folder may hold

One theme sits at the repo root. Several sit in `themes/<name>`, one folder each, never anywhere else.

- `hyphio-theme.json`, `src/components`, `src/layouts`, `src/pages`, `src/styles`, `public`. Nothing else is built.
- Imports: `astro`, `emdash` (also `emdash/ui`, `emdash/page`), `react`, `react-dom`, `astro:*` basics
  (`astro:content`, `astro:assets`, `astro:transitions`, `astro:i18n`, `astro:middleware`, `astro:prefetch`),
  `tailwindcss` on `multilang` only, and relative files inside the theme's `src/`.
- Hyphio adds the rest from the base, including `src/i18n.ts`: `currentLang`, `langFromParam`, `localePath`,
  `locales`, `defaultLocale`, `stripLocale`, `languageName`, `intlLocale`.
- Read only: pages answer GET. No form handlers, no `env`, no `caches`, no storage, no `process.env`.
- Files up to 5 MB each and 50 MB in all. No hidden names, no names starting with `hyphio`, and in `public/` no
  `_hyphio`, `_emdash`, `_astro`, `_image`, `_headers` or `_redirects`.

## 4. Every theme keeps these

1. Each layout renders `EmDashHead`, `EmDashBodyStart`, `EmDashBodyEnd` and
   `<meta name="generator" content={Astro.generator} />`. Without the EmDash parts, analytics, verification tags and
   the cookie banner go missing.
2. Language links carry `hreflang` (Hyphio remembers the visitor's language from it). Pages live under
   `src/pages/[...lang]/`.
3. Content comes from EmDash: `getEmDashCollection`, `getEmDashEntry`, `getMenu`, `getSiteSettings`. No menu, title
   or text of the client's site written into the theme.
4. Media pictures go through `Image` from `emdash/ui` with `sizes`; the first one on screen gets `priority`.
5. Style with Tailwind v4 utilities; colours as `@theme` tokens in `theme.css` written `light-dark(light, dark)`, text contrast at least 4.5:1 in both.
6. Works on a phone: no sideways scrolling, links and buttons at least 44px tall, one `h1` per page, visible focus.
7. Page sections an editor builds (the `layout` field on portfolio, page content on marketing) need a component
   each, or they do not show (`Blocks` and `defineBlockComponents` from `emdash/ui`).
8. Words the theme prints itself are in `src/components/strings.ts`, at least English and Vietnamese.

## 5. Check, save, publish

```sh
node .agents/skills/hyphio-theme/scripts/check-theme.mjs
git add -A
git commit -m "Theme: <what changed>"
git push        # ask the user first
```

Then tell the user: in Hyphio open **Settings** > **Custom themes**, refresh the theme, **Apply to sites** (try a
test site first). A build takes 5 to 10 minutes. First time: connect this repo (leave the folder empty; with
several themes, type `themes/<name>`).

## When the build fails in Hyphio

Hyphio's check is stricter than the script here. Look for: an import outside the list, a missing page for an address
in the table, a layout without the EmDash parts, or an Astro syntax error. Fix, check, commit, push, refresh, apply.
