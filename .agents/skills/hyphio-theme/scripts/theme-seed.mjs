import { COLUMN, ulid } from "./field-reconcile.mjs";

export const THEME_SEED = "seed/seed.json";
export const THEME_DIRS = ["src/components", "src/layouts", "src/pages", "src/styles", "public"];
export const THEME_SEED_MAX = 60 * 1024;
const MAX = { collections: 20, fields: 60, relations: 40, menus: 10, items: 40, samples: 12, forms: 5, formFields: 20, options: 50 };
const SLUG = /^[a-z][a-z0-9_]{0,62}$/;
const isSlug = (v) => typeof v === "string" && SLUG.test(v);
const RESERVED = new Set(["content", "media", "users", "revisions", "taxonomies", "options", "audit_logs", "reorder", "relations"]);
const RESERVED_FIELDS = new Set(["id", "slug", "status", "author_id", "primary_byline_id", "created_at", "updated_at", "published_at", "scheduled_at", "deleted_at", "version", "live_revision_id", "draft_revision_id", "terms", "bylines", "byline", "locale", "translation_group"]);
const KEYS = {
  collection: ["slug", "label", "labelSingular", "description", "icon", "supports", "urlPattern", "routable", "hidden", "sortOrder", "group", "commentsEnabled", "titleField", "dateField", "fields"],
  field: ["slug", "label", "type", "required", "unique", "searchable", "indexed", "translatable", "defaultValue", "validation", "widget", "options"],
  relation: ["slug", "parentCollection", "childCollection", "parentLabel", "parentLabelSingular", "childLabel", "childLabelSingular", "maxChildrenPerParent", "maxParentsPerChild"],
  menu: ["name", "label", "items"],
  item: ["type", "label", "url", "target"],
  sample: ["id", "slug", "status", "data"],
  form: ["slug", "name", "fields", "submitLabel", "confirmationMessage"],
  "form field": ["name", "label", "type", "required", "placeholder", "helpText", "options", "width"],
};
const CHOICES = ["select", "radio", "checkbox-group"];
const FORM_TYPES = ["text", "email", "textarea", "number", "tel", "url", "date", "checkbox", ...CHOICES];
const SUPPORTS = ["drafts", "revisions", "preview", "scheduling", "no-scheduling", "search", "seo"];
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v, max = 200) => typeof v === "string" && v.trim() !== "" && v.length <= max;

