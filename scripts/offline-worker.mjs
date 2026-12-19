import {createHash} from 'node:crypto';

// The browser checks sw.js itself for changes before it will install a new shell.
// Use the exact release file we serve, including in the static Pages build.
export function offlineWorker(source,releases) {
  const digest=createHash('sha256').update(releases).digest('hex');
  const result=source.replace("const releaseHash = '';", "const releaseHash = '"+digest+"';");
  if (result===source) throw Error('Missing offline release marker');
  const version=Number(String(releases).match(/["']?version["']?\s*:\s*(\d+)/)?.[1]);
  if (!Number.isSafeInteger(version) || version<1) throw Error('Missing application version');
  if (!/const releaseVersion = \d+;/.test(result)) throw Error('Missing offline version marker');
  return result.replace(/const releaseVersion = \d+;/, 'const releaseVersion = '+version+';');
}
