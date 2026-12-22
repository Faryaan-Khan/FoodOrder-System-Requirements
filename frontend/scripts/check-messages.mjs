// NFR14: the English and Bahasa Melayu message files hold the same keys, every
// value is filled in, and each translation uses the same {placeholders} as the
// English. Run directly, it exits non-zero on any gap, so `npm run lint`,
// `npm run build` and CI stop on it (UT-WEB-03).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const holes = (text) =>
  [...text.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',');

/** Every way the two tables are out of step, as plain sentences; empty when they match. */
export function checkMessages(en, ms) {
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
    if (typeof en[key] === 'string' && typeof ms[key] === 'string' && holes(en[key]) !== holes(ms[key])) {
      problems.push(`"${key}" uses {${holes(en[key])}} in English but {${holes(ms[key])}} in Malay`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('../src/i18n/', import.meta.url));
  const read = (lang) => JSON.parse(readFileSync(`${dir}messages.${lang}.json`, 'utf8'));
  const en = read('en');
  const problems = checkMessages(en, read('ms'));
  if (problems.length) {
    console.error(`Message files out of step (${problems.length}):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Message files match: ${Object.keys(en).length} keys in English and Bahasa Melayu.`);
}
