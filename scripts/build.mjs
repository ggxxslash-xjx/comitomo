// Bundle the Worker and browser assets using only the Node.js standard library.
import {offlineWorker} from './offline-worker.mjs';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const mimeTypes = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
};
const readSource = path => readFile(new URL(path, root), 'utf8');

// Worker modules currently import named bindings. Keep browser-only exports
// scoped to their own module when sharing front-end logic with the Worker.
const namedImport = /^import\s+(\{[^}]*\})\s+from\s+['"]([^'"]+)['"];[ \t]*$/gm;
function withoutModuleSyntax(source) {
  return source.replace(namedImport, '').replace(/^export /gm, '');
}

function sharedRuntime(path, source, imports, prelude = '') {
  const bindings = imports.get('../web/' + path);
  if (!bindings) throw new Error('Missing Worker import for ' + path);
  return `const ${bindings} = (() => {
    ${prelude}
    ${withoutModuleSyntax(source)}
    return ${bindings};
  })();`;
}

const assets = {};
for (const filename of (await readdir(new URL('web/', root))).sort()) {
  const type = mimeTypes[filename.split('.').pop()];
  if (!type) continue;
  const path = filename === 'index.html' ? '/' : '/' + filename;
  const encoding = type === 'image/png' ? 'base64' : 'utf8';
  assets[path] = [type, await readFile(new URL('web/' + filename, root), encoding)];
}

assets['/sw.js'][1]=offlineWorker(assets['/sw.js'][1],assets['/releases.js'][1]);

const [
  deployment, gallery, venueIds, events, dayPlans, core, email, announcements, prompts, api, entry,
] = await Promise.all([
  'web/deployment.js', 'web/c108-samples.js', 'web/venue-ids.js', 'web/events.js', 'web/day-plans.js',
  'web/core.js', 'worker/email-auth.js', 'worker/announcements.js',
  'worker/x-prompts.js', 'worker/api.js', 'worker/index.js',
].map(readSource));

const imports = new Map(Array.from(api.matchAll(namedImport), ([, bindings, path]) => [path, bindings]));
const bundle = [
  withoutModuleSyntax(deployment),
  withoutModuleSyntax(gallery),
  withoutModuleSyntax(venueIds),
  withoutModuleSyntax(events),
  sharedRuntime('day-plans.js', dayPlans, imports),
  sharedRuntime('core.js', core, imports, 'const t = value => value;'),
  ...[email, announcements, prompts, api].map(withoutModuleSyntax),
  'const assets = ' + JSON.stringify(assets) + ';',
  entry.replace(namedImport, ''),
].join('\n');
await Promise.all(['server/', '.openai/'].map(path => mkdir(new URL(path, dist), { recursive: true })));
await writeFile(new URL('server/index.js', dist), bundle);

const hostingOutput = new URL('.openai/hosting.json', dist);
try {
  await copyFile(new URL('.openai/hosting.json', root), hostingOutput);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  await writeFile(hostingOutput, JSON.stringify({ d1: 'DB', r2: 'BUCKET' }, null, 2) + '\n');
}
