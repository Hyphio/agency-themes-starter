import { randomBytes } from "node:crypto";

export const COLUMN = {
  string: "TEXT",
  text: "TEXT",
  number: "REAL",
  integer: "INTEGER",
  boolean: "INTEGER",
  datetime: "TEXT",
  select: "TEXT",
  multiSelect: "JSON",
  portableText: "JSON",
  image: "TEXT",
  file: "TEXT",
  reference: "TEXT",
  json: "JSON",
  slug: "TEXT",
  url: "TEXT",
  repeater: "JSON",
  blocks: "JSON",
};
const MAX_BLOCKS_ITEMS = 100;
const SAFE = /^[a-z][a-z0-9_]*$/;

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const val = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : q(v));

export function ulid() {
  const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let t = Date.now();
  let time = "";
  for (let i = 0; i < 10; i++, t = Math.floor(t / 32)) time = A[t % 32] + time;
  return time + Array.from(randomBytes(16), (b) => A[b % 32]).join("");
}

const key = () => randomBytes(6).toString("hex");

function parse(raw) {
  if (raw == null) return null;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function blocksValidation(seedValidation) {
  const v = seedValidation ?? {};
  return {
    allowedTypes: [...(v.allowedTypes ?? [])],
    retiredTypes: [],
    minItems: 0,
    maxItems: Math.min(v.maxItems ?? MAX_BLOCKS_ITEMS, MAX_BLOCKS_ITEMS),
  };
}

export function textBlock(allowedTypes, blockTypes) {
  for (const slug of allowedTypes ?? []) {
    const bt = (blockTypes ?? []).find((b) => b.slug === slug);
    const fields = bt?.versions?.find((v) => v.version === bt.currentVersion)?.fields ?? [];
    const pt = fields.filter((f) => f.type === "portableText");
    if (pt.length !== 1) continue;
    if (fields.some((f) => f.required && f.type !== "portableText")) continue;
    return { type: slug, field: pt[0].slug, version: bt.currentVersion };
  }
  return null;
}

const isBlocks = (value, types) => Array.isArray(value) && value.every((b) => b && typeof b === "object" && types.includes(b._type) && "_version" in b);

export function wrapInBlock(value, block, allowedTypes) {
  if (value == null) return [];
  if (!Array.isArray(value)) return [];
  if (value.length === 0) return [];
  if (isBlocks(value, allowedTypes)) return value;
  return [{ _type: block.type, _version: block.version, _key: key(), [block.field]: value }];
}

const textBlockPt = (text, style = "normal") => ({ _type: "block", _key: key(), style, markDefs: [], children: [{ _type: "span", _key: key(), text, marks: [] }] });

const isPortableText = (value) => Array.isArray(value) && value.every((b) => b && typeof b === "object" && typeof b._type === "string" && !("_version" in b));

export function flattenBlocks(value) {
  if (!Array.isArray(value) || value.length === 0) return value == null ? null : [];
  if (isPortableText(value)) return value;
  const out = [];
  for (const block of value) {
    if (!block || typeof block !== "object") continue;
    for (const [name, v] of Object.entries(block)) {
      if (name.startsWith("_") || /(_url|_id|url|href|anchor|icon|variant|style|layout)$/.test(name)) continue;
      if (typeof v === "string" && v.trim()) {
        const heading = /^(headline|heading|title)$/.test(name);
        for (const line of v.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)) out.push(textBlockPt(line, heading ? "h2" : "normal"));
      } else if (isPortableText(v)) out.push(...v);
    }
  }
  return out;
}

export function planFields(seedCollections, fields) {
  const plan = [];
  for (const c of seedCollections ?? []) {
    const have = fields.filter((f) => f.collection === c.slug);
    if (have.length === 0) continue; // a new collection: the seed created it as the template wants
    const p = { collection: c.slug, add: [], toBlocks: [], toText: [], other: [] };
    for (const f of c.fields ?? []) {
      const row = have.find((h) => h.slug === f.slug);
      if (!row) p.add.push(f);
      else if (row.type === f.type) continue;
      else if (row.type === "portableText" && f.type === "blocks") p.toBlocks.push({ row, seed: f });
      else if (row.type === "blocks" && f.type === "portableText") p.toText.push({ row, seed: f });
      else p.other.push({ slug: f.slug, have: row.type, want: f.type });
    }
    if (p.add.length || p.toBlocks.length || p.toText.length || p.other.length) plan.push(p);
  }
  return plan;
}

