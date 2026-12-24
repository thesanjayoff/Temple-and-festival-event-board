import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../../locales');

const translations = {
  en: JSON.parse(readFileSync(path.join(LOCALES_DIR, 'en.json'), 'utf8')),
  ta: JSON.parse(readFileSync(path.join(LOCALES_DIR, 'ta.json'), 'utf8')),
};

export function normalizeLang(lang) {
  return lang === 'ta' ? 'ta' : 'en';
}

export function t(lang, key, vars = {}) {
  const safeLang = normalizeLang(lang);
  const parts = key.split('.');
  let node = translations[safeLang];
  for (const part of parts) {
    if (node && Object.prototype.hasOwnProperty.call(node, part)) {
      node = node[part];
    } else {
      node = null;
      break;
    }
  }
  if (typeof node !== 'string') {
    let fallback = translations.en;
    for (const part of parts) {
      if (fallback && Object.prototype.hasOwnProperty.call(fallback, part)) {
        fallback = fallback[part];
      } else {
        return key;
      }
    }
    node = typeof fallback === 'string' ? fallback : key;
  }
  return node.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

/**
 * Pick localized text from an object holding `<field>_en` and `<field>_ta`.
 */
export function pickLoc(row, field, lang) {
  if (!row) return '';
  if (normalizeLang(lang) === 'ta') {
    return row[`${field}_ta`] || row[`${field}_en`] || '';
  }
  return row[`${field}_en`] || row[`${field}_ta`] || '';
}

export function getTranslations(lang) {
  return translations[normalizeLang(lang)];
}
