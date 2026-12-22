// NFR14: the English and Bahasa Melayu message files hold the same keys, every
// value is filled in, and each translation uses the same {placeholders} as the
// English. Exits non-zero on any gap, so `npm run build` and CI stop on it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../src/i18n/', import.meta.url));
const read = (lang) => JSON.parse(readFileSync(`${dir}messages.${lang}.json`, 'utf8'));
const en = read('en');
const ms = read('ms');
const holes = (text) =>
  [...text.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',');

const problems = [];
for (const key of Object.keys(en)) if (!(key in ms)) problems.push(`messages.ms.json is missing "${key}"`);
for (const key of Object.keys(ms)) if (!(key in en)) problems.push(`messages.en.json is missing "${key}"`);
for (const [lang, table] of [
  ['en', en],
  ['ms', ms],
]) {
  for (const [key, value] of Object.entries(table)) {
    if (typeof value !== 'string' || value.trim() === '')
      problems.push(`messages.${lang}.json has no text for "${key}"`);
  }
}
for (const key of Object.keys(en)) {
  if (key in ms && typeof ms[key] === 'string' && holes(en[key]) !== holes(ms[key])) {
    problems.push(`"${key}" uses {${holes(en[key])}} in English but {${holes(ms[key])}} in Malay`);
  }
}

if (problems.length) {
  console.error(`Message files out of step (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Message files match: ${Object.keys(en).length} keys in English and Bahasa Melayu.`);
