import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

try {
  const local = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8' }));
  const url = new URL(local.API_URL);
  const key = local.PUBLISHABLE_KEY || local.ANON_KEY;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !key) {
    throw new Error('Expected a local API URL and a publishable key.');
  }
  mkdirSync('public', { recursive: true });
  writeFileSync('public/runtime-config.json', JSON.stringify({ url: url.origin, key }));
} catch (error) {
  console.error('Could not configure the local backend. Start Docker and run npm run backend:start.', error.message);
  process.exitCode = 1;
}
