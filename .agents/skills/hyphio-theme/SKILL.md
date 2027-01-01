---
name: hyphio-theme
description: Make, change or fix a Hyphio agency theme in this repository (an Astro theme for an EmDash site hosted on Hyphio), check it and get it onto the sites. Use for "make a theme", "new client theme", "làm giao diện", "giao diện cho khách", "đổi màu", "đổi font", "thêm trang", "sửa header", "build bị lỗi", "đẩy giao diện lên", or any change under src/ or public/.
---

# Hyphio theme

## 1. Find out what is wanted

Ask only what you cannot read here: which client the theme is for, the kind of site (blog, portfolio,
marketing, several languages), colours, logo, font, and a site they like. Then work without stopping for small choices.

## 2. The base decides the content

`hyphio-theme.json`: `{ "base": "...", "version": "1.0.0", "packages": ["astro", "emdash", "tailwindcss"] }`. `version` shows in
Hyphio: raise it with each push. The base brings these content types, and the pages must serve these addresses.
Anything else a page shows needs its own content type: section 3.

| base | content and addresses | menus | taxonomies |
|---|---|---|---|
| `blog` | `posts` `/posts/{slug}` (title, featured_image, content, excerpt); `pages` `/pages/{slug}` | primary | category `/category/{slug}`, tag `/tag/{slug}` |
| `multilang` | as `blog`, in several languages | primary | category, tag |
| `marketing` | `pages` `/{slug}` (title, content as page sections) | primary, footer_product, footer_company, footer_support | none |
| `portfolio` | `projects` `/work/{slug}` (title, featured_image, summary, client, year, content, gallery); `pages` `/{slug}` (title, content, layout sections) | primary, footer | tag |

This starter is a `multilang` theme (a blog in one or several languages) styled with Tailwind CSS v4. Tailwind works
on every base. Moving to another base changes the content and addresses the pages serve, so ask the user first.

**Addresses: posts and pages live at `/<slug>`, never under `/posts/` or `/pages/`.** The table shows the base's old
patterns, so the theme declares `"urlPattern": "/{slug}"` for `posts` and `pages` in `seed/seed.json` and serves both in
`src/pages/[...lang]/[slug].astro`, as this starter does; `/posts` is only the list. One exception: a site that moves to
Hyphio keeps the addresses it had.

## 3. Bring the content types too

A theme is the look plus its content types. For each page, ask where its content comes from. If the base has no
collection for it (recipes, apps, team members), add one in `seed/seed.json` in the same change. Hyphio creates it in
the EmDash admin when the theme is applied: never tell the user to add it by hand.

```json
{
	"collections": [
		{
			"slug": "recipes", "label": "Recipes", "labelSingular": "Recipe", "urlPattern": "/recipes/{slug}",
			"supports": ["drafts", "revisions", "preview", "search", "seo"],
			"fields": [
				{ "slug": "title", "label": "Title", "type": "string", "required": true, "searchable": true },
				{ "slug": "photo", "label": "Photo", "type": "image" },
				{ "slug": "content", "label": "Steps", "type": "portableText" }
			]
		}
	],
	"menus": [{ "name": "primary", "label": "Main menu", "items": [{ "type": "custom", "label": "Recipes", "url": "/recipes" }] }],
	"content": { "recipes": [{ "id": "recipe-1", "slug": "tomato-soup", "status": "published", "data": { "title": "Tomato soup" } }] }
}
```

- Field types: string, text, number, integer, boolean, datetime, select, multiSelect, portableText, image, file,
  reference, json, slug, url, repeater.
- To add fields to one of the base's collections, use its `slug` and list only the new fields.
- `relations` join two collections: `slug`, `parentCollection`, `childCollection`, `parentLabel`, `childLabel`. A
  `reference` field names one: `"validation": { "relation": "<slug>", "multiple": true }`.
- Hyphio adds what is missing and deletes nothing; labels, addresses and menus changed in the admin stay. A field cannot
  be renamed or change its type: add a new one.
- `content`: sample entries by collection, `{ "recipes": [{ "id", "slug", "status": "published", "data" }] }`, at most 12
  each. **Required for every collection the theme adds.** Write several, fill every field the pages show, link them with
  `"$ref:<id>"`, no images. True facts only: never an invented price, number, review or customer.
