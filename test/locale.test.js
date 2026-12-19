import {test} from 'node:test';
import assert from 'node:assert/strict';
import {languages,normalizeLanguage,resolveLanguage} from '../web/locale.js';
import {translations} from '../web/translations.js';

test('keeps the language menu in order and normalizes full language tags',()=>{
  assert.deepEqual(languages.map(([code])=>code),['ja','zh','zh-TW','en','ko']);
  assert.equal(normalizeLanguage(' zh-Hant '),'zh-TW');
  assert.equal(normalizeLanguage('ZH-tw'),'zh-TW');
  assert.equal(normalizeLanguage('ko-KR'),'ko');
  assert.equal(normalizeLanguage('zh-CN'),'zh');
  assert.equal(normalizeLanguage('unsupported'),undefined);
});

test('keeps each message and its placeholders available in all five languages', () => {
  const placeholders = value => (value.match(/\{\w+\}/g) || []).sort();
  for (const [key, labels] of Object.entries(translations)) {
    assert.equal(labels.length, languages.length, key);
    for (const label of labels) {
      assert.equal(typeof label, 'string', key);
      assert.deepEqual(placeholders(label), placeholders(key), key);
    }
  }
});

test('resolves links, saved preferences, and browser languages in order', () => {
  assert.equal(resolveLanguage('en-GB', 'ko', ['ja-JP']), 'en');
  assert.equal(resolveLanguage(undefined, 'ko', ['ja-JP']), 'ko');
  assert.equal(resolveLanguage(undefined, undefined, ['fr', 'zh-HK']), 'zh-TW');
  assert.equal(resolveLanguage(undefined, undefined, ['zh-Hans-HK']), 'zh');
  assert.equal(resolveLanguage(undefined, undefined, ['ja-JP']), 'ja');
  assert.equal(resolveLanguage(undefined, undefined, ['fr-FR']), 'ja');
  assert.equal(resolveLanguage(undefined, undefined, []), 'ja');
});

test('resolves legacy quota messages in the selected language', async () => {
  const {matchesTranslation, localizedError, t} = await import('../web/locale.js');
  const key = 'Live searches are paused because the site has run out of X API credits or usage allowance.';
  const previous = translations[key][1];
  assert.ok(matchesTranslation(previous, key));
  assert.equal(localizedError(previous), t(key));
});

test('keeps model branding out of app copy in all languages and release notes', async () => {
  const {releases}=await import('../web/releases.js');
  for (const [key, labels] of Object.entries(translations)) {
    for (const text of [key,...labels]) assert.doesNotMatch(text,/gpt/i);
  }
  for (const release of releases) {
    for (const note of release.notes) assert.doesNotMatch(note,/gpt/i);
  }
});
