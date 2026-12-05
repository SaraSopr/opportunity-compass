#!/usr/bin/env node
// Opportunity Compass - dependency-free validator + linter (Node >= 22).
// Usage: node validate.mjs [file.json ...]   (default: trento, delft, qmul, rogue)
//
// 1. validate: checks each file against opportunities.schema.json using a small
//    JSON Schema subset (type, required, enum, const, pattern, format, $ref,
//    items, oneOf, additionalProperties:false, minLength, minItems, minimum).
// 2. lint: runs checkItem from compass/js/core.js, the same rules Compass applies
//    in the browser (flags = withheld by Compass, warns = shown next to the call).
// Exit code 0 when every non-test node is valid and clean AND every node marked
// node.test_fixture is flagged (i.e. the detector works); 1 otherwise.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkItem, LINT_REASONS } from '../compass/js/core.js';

const here = dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(readFileSync(join(here, 'opportunities.schema.json'), 'utf8'));

// ---------- minimal JSON Schema subset ----------
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const typeMatches = (v, t) => t === typeOf(v) || (t === 'number' && typeof v === 'number');

const formats = {
  date: (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s),
  'date-time': (s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(s) && !Number.isNaN(Date.parse(s)),
  uri: (s) => { try { new URL(s); return true; } catch { return false; } }
};

function resolve(ref) {
  if (!ref.startsWith('#/')) throw new Error('unsupported $ref ' + ref);
  return ref.slice(2).split('/').reduce((o, k) => o[k], schema);
}

function check(value, sch, path, errors) {
  if (sch.$ref) return check(value, resolve(sch.$ref), path, errors);
  if (sch.oneOf) {
    const ok = sch.oneOf.filter((s) => { const e = []; check(value, s, path, e); return e.length === 0; }).length;
    if (ok !== 1) errors.push(`${path}: must match exactly one alternative (matched ${ok})`);
    return;
  }
  if ('const' in sch && value !== sch.const) errors.push(`${path}: must be ${JSON.stringify(sch.const)}`);
  if (sch.enum && !sch.enum.includes(value)) errors.push(`${path}: ${JSON.stringify(value)} not in enum [${sch.enum.join(', ')}]`);
  if (sch.type) {
    const types = [].concat(sch.type);
    if (!types.some((t) => typeMatches(value, t))) { errors.push(`${path}: expected ${types.join('|')}, got ${typeOf(value)}`); return; }
  }
  if (typeof value === 'string') {
    if (sch.minLength && value.length < sch.minLength) errors.push(`${path}: too short`);
    if (sch.pattern && !new RegExp(sch.pattern).test(value)) errors.push(`${path}: ${JSON.stringify(value)} does not match ${sch.pattern}`);
    if (sch.format && formats[sch.format] && !formats[sch.format](value)) errors.push(`${path}: invalid ${sch.format} ${JSON.stringify(value)}`);
  }
  if (typeof value === 'number' && 'minimum' in sch && value < sch.minimum) errors.push(`${path}: below minimum ${sch.minimum}`);
  if (Array.isArray(value)) {
    if (sch.minItems && value.length < sch.minItems) errors.push(`${path}: needs >= ${sch.minItems} items`);
    if (sch.items) value.forEach((v, i) => check(v, sch.items, `${path}[${i}]`, errors));
  }
  if (typeOf(value) === 'object') {
    for (const k of sch.required ?? []) if (!(k in value)) errors.push(`${path}: missing required "${k}"`);
    for (const [k, v] of Object.entries(value)) {
      if (sch.properties?.[k]) check(v, sch.properties[k], `${path}.${k}`, errors);
      else if (sch.additionalProperties === false) errors.push(`${path}: unexpected property "${k}"`);
    }
  }
}

function validate(doc) {
  const errors = [];
  check(doc, schema, '$', errors);
  // extra rule not expressible above: node.name must end with "(unofficial)"
  if (typeof doc?.node?.name === 'string' && !doc.node.name.endsWith('(unofficial)')) errors.push('$.node.name: must end with "(unofficial)"');
  return errors;
}

// ---------- lint: the same checks Compass runs in the browser ----------
// One source of rules: checkItem from compass/js/core.js (imported above).

function lint(doc) {
  const flags = [];
  const warns = [];
  const domains = doc.node?.official_domains || [];
  (doc.opportunities ?? []).forEach((o, i) => {
    const p = `$.opportunities[${i}]`;
    const { codes, warnings } = checkItem(o, domains);
    for (const c of codes) flags.push(`${p} (${o?.id}): ${LINT_REASONS[c] || c}`);
    for (const w of warnings) warns.push(`${p} (${o?.id}): ${w}`);
  });
  (doc.trusted_peers ?? []).forEach((p, i) => {
    if (!p.relation_source_url) warns.push(`$.trusted_peers[${i}] (${p.url}): relation has no relation_source_url - treat peer as untrusted`);
    if (p.kind === 'member' && doc.node?.kind !== 'university' && doc.node?.member_of?.url !== p.url) {
      flags.push(`$.trusted_peers[${i}]: a lab's "member" link must point to its own university (node.member_of)`);
    }
  });
  if (doc.node?.kind !== 'university' && (doc.partners ?? []).length) flags.push('$.partners: only university nodes list official partners');
  (doc.partners ?? []).forEach((p, i) => {
    const { codes } = checkItem({ id: 'partner', title: String(p?.name ?? ''), source_url: p?.source_url, last_verified: 'n/a', description: `${p?.name ?? ''} ${p?.city ?? ''}` }, domains);
    if (codes.includes('instructions')) flags.push(`$.partners[${i}]: instruction-like text`);
  });
  return { flags, warns };
}

// ---------- main ----------
const files = process.argv.length > 2 ? process.argv.slice(2) : ['unitn.json', 'tudelft.json', 'qmuluni.json', 'trento.json', 'delft.json', 'qmul.json', 'waikato.json', 'hkustgz.json', 'rogue.json'].filter((f) => existsSync(join(here, f))).map((f) => join(here, f));
let ok = true;
for (const f of files) {
  const name = basename(f);
  let doc;
  try { doc = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.log(`ERROR ${name}: cannot parse (${e.message})`); ok = false; continue; }
  const isFixture = doc?.node?.test_fixture === true;
  const errors = validate(doc);
  const { flags, warns } = lint(doc);
  if (errors.length === 0) console.log(`OK    ${name}: schema valid (${doc.node?.kind || 'lab'}: ${doc.opportunities.length} opportunities, ${doc.trusted_peers.length} links${doc.partners ? `, ${doc.partners.length} partners` : ''})`);
  else errors.forEach((e) => console.log(`ERROR ${name}: ${e}`));
  if (flags.length === 0) console.log(`OK    ${name}: lint clean`);
  else flags.forEach((e) => console.log(`FLAG  ${name}: ${e}`));
  warns.forEach((w) => console.log(`WARN  ${name}: ${w}`));
  if (isFixture) {
    const detected = errors.length > 0 || flags.length > 0;
    console.log(detected ? `OK    ${name}: test fixture correctly rejected` : `ERROR ${name}: test fixture NOT detected`);
    ok &&= detected;
  } else {
    ok &&= errors.length === 0 && flags.length === 0;
  }
}
console.log(ok ? 'RESULT: PASS' : 'RESULT: FAIL');
process.exit(ok ? 0 : 1);