const PAGE = 200;
export const FIELDS_SQL = "SELECT f.id, f.slug, f.type, f.collection_id, f.sort_order, c.slug AS collection FROM _emdash_fields f JOIN _emdash_collections c ON c.id = f.collection_id";
const BATCH_BYTES = 80_000; // D1 takes 100 KB per statement

function* pages(select, where, each, size) {
  let after = null;
  for (;;) {
    const found = yield [`${select}${where(after == null ? "" : `id > ${q(after)}`)} ORDER BY id LIMIT ${size}`];
    for (const r of found) yield* each(r);
    if (found.length < size) return;
    after = found[found.length - 1].id;
  }
}

function updates(table, column) {
  let cases = [];
  let ids = [];
  let size = 0;
  const flush = function* () {
    if (ids.length) {
      const value = `CASE id ${cases.join(" ")} END`;
      const where = `id IN (${ids.join(", ")})`;
      yield [`UPDATE ${table} SET ${column} = ${value} WHERE ${where}`, undefined, { table, column, where, value }];
    }
    [cases, ids, size] = [[], [], 0];
  };
  const add = function* (id, raw) {
    const one = `WHEN ${q(id)} THEN ${val(raw)}`;
    const bytes = Buffer.byteLength(one) + Buffer.byteLength(q(id)) + 3;
    if (bytes > BATCH_BYTES) {
      yield [`UPDATE ${table} SET ${column} = ?1 WHERE id = ?2`, [raw, id], { table, column, where: "id = ?2", value: "?1" }];
      return;
    }
    if (size + bytes > BATCH_BYTES) yield* flush();
    cases.push(one);
    ids.push(q(id));
    size += bytes;
  };
  return { add, flush };
}

function* rewrite(collection, field, convert, pageSize) {
  let rows = 0;
  const content = updates(`ec_${collection}`, field);
  yield* pages(`SELECT id, ${field} AS v FROM ec_${collection}`, (after) => (after ? ` WHERE ${after}` : ""), function* (r) {
    const before = parse(r.v);
    const after = convert(before);
    if (JSON.stringify(after) === JSON.stringify(before)) return;
    yield* content.add(r.id, after == null ? null : JSON.stringify(after));
    rows++;
  }, pageSize);
  yield* content.flush();
  let revisions = 0;
  const saved = updates("revisions", "data");
  yield* pages("SELECT id, data FROM revisions", (after) => ` WHERE collection = ${q(collection)}${after ? ` AND ${after}` : ""}`, function* (r) {
    const data = parse(r.data);
    if (!data || typeof data !== "object" || !(field in data)) return;
    const after = convert(data[field]);
    if (JSON.stringify(after) === JSON.stringify(data[field])) return;
    data[field] = after;
    yield* saved.add(r.id, JSON.stringify(data));
    revisions++;
  }, 20);
  yield* saved.flush();
  return { rows, revisions };
}

export function runSync(steps, query) {
  let r = steps.next();
  while (!r.done) r = steps.next(query(...r.value));
  return r.value;
}

export async function runSteps(steps, query) {
  let r = steps.next();
  while (!r.done) r = steps.next(await query(...r.value));
  return r.value;
}

export const reconcileFields = (seed, query) => runSync(fieldSteps(seed), query);

export const reconcilePatterns = (seed, query) => runSync(patternSteps(seed), query);

export function* patternSteps(seed) {
  const patterns = (seed.collections ?? []).filter((c) => c.slug && typeof c.urlPattern === "string");
  if (!patterns.length) return null;
  const stale = yield [`SELECT slug, url_pattern FROM _emdash_collections WHERE ${patterns.map((c) => `(slug = ${q(c.slug)} AND url_pattern IS NOT ${q(c.urlPattern)})`).join(" OR ")}`];
  if (!stale.length) return null;
  const want = new Map(patterns.map((c) => [c.slug, c.urlPattern]));
  yield [stale.map((r) => `UPDATE _emdash_collections SET url_pattern = ${q(want.get(r.slug))}, updated_at = datetime('now') WHERE slug = ${q(r.slug)};`).join(" ")];
  return `- URL patterns set to the template's: ${stale.map((r) => `${r.slug} ${r.url_pattern ?? "(none)"} → ${want.get(r.slug)}`).join(", ")}`;
}

