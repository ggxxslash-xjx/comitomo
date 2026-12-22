import {translations} from './translations.js';

export const languages = [
  ['ja', '日本語'],
  ['zh', '简体中文'],
  ['zh-TW', '繁體中文'],
  ['en', 'English'],
  ['ko', '한국어']
];
const key = 'comitomo-ui-language';

export function normalizeLanguage(value) {
  if (typeof value !== 'string' || !value.trim()) return;
  try {
    const tag = new Intl.Locale(value.trim());
    if (tag.language === 'zh') {
      return tag.maximize().script === 'Hant' ? 'zh-TW' : 'zh';
    }
    return languages.find(([code]) => code === tag.language)?.[0];
  } catch {
    return undefined;
  }
}

export function resolveLanguage(requested, saved, preferred = []) {
  return normalizeLanguage(requested) || normalizeLanguage(saved) ||
    preferred.map(normalizeLanguage).find(Boolean) || 'ja';
}

function selectedLanguage() {
  const query = new URLSearchParams(globalThis.location?.search).get('lang');
  let saved;
  try { saved = globalThis.localStorage?.getItem(key); } catch { /* Storage may be disabled. */ }
  const browser = globalThis.navigator;
  return resolveLanguage(query, saved, browser?.languages?.length ? browser.languages : [browser?.language]);
}
export const locale = selectedLanguage();
export const languageTag = locale === 'zh' ? 'zh-CN' : locale;
const languageIndex = languages.findIndex(([code]) => code === locale);

// Versions before English message keys stored Simplified Chinese notices in
// backups and browser storage. Aliases also support older worker responses.
const previousKeys = new Map(Object.entries(translations).map(([key, labels]) => [labels[1], key]));

function messageKey(text) {
  return Object.hasOwn(translations, text) ? text : previousKeys.get(text);
}

export function rememberLanguage(value) {
  const code = normalizeLanguage(value);
  if (code) {
    try { localStorage.setItem(key, code); } catch { /* Storage may be disabled. */ }
  }
}

export function t(text, values) {
  let message = translations[messageKey(text)]?.[languageIndex] ?? text;
  if (typeof message==='string' && /openai|gpt/i.test(message)) {
    message=message.replace(/openai|gpt/gi,translations['Scan API'][languageIndex]);
  }
  if (!values || typeof values !== 'object') return message;
  return message.replace(/\{(\w+)\}/g, (placeholder, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder);
}

export function matchesTranslation(value, source) {
  return value === source || translations[messageKey(source)]?.includes(value) === true;
}

export function localizedError(message) {
  if (!message) return message;
  const quota = message.match(/^(.*?)\s*[(（]([a-z_]+)[)）]$/);
  if (quota) return t(quota[1]) + ' (' + quota[2] + ')';

  const upstream = message.match(/^(.+?) (\d{3})(.+)$/);
  if (upstream && ['OpenAI returned', 'X API returned'].some(prefix => matchesTranslation(upstream[1], prefix))) {
    return t(upstream[1]) + ' ' + upstream[2] + t(upstream[3]);
  }
  return t(message);
}