export function checkThemeSeed(raw, base) {
  const problems = [];
  const say = (m) => problems.push(`${THEME_SEED}: ${m}`);
  if (!isObject(raw)) return { seed: null, problems: [`${THEME_SEED}: must be a JSON object`], missing: [] };
  const extra = Object.keys(raw).filter((k) => !["$schema", "version", "collections", "relations", "menus", "content", "forms"].includes(k));
  if (extra.length) say(`unknown keys ${extra.join(", ").slice(0, 200)} (a theme brings collections, relations, menus, content and forms only)`);
  const list = (v, name, max) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every(isObject)) return say(`${name} must be a list of objects`), [];
    if (v.length > max) return say(`${name}: ${v.length} entries, at most ${max}`), [];
    return v;
  };
  const keys = (o, kind, at) => {
    const bad = Object.keys(o).filter((k) => !KEYS[kind].includes(k));
    if (bad.length) say(`${at}: unknown keys ${bad.join(", ").slice(0, 200)}`);
  };
  const collections = list(raw.collections, "collections", MAX.collections);
  const relations = list(raw.relations, "relations", MAX.relations);
  const menus = list(raw.menus, "menus", MAX.menus);
  const inBase = new Map((base.collections ?? []).map((c) => [c.slug, c]));
  const known = new Set([...inBase.keys(), ...collections.map((c) => c.slug)]);

  const ends = new Map();
  for (const r of relations) {
    const at = `relation ${String(r.slug).slice(0, 63)}`;
    keys(r, "relation", at);
    if (!isSlug(r.slug)) say(`${at}: slug must be lowercase letters, digits and _`);
    else if (ends.has(r.slug)) say(`${at}: named twice`);
    for (const end of ["parentCollection", "childCollection"]) if (!known.has(r[end])) say(`${at}: ${end} is not a collection of the theme or its base`);
    for (const l of ["parentLabel", "childLabel"]) if (!text(r[l])) say(`${at}: ${l} is missing`);
    ends.set(r.slug, r);
  }

  const seen = new Set();
  for (const c of collections) {
    const at = `collection ${String(c.slug).slice(0, 63)}`;
    keys(c, "collection", at);
    if (!isSlug(c.slug) || RESERVED.has(c.slug)) say(`${at}: slug not allowed`);
    if (seen.has(c.slug)) say(`${at}: named twice`);
    seen.add(c.slug);
    const old = inBase.get(c.slug);
    if (c.label === undefined ? !old : !text(c.label)) say(`${at}: label is missing`);
    if (c.labelSingular !== undefined && !text(c.labelSingular)) say(`${at}: labelSingular must be text`);
    if (c.urlPattern !== undefined && !/^\/(?:[\w-]+\/)*\{slug\}\/?$/.test(c.urlPattern)) say(`${at}: urlPattern must look like "/apps/{slug}"`);
    if (c.supports !== undefined && !(Array.isArray(c.supports) && c.supports.every((s) => SUPPORTS.includes(s)))) say(`${at}: supports takes ${SUPPORTS.join(", ")}`);
    const fields = list(c.fields, `${at}: fields`, MAX.fields);
    if (!old && !fields.length) say(`${at}: it has no fields`);
    const names = new Set();
    for (const f of fields) {
      const fat = `${at}, field ${String(f.slug).slice(0, 63)}`;
      keys(f, "field", fat);
      if (!isSlug(f.slug) || RESERVED_FIELDS.has(f.slug)) say(`${fat}: slug not allowed`);
      if (names.has(f.slug)) say(`${fat}: named twice`);
      names.add(f.slug);
      if (!text(f.label)) say(`${fat}: label is missing`);
      if (typeof f.type !== "string" || !Object.hasOwn(COLUMN, f.type) || f.type === "blocks") say(`${fat}: type must be one of ${Object.keys(COLUMN).filter((t) => t !== "blocks").join(", ")}`);
      if (f.validation !== undefined && !isObject(f.validation)) say(`${fat}: validation must be an object`);
      const was = old?.fields?.find((x) => x.slug === f.slug);
      if (was && was.type !== f.type) say(`${fat}: the base has it as ${was.type}`);
      if (f.type !== "reference") continue;
      const r = ends.get(f.validation?.relation);
      if (!r) say(`${fat}: validation.relation must name one of the theme's relations`);
      else if (r.parentCollection !== c.slug && r.childCollection !== c.slug) say(`${fat}: relation ${r.slug} does not join this collection`);
      else if (r.parentCollection === r.childCollection && !["parent", "child"].includes(f.validation.relationSide)) say(`${fat}: relationSide must be "parent" or "child"`);
    }
  }

  const menuNames = new Set();
  for (const m of menus) {
    const at = `menu ${String(m.name).slice(0, 63)}`;
    keys(m, "menu", at);
    if (!/^[a-z][a-z0-9_-]{0,62}$/.test(m.name ?? "") || menuNames.has(m.name)) say(`${at}: name not allowed or named twice`);
    menuNames.add(m.name);
    if (!text(m.label)) say(`${at}: label is missing`);
    for (const i of list(m.items, `${at}: items`, MAX.items)) {
      keys(i, "item", at);
      if (i.type !== "custom" || !text(i.label) || !/^(?:\/(?!\/)|https:\/\/)[^\s"'<>\\]*$/.test(i.url ?? "")) say(`${at}: an item is { "type": "custom", "label": "Apps", "url": "/apps" }`);
      if (i.target !== undefined && !["_blank", "_self"].includes(i.target)) say(`${at}: target must be _blank or _self`);
    }
  }
  const missing = [];
  const content = raw.content ?? {};
  if (!isObject(content)) say("content must be an object: { \"apps\": [ ... ] }");
  else {
    const ids = new Set();
    const wanted = [];
    for (const [slug, entries] of Object.entries(content)) {
      const c = collections.find((x) => x.slug === slug);
      if (!c || inBase.has(slug)) {
        say(`content.${slug.slice(0, 63)}: samples are only for the collections the theme adds`);
        continue;
      }
      const slugs = new Set();
      for (const e of list(entries, `content.${slug}`, MAX.samples)) {
        const at = `content.${slug}, ${String(e.slug).slice(0, 80)}`;
        keys(e, "sample", at);
        if (!text(e.id, 80) || ids.has(e.id)) say(`${at}: id is missing or used twice`);
        ids.add(e.id);
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug ?? "") || e.slug.length > 80 || slugs.has(e.slug)) say(`${at}: slug must be unique lowercase words joined by hyphens`);
        slugs.add(e.slug);
        if (e.status !== undefined && !["published", "draft"].includes(e.status)) say(`${at}: status must be published or draft`);
        if (!isObject(e.data)) {
          say(`${at}: data is missing`);
          continue;
        }
        const fields = Array.isArray(c.fields) ? c.fields.filter(isObject) : [];
        const bad = Object.keys(e.data).filter((k) => !fields.some((f) => f.slug === k));
        if (bad.length) say(`${at}: no such fields: ${bad.join(", ").slice(0, 200)}`);
        for (const f of fields) if (f.required && (e.data[f.slug] ?? "") === "") say(`${at}: ${f.slug} is required`);
        const raw = JSON.stringify(e.data);
        if (raw.includes('"$media"')) say(`${at}: samples hold no images; the theme's pages must look right without one`);
        for (const [, id] of raw.matchAll(/"\$ref:([^"]*)"/g)) wanted.push([at, id]);
      }
    }
    for (const [at, id] of wanted) if (!ids.has(id)) say(`${at}: $ref:${id.slice(0, 80)} names no sample`);
    for (const c of collections) if (!inBase.has(c.slug) && !(Array.isArray(content[c.slug]) && content[c.slug].length)) missing.push(`${THEME_SEED}: collection ${String(c.slug).slice(0, 63)}: add sample entries in content.${String(c.slug).slice(0, 63)}`);
  }
  const forms = list(raw.forms, "forms", MAX.forms);
  const formSlugs = new Set();
  for (const f of forms) {
    const at = `form ${String(f.slug).slice(0, 63)}`;
    keys(f, "form", at);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug ?? "") || f.slug.length > 63 || formSlugs.has(f.slug)) say(`${at}: slug must be unique lowercase words joined by hyphens`);
    formSlugs.add(f.slug);
    if (!text(f.name)) say(`${at}: name is missing`);
    if (f.submitLabel !== undefined && !text(f.submitLabel, 80)) say(`${at}: submitLabel must be text of at most 80 characters`);
    if (f.confirmationMessage !== undefined && !text(f.confirmationMessage, 500)) say(`${at}: confirmationMessage must be text of at most 500 characters`);
    const fields = list(f.fields, `${at}: fields`, MAX.formFields);
    if (!fields.length) say(`${at}: add at least one field`);
    const names = new Set();
    for (const x of fields) {
      const on = `${at}, ${String(x.name).slice(0, 63)}`;
      keys(x, "form field", on);
      if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(x.name ?? "") || names.has(x.name)) say(`${on}: name must be unique, and letters, digits, _ or -`);
      names.add(x.name);
      if (!text(x.label)) say(`${on}: label is missing`);
      if (!FORM_TYPES.includes(x.type)) say(`${on}: type must be one of ${FORM_TYPES.join(", ")}`);
      if (x.required !== undefined && typeof x.required !== "boolean") say(`${on}: required must be true or false`);
      if (x.width !== undefined && !["full", "half"].includes(x.width)) say(`${on}: width must be full or half`);
      for (const k of ["placeholder", "helpText"]) if (x[k] !== undefined && !text(x[k], 300)) say(`${on}: ${k} must be text of at most 300 characters`);
      if (CHOICES.includes(x.type)) {
        const options = list(x.options, `${on}: options`, MAX.options);
        if (!options.length || !options.every((o) => text(o.label) && text(o.value) && Object.keys(o).length === 2)) say(`${on}: options must be a list of { label, value }`);
      } else if (x.options !== undefined) say(`${on}: only ${CHOICES.join(", ")} take options`);
    }
  }
  const seed = { ...(relations.length ? { relations } : {}), ...(collections.length ? { collections } : {}), ...(menus.length ? { menus } : {}), ...(Object.keys(content).length ? { content } : {}), ...(forms.length ? { forms } : {}) };
  if (!problems.length && Buffer.byteLength(JSON.stringify(seed)) > THEME_SEED_MAX) say(`larger than ${THEME_SEED_MAX} bytes`);
  return { seed: problems.length ? null : seed, problems, missing };
}