export function* fieldSteps(seed, pageSize = PAGE) {
  const fields = yield [FIELDS_SQL];
  const plan = planFields(seed.collections, fields);
  if (plan.length === 0) return [];
  const known = new Map((yield ["SELECT slug, current_version FROM _emdash_block_types"]).map((r) => [r.slug, r.current_version]));
  const report = [];
  for (const p of plan) {
    if (!SAFE.test(p.collection)) continue;
    const collectionId = fields.find((f) => f.collection === p.collection).collection_id;
    let sort = Math.max(0, ...fields.filter((f) => f.collection === p.collection).map((f) => f.sort_order ?? 0));
    for (const f of p.add) {
      if (!SAFE.test(f.slug) || !COLUMN[f.type]) continue;
      if (f.type === "blocks" && !(f.validation?.allowedTypes ?? []).every((t) => known.has(t))) {
        report.push(`- ⚠ ${p.collection}.${f.slug} not added: its block types are missing`);
        continue;
      }
      const blocks = f.type === "blocks";
      const validation = blocks ? blocksValidation(f.validation) : f.validation;
      const there = yield [`SELECT name FROM pragma_table_info(${q(`ec_${p.collection}`)}) WHERE name = ${q(f.slug)}`];
      if (!there.length) yield [`ALTER TABLE ec_${p.collection} ADD COLUMN ${f.slug} ${COLUMN[f.type]}${blocks ? " NOT NULL DEFAULT '[]'" : ""}`];
      yield [
        `INSERT INTO _emdash_fields (id, collection_id, slug, label, type, column_type, required, "unique", default_value, validation, widget, options, sort_order, searchable, indexed, translatable) VALUES (` +
          [ulid(), collectionId, f.slug, f.label ?? f.slug, f.type, COLUMN[f.type]].map(val).join(", ") +
          `, 0, 0, ${val(!blocks && f.defaultValue !== undefined ? JSON.stringify(f.defaultValue) : null)}, ${val(validation ? JSON.stringify(validation) : null)}, ${val(blocks ? null : f.widget)}, ${val(!blocks && f.options ? JSON.stringify(f.options) : null)}, ${++sort}, ${!blocks && f.searchable ? 1 : 0}, 0, ${f.translatable === false ? 0 : 1})`,
      ];
      report.push(`- Field ${p.collection}.${f.slug} (${f.type}) added`);
    }
    for (const { row, seed: f } of p.toBlocks) {
      if (!SAFE.test(f.slug)) continue;
      const allowed = f.validation?.allowedTypes ?? [];
      const missing = allowed.filter((t) => !known.has(t));
      const block = textBlock(allowed, seed.blockTypes);
      if (missing.length || !block) {
        report.push(`- ⚠ ${p.collection}.${f.slug} left as portableText: ${missing.length ? `block types missing (${missing.join(", ")})` : "no text block to hold the content"}`);
        continue;
      }
      block.version = known.get(block.type) ?? block.version;
      const n = yield* rewrite(p.collection, f.slug, (v) => wrapInBlock(v, block, allowed), pageSize);
      yield [`UPDATE ec_${p.collection} SET ${f.slug} = '[]' WHERE ${f.slug} IS NULL`, undefined, { table: `ec_${p.collection}`, column: f.slug, where: `${f.slug} IS NULL`, value: "'[]'" }];
      yield [
        `UPDATE _emdash_fields SET type = 'blocks', column_type = 'JSON', required = 0, "unique" = 0, searchable = 0, indexed = 0, widget = NULL, options = NULL, validation = ${q(JSON.stringify(blocksValidation(f.validation)))} WHERE id = ${q(row.id)}`,
      ];
      report.push(`- ${p.collection}.${f.slug} portableText → blocks: ${n.rows} entries and ${n.revisions} revisions wrapped in ${block.type}`);
    }
    for (const { row, seed: f } of p.toText) {
      if (!SAFE.test(f.slug)) continue;
      const n = yield* rewrite(p.collection, f.slug, flattenBlocks, pageSize);
      yield [`UPDATE _emdash_fields SET type = 'portableText', column_type = 'JSON', validation = NULL, widget = NULL, options = NULL WHERE id = ${q(row.id)}`];
      report.push(`- ${p.collection}.${f.slug} blocks → portableText: ${n.rows} entries and ${n.revisions} revisions flattened to text`);
    }
    for (const o of p.other) report.push(`- ⚠ ${p.collection}.${o.slug} is ${o.have}, the template wants ${o.want}: left as it is`);
    yield [`UPDATE _emdash_collections SET updated_at = datetime('now') WHERE id = ${q(collectionId)}`];
  }
  return report;
}
