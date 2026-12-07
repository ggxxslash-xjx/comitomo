// Each run uses a new local database and an ephemeral HTTP port.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const root = new URL('../', import.meta.url);
const dataDirectory = await mkdtemp(join(tmpdir(), 'comitomo-browser-suite-'));
const environment = {
  ...process.env,
  COMIKE_DATA_DIR: dataDirectory,
  COMIKE_HOST: '127.0.0.1',
  COMIKE_PORT: '0',
};

for (const key of [
  'COMIKE_TEST_ORIGIN', 'REPLAY_ENGINE', 'X_BEARER_TOKEN', 'OPENAI_API_KEY',
  'BREVO_API_KEY', 'COMITOMO_EMAIL_FROM', 'COMITOMO_EMAIL_OTP_SECRET',
  'COMITOMO_LEGACY_OWNER_EMAIL',
]) {
  delete environment[key];
}

function runNode(script, stdio) {
  return spawn(process.execPath, [script], { cwd: root, env: environment, stdio });
}

const server = runNode('scripts/dev.mjs', ['ignore', 'pipe', 'inherit']);
const serverExit = once(server, 'exit');
const failures = [];
try {
  const lines = createInterface({ input: server.stdout });
  for await (const line of lines) {
    const match = line.match(/^Local http:\/\/127\.0\.0\.1:(\d+)$/);
    if (match) {
      environment.COMIKE_PORT = match[1];
      break;
    }
  }
  if (environment.COMIKE_PORT === '0') throw new Error('Test web server did not start');

  const scripts = await readdir(new URL('scripts/', root));
  for (const script of scripts.filter(name => /^check-.*\.mjs$/.test(name)).sort()) {
    const child = runNode('scripts/' + script, 'inherit');
    const [code] = await once(child, 'exit');
    console.log(script, code === 0 ? 'PASS' : 'FAIL');
    if (code !== 0) failures.push(script);
  }
} finally {
  server.kill();
  await serverExit;
  await rm(dataDirectory, { recursive: true, force: true });
}
if (failures.length) throw new Error('Failed browser suites: ' + failures.join(', '));
