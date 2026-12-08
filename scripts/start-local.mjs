import { spawnSync } from 'node:child_process';

const network = 'smart-task-manager-local';
const bindOption = 'com.docker.network.bridge.host_binding_ipv4';
const tool = process.platform === 'win32' ? 'supabase.cmd' : 'supabase';

function run(program, args, options = {}) {
  const result = spawnSync(program, args, options);
  if (result.error) throw result.error;
  return result;
}

try {
  if (run('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
    throw new Error('Start a Docker-compatible daemon, then run npm run backend:start again.');
  }

  function binding() {
    return run('docker', ['network', 'inspect', '--format', `{{ index .Options "${bindOption}" }}`, network], {
      encoding: 'utf8',
    });
  }

  if (binding().status !== 0) {
    const created = run('docker', ['network', 'create', '-o', bindOption + '=127.0.0.1', network], {
      stdio: 'inherit',
    });
    if (created.status !== 0 && binding().status !== 0) throw new Error('Could not create the local Docker network.');
  }
  if (binding().stdout.trim() !== '127.0.0.1') {
    throw new Error('The Smart Task Manager Docker network must bind published ports to 127.0.0.1.');
  }

  const result = run(tool, ['start', '--network-id', network, '--exclude',
    'gotrue,realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1' },
  });
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