- `forms`: every form the pages show (email box, contact form), so nobody builds one by hand: `slug` (`newsletter` for
  news, `gift` for a gift), `name`, `submitLabel`, `confirmationMessage`, `fields` (`name`, `label`, `type`, `required`,
  `placeholder`, `helpText`, `options`, `width`: full or half). Types: text, email, textarea, number, tel, url, date,
  checkbox, select, radio, checkbox-group; the last three need `options` (`[{ "label", "value" }]`). At most 5 forms of
  20 fields. Show one with `<PortableText value={[{ _type: "emdash-form", _key: "newsletter", formId: "newsletter" }]} />`
  from `"emdash/ui"` and hide its box while it holds no `<form>` (`.box:not(:has(form)) { display: none; }`): the owner
  may delete it, and the local preview has no Forms plugin. Its emails need the site's own SMTP; addresses are saved
  without.
- No settings in the file. Pages must still work while a collection is empty.

## 4. What a theme folder may hold

One theme sits at the repo root. Several sit in `themes/<name>`, one folder each, never anywhere else.

- `hyphio-theme.json`, `seed/seed.json`, `src/components`, `src/layouts`, `src/pages`, `src/styles`, `public`. Nothing else is built.
- Imports: `astro`, `emdash` (also `emdash/ui`, `emdash/page`), `react`, `react-dom`, `astro:*` basics
  (`astro:content`, `astro:assets`, `astro:transitions`, `astro:i18n`, `astro:middleware`, `astro:prefetch`),
  `tailwindcss`, and relative files inside the theme's `src/`.
- Hyphio adds the rest from the base, including `src/i18n.ts`: `currentLang`, `langFromParam`, `localePath`,
  `locales`, `defaultLocale`, `stripLocale`, `languageName`, `intlLocale`.
- Read only: pages answer GET. No form handlers, no `env`, no `caches`, no storage, no `process.env`.
- Files up to 5 MB each and 50 MB in all. No hidden names, no names starting with `hyphio`, and in `public/` no
  `_hyphio`, `_emdash`, `_astro`, `_image`, `_headers` or `_redirects`.

## 5. Every theme keeps these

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

## 6. See it, check, save, publish

Look at every change on this computer first, never by applying it: a site takes 3 theme changes a day and an account
300 builds a month.

```sh
node .agents/skills/hyphio-theme/scripts/preview-theme.mjs --theme=.   # one of several themes: --theme=themes/<name>
```

It needs Node.js 22.23.4 or newer and writes a separate project beside the repository. Open the first address it prints: that
fills in the sample content. Every save shows at once; after a change in `seed/seed.json`, stop and start it. Several languages:
`--languages=vi,en`. Dashboard colours, plugins and image resizing are not in it.

```sh
node .agents/skills/hyphio-theme/scripts/check-theme.mjs
git add -A
git commit -m "Theme: <what changed>"
git push        # ask the user first
```

Then tell the user: in Hyphio open **Settings** > **Custom themes**, refresh the theme, **Apply to sites** (try a
test site first). A build takes 5 to 10 minutes. First time: connect this repo (leave the folder empty; with
several themes, type `themes/<name>`).

## The client guide

The guide sits in the `README.md` beside `hyphio-theme.json`, under exactly one of these headings: `## Website guide` or
`## Hướng dẫn quản lý website`. The Guide tab shows it up to the next `#` or `##`; the rest of the README is not shown
there.

- Write it in the client's language, for someone who writes no code: where each kind of content is edited, one `###` per
  everyday task, field labels as `seed/seed.json` has them, each limit the theme sets (how many show, which order, what
  hides when a field is empty). Read limits in `src/`, never guess.
- `###` headings, one-level lists, tables, bold and `https` links work. A page of the site is a path:
  `[Admin](/_emdash/admin)`. Pictures and HTML do not show. No password, token or internal note.
- **Keep it current:** before each push, reread the guide against `git diff` and fix what is no longer true. Clients see
  the new text after the theme is applied again.

Method and a template: https://hyphio.com/docs/client-guide/

## When the build fails in Hyphio

The script here holds Hyphio's rules, but it does not compile the theme. Look for: an import outside the list, a missing page for an address
in the table, a layout without the EmDash parts, or an Astro syntax error. Fix, check, commit, push, refresh, apply.