export function mergeSeed(base, theme) {
  const out = structuredClone(base);
  for (const c of theme.collections ?? []) {
    const old = out.collections.find((x) => x.slug === c.slug);
    if (!old) out.collections.push({ supports: ["drafts", "revisions"], ...structuredClone(c) });
    else {
      const { fields = [], ...rest } = structuredClone(c);
      Object.assign(old, rest, { fields: [...old.fields, ...fields.filter((f) => !old.fields.some((x) => x.slug === f.slug))] });
    }
  }
  if (theme.relations?.length) out.relations = [...(out.relations ?? []), ...structuredClone(theme.relations)];
  for (const m of theme.menus ?? []) {
    const i = (out.menus ?? []).findIndex((x) => x.name === m.name);
    if (i < 0) out.menus = [...(out.menus ?? []), structuredClone(m)];
    else out.menus[i] = { ...out.menus[i], label: m.label, items: structuredClone(m.items ?? []) };
  }
  out.content = structuredClone(theme.content ?? {});
  delete out.bylines;
  for (const t of out.taxonomies ?? []) delete t.terms;
  return out;
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const val = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : q(v));

export function lacksThemeSeed(theme, query) {
  for (const [table, column, names] of [
    ["_emdash_collections", "slug", (theme.collections ?? []).map((c) => c.slug)],
    ["_emdash_relations", "slug", (theme.relations ?? []).map((r) => r.slug)],
    ["_emdash_menus", "name", (theme.menus ?? []).map((m) => m.name)],
  ]) {
    if (!names.length) continue;
    const have = new Set(query(`SELECT DISTINCT ${column} AS n FROM ${table} WHERE ${column} IN (${names.map(q).join(", ")})`).map((r) => r.n));
    if (names.some((n) => !have.has(n))) return true;
  }
  return false;
}

