// Package only the browser assets needed by the public, backend-free demo.
import {offlineWorker} from './offline-worker.mjs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('web/', root);
const output = new URL('dist/demo/', root);
const assets = [
  'app.js', 'group-chat.js', 'app.webmanifest', 'artwork.js', 'backup.js', 'core.js', 'day-export.js',
  'day-plans.js', 'events.js', 'locale.js', 'outings.js', 'passages.js', 'passage-map.js', 'profile-storage.js',
  'releases.js', 'screen-fit.js', 'style.css', 'support.js',
  'translations.js', 'venue-ids.js', 'venue-view.js', 'venue.js', 'zip.js',
  'demo-group.js', 'provider-keys.js', 'c109-corporate.js',
  ...['c108', 'c109'].flatMap(event => [
    event + '-data.js', ...['east', 'east7', 'south', 'west'].map(region => event + '-' + region + '.svg'),
  ]),
  ...[64, 180, 192, 512].map(size => 'hinata-' + size + '.png'),
];
const index = await readFile(new URL('index.html', source), 'utf8');
const worker = offlineWorker(await readFile(new URL('sw.js',source),'utf8'),await readFile(new URL('releases.js',source)));
const artwork = ['demo-covers.webp', 'demo-prints.webp', 'demo-postcards.webp'];
const demoWorker = worker.replace("'/app.webmanifest'", ["'/app.webmanifest'", ...artwork.map(name=>"'/" + name + "'")].join(', '));
if (demoWorker===worker) throw new Error('Could not add demo artwork to the offline cache');
const demoIndex = index.replace('<html ', '<html data-local-demo ');
if (demoIndex === index) throw new Error('Could not enable local demo mode in index.html');

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await Promise.all([
  ...assets.map(name => copyFile(new URL(name, source), new URL(name, output))),
  ...artwork.map(name=>copyFile(new URL('docs/images/'+name,root),new URL(name,output))),
  // The public demo ships only fictional data, even from a customized checkout.
  writeFile(new URL('c108-samples.js',output),'export const c108Samples = [];\nexport const c108Artwork = {};\n'),
  writeFile(new URL('deployment.js',output),'export const extraEntryTickets = {};\n'),
  writeFile(new URL('sw.js',output),demoWorker),
  copyFile(new URL('LICENSE', root), new URL('LICENSE', output)),
  writeFile(new URL('index.html', output), demoIndex),
  writeFile(new URL('.nojekyll', output), ''),
]);
console.log('Static demo built in dist/demo/');