const SAMPLED = "hyphio:theme-samples";
export function samplesWanted(theme, query) {
  const slugs = Object.keys(theme.content ?? {});
  if (!slugs.length) return { add: false, note: null };
  const tables = new Set(query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${slugs.map((s) => q(`ec_${s}`)).join(", ")})`).map((r) => r.name));
  const row = query(`SELECT value FROM options WHERE name = ${q(SAMPLED)}`)[0];
  const sampled = new Set(row ? JSON.parse(row.value) : []);
  let add = false;
  let note = null;
  for (const slug of slugs) {
    const have = tables.has(`ec_${slug}`) ? query(`SELECT slug FROM ec_${slug} WHERE slug IN (${theme.content[slug].map((e) => q(e.slug)).join(", ")}) UNION SELECT slug FROM (SELECT slug FROM ec_${slug} LIMIT 1)`).map((r) => r.slug) : [];
    if (!sampled.has(slug) && !have.length) add = true;
    else if (!theme.content[slug].every((e) => have.includes(e.slug))) note = `- Samples of the theme left out: ${slug} already has its own entries, or its samples were deleted`;
  }
  return note ? { add: false, note: add ? note : null } : { add, note: null };
}

export const lacksSamples = (theme, query) =>
  Object.entries(theme.content ?? {}).some(([slug, entries]) => query(`SELECT COUNT(DISTINCT slug) AS n FROM ec_${slug} WHERE slug IN (${entries.map((e) => q(e.slug)).join(", ")})`)[0].n < entries.length);

export function markSampled(theme, query) {
  const v = q(JSON.stringify(Object.keys(theme.content)));
  query(`INSERT INTO options (name, value) VALUES (${q(SAMPLED)}, ${v}) ON CONFLICT(name) DO UPDATE SET value = excluded.value`);
}

const FORMED = "hyphio:theme-forms";
export function applyThemeForms(theme, query, now = new Date().toISOString()) {
  if (!theme.forms?.length) return [];
  const row = query(`SELECT value FROM options WHERE name = ${q(FORMED)}`)[0];
  const made = new Set(row ? JSON.parse(row.value) : []);
  const wanted = theme.forms.filter((f) => !made.has(f.slug));
  if (!wanted.length) return [];
  const ours = "plugin_id = 'emdash-forms' AND collection = 'forms'";
  const have = new Set(query(`SELECT json_extract(data, '$.slug') AS slug FROM _plugin_storage WHERE ${ours}`).map((r) => r.slug));
  const report = [];
  for (const f of wanted) {
    made.add(f.slug);
    if (have.has(f.slug)) continue;
    const data = {
      name: f.name,
      slug: f.slug,
      pages: [{ fields: f.fields.map((x) => ({ id: ulid(), ...x, required: x.required ?? false, width: x.width ?? "full" })) }],
      settings: {
        confirmationMessage: f.confirmationMessage ?? "Thank you for your submission.",
        notifyEmails: [],
        digestEnabled: false,
        digestHour: 9,
        retentionDays: 0,
        spamProtection: "honeypot",
        submitLabel: f.submitLabel ?? "Submit",
      },
      status: "active",
      submissionCount: 0,
      lastSubmissionAt: null,
      createdAt: now,
      updatedAt: now,
    };
    query(`INSERT INTO _plugin_storage (plugin_id, collection, id, data, created_at, updated_at) VALUES ('emdash-forms', 'forms', ${[ulid(), JSON.stringify(data), now, now].map(q).join(", ")})`);
    report.push(`- Form ${f.slug} of the theme created`);
  }
  query(`INSERT INTO options (name, value) VALUES (${q(FORMED)}, ${q(JSON.stringify([...made]))}) ON CONFLICT(name) DO UPDATE SET value = excluded.value`);
  return report;
}

export async function createUntilThere(apply, lacks, wait, tries = 8) {
  for (let i = 1; ; i++) {
    if (!(await apply())) return false;
    if (!lacks()) return "created";
    if (i >= tries) return "missing";
    await wait(10_000);
  }
}

const KEPT = [
  ["_emdash_menu_items", "menu_id", "_emdash_menus"],
  ["_emdash_widgets", "area_id", "_emdash_widget_areas"],
];
export function keepMenus(query) {
  query(
    KEPT.map(([t, , parent]) => `CREATE TABLE _hyphio_keep${t} AS SELECT * FROM ${t}; CREATE TABLE _hyphio_keep${parent} AS SELECT id FROM ${parent};`).join(" "),
  );
}
export function restoreMenus(query) {
  const have = new Set(query("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '\\_hyphio\\_keep%' ESCAPE '\\'").map((r) => r.name));
  if (!have.size) return false;
  const names = KEPT.flatMap(([t, , parent]) => [`_hyphio_keep${t}`, `_hyphio_keep${parent}`]);
  const whole = names.every((n) => have.has(n));
  query(
    (whole ? KEPT.map(([t, column, parent]) => `DELETE FROM ${t} WHERE ${column} IN (SELECT id FROM _hyphio_keep${parent}); INSERT INTO ${t} SELECT * FROM _hyphio_keep${t};`).join(" ") + " " : "") +
      names.map((n) => `DROP TABLE IF EXISTS ${n};`).join(" "),
  );
  return whole;
}

export function applyThemeSeed(base, theme, query) {
  const report = [];
  const wanted = theme.collections ?? [];
  const slugs = wanted.map((c) => q(c.slug)).join(", ");
  const rows = wanted.length ? query(`SELECT id, slug, label, label_singular, url_pattern FROM _emdash_collections WHERE slug IN (${slugs})`) : [];
  const fields = wanted.length ? query(`SELECT f.slug, f.type, f.sort_order, f.collection_id FROM _emdash_fields f JOIN _emdash_collections c ON c.id = f.collection_id WHERE c.slug IN (${slugs})`) : [];
  for (const c of wanted) {
    const row = rows.find((r) => r.slug === c.slug);
    if (!row) {
      report.push(`- ⚠ Collection ${c.slug} is missing: EmDash did not create it`);
      continue;
    }
    const have = fields.filter((f) => f.collection_id === row.id);
    let sort = Math.max(0, ...have.map((f) => f.sort_order ?? 0));
    let changed = false;
    for (const f of c.fields ?? []) {
      const was = have.find((x) => x.slug === f.slug);
      if (was) {
        if (was.type !== f.type) report.push(`- ⚠ ${c.slug}.${f.slug} is ${was.type}, the theme wants ${f.type}: left as it is`);
        continue;
      }
      let validation = f.validation;
      const relation = f.type === "reference" ? theme.relations.find((r) => r.slug === f.validation.relation) : null;
      if (relation) {
        const side = f.validation.relationSide ?? (relation.parentCollection === c.slug ? "parent" : "child");
        validation = { ...validation, relationSide: side, targetCollection: side === "parent" ? relation.childCollection : relation.parentCollection };
      } else if (!query(`SELECT name FROM pragma_table_info(${q(`ec_${c.slug}`)}) WHERE name = ${q(f.slug)}`).length) {
        query(`ALTER TABLE ec_${c.slug} ADD COLUMN ${f.slug} ${COLUMN[f.type]}`);
      }
      query(
        `INSERT INTO _emdash_fields (id, collection_id, slug, label, type, column_type, required, "unique", default_value, validation, widget, options, sort_order, searchable, indexed, translatable) VALUES (` +
          [ulid(), row.id, f.slug, f.label, f.type, COLUMN[f.type]].map(val).join(", ") +
          `, 0, 0, ${val(f.defaultValue !== undefined ? JSON.stringify(f.defaultValue) : null)}, ${val(validation ? JSON.stringify(validation) : null)}, ${val(f.widget)}, ${val(f.options ? JSON.stringify(f.options) : null)}, ${++sort}, ${f.searchable && !relation ? 1 : 0}, 0, ${f.translatable === false ? 0 : 1})`,
      );
      changed = true;
      report.push(`- Field ${c.slug}.${f.slug} (${f.type}) added`);
    }
    const old = (base.collections ?? []).find((x) => x.slug === c.slug);
    const set = [];
    for (const [key, column] of [["label", "label"], ["labelSingular", "label_singular"], ["urlPattern", "url_pattern"]]) {
      if (old && c[key] !== undefined && c[key] !== row[column] && row[column] === (old[key] ?? null)) set.push(`${column} = ${q(c[key])}`);
    }
    if (set.length) report.push(`- Collection ${c.slug}: ${set.join(", ")}`);
    if (set.length || changed) query(`UPDATE _emdash_collections SET ${[...set, "updated_at = datetime('now')"].join(", ")} WHERE id = ${q(row.id)}`);
  }

  for (const m of theme.menus ?? []) {
    const old = (base.menus ?? []).find((x) => x.name === m.name);
    if (!old || !m.items?.length) continue;
    const urls = (prefix) => old.items.map((i) => (prefix && i.url?.startsWith("/") ? `${prefix}${i.url}` : i.url)).join("\n");
    for (const row of query(`SELECT id, locale FROM _emdash_menus WHERE name = ${q(m.name)}`)) {
      const items = query(`SELECT custom_url AS url FROM _emdash_menu_items WHERE menu_id = ${q(row.id)} ORDER BY sort_order`);
      const now = items.map((i) => i.url).join("\n");
      const slash = (s) => s.replace(/\/$/gm, "");
      const prefix = ["", `/${row.locale}`].find((p) => slash(urls(p)) === slash(now));
      if (prefix === undefined) continue;
      const ids = m.items.map(() => ulid());
      query(
        `DELETE FROM _emdash_menu_items WHERE menu_id = ${q(row.id)}; ` +
          "INSERT INTO _emdash_menu_items (id, menu_id, sort_order, type, custom_url, label, target, locale, translation_group) VALUES " +
          m.items.map((i, n) => `(${[ids[n], row.id, n, "custom", prefix && i.url.startsWith("/") ? `${prefix}${i.url}` : i.url, i.label, i.target ?? null, row.locale, ids[n]].map(val).join(", ")})`).join(", "),
      );
      report.push(`- Menu ${m.name} (${row.locale}) set to the theme's links`);
    }
  }
  return report;
}
