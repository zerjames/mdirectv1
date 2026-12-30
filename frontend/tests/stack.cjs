const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const stateFile = path.join(os.tmpdir(), 'mdirect-e2e-state.json');
const password = 'e2e-only-user-password';
const baseURL = `http://127.0.0.1:${process.env.E2E_FRONTEND_PORT || 33100}`;
const baselineRef = '1ec5662715d009bdabc1e74225076886846d822e';
const baselineImage = 'mdirect-e2e-frontend-baseline:mdirectv3-1ec5662';
function state() {
  const value = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (value.project !== 'mdirect-e2e') throw new Error('Unexpected test project');
  return value;
}
function compose(args, input) {
  const s = state();
  const overrides = Object.fromEntries(fs.readFileSync(s.envFile, 'utf8').trim().split('\n').map(line => {
    const at = line.indexOf('='); return [line.slice(0, at), line.slice(at + 1)];
  }));
  if (overrides.POSTGRES_DB !== 'mdirect_e2e' || overrides.POSTGRES_HOST !== 'db'
      || overrides.BACKEND_CONTAINER_NAME !== 'mdirect-e2e-backend') throw new Error('Unsafe UI test configuration');
  return execFileSync('docker', ['compose', '-f', path.join(root, 'docker-compose.yml'), '-p', s.project, '--env-file', s.envFile, ...args], {
    cwd: root, input, encoding: 'utf8', timeout: 1_200_000,
    env: { ...process.env, ...overrides, MDIRECT_TEST_PASSWORD: password },
    stdio: input === undefined ? ['ignore', 'pipe', 'pipe'] : ['pipe', 'pipe', 'pipe'],
  });
}
function sql(input) {
  return compose(['exec', '-T', '-e', 'MDIRECT_TEST_PASSWORD', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'e2e_user', '-d', 'mdirect_e2e', '-A', '-t'], input);
}
function reset() {
  sql(fs.readFileSync(path.join(__dirname, 'fixture.sql'), 'utf8'));
}
async function stop() {
  if (fs.existsSync(stateFile)) {
    const result = require('node:child_process').spawnSync('docker', ['inspect', 'mdirect-e2e-baseline-frontend'], { encoding: 'utf8' });
    if (result.status === 0) {
      const container = JSON.parse(result.stdout)[0];
      if (container.Config.Labels?.['mdirect.e2e'] !== 'true') throw new Error('Unexpected baseline container');
      execFileSync('docker', ['rm', '-f', 'mdirect-e2e-baseline-frontend'], { stdio: 'pipe' });
    }
    compose(['--profile', 'app', '--profile', 'local-db', 'down', '-v', '--remove-orphans']);
  }
}
async function start() {
  if (fs.existsSync(stateFile)) await stop();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mdirect-e2e-'));
  const envFile = path.join(temp, 'runtime.env');
  const config = {
    POSTGRES_HOST: 'db', POSTGRES_PORT: '5432', POSTGRES_DB: 'mdirect_e2e', POSTGRES_USER: 'e2e_user',
    POSTGRES_PASSWORD: randomBytes(24).toString('hex'), DB_PORT: '35434',
    MINIO_ROOT_USER: 'e2e-admin', MINIO_ROOT_PASSWORD: randomBytes(24).toString('hex'), MINIO_BUCKET: 'mdirect-e2e',
    MINIO_API_PORT: process.env.E2E_MINIO_PORT || '39100', MINIO_CONSOLE_PORT: '39101',
    MINIO_PUBLIC_ENDPOINT: `http://127.0.0.1:${process.env.E2E_MINIO_PORT || 39100}`,
    APP_JWT_SECRET: randomBytes(64).toString('base64url'),
    FRONTEND_PORT: process.env.E2E_FRONTEND_PORT || '33100', BACKEND_PORT: '38100',
    FRONTEND_CONTAINER_NAME: 'mdirect-e2e-frontend', BACKEND_CONTAINER_NAME: 'mdirect-e2e-backend',
    OPENAPI_ENABLED: 'true', LEAD_EXPIRY_JOB_ENABLED: 'false',
  };
  fs.writeFileSync(envFile, Object.entries(config).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  fs.writeFileSync(stateFile, JSON.stringify({ project: 'mdirect-e2e', envFile, temp }));
  try {
    console.log('Preparing isolated mdirect-e2e stack (no application volumes).');
    if (process.env.E2E_SKIP_BUILD !== '1') compose(['build', 'backend', 'frontend']);
    console.log('Test images ready. Starting isolated PostgreSQL and MinIO.');
    const baseline = require('node:child_process').spawnSync('docker', ['image', 'inspect', baselineImage], { stdio: 'pipe' });
    if (baseline.status !== 0) {
      const context = path.join(temp, 'baseline'); fs.mkdirSync(context);
      const archive = path.join(temp, 'baseline.tar');
      execFileSync('git', ['archive', '--format=tar', '--output', archive, `${baselineRef}:frontend`], { cwd: root });
      execFileSync('tar', ['-xf', archive, '-C', context]);
      execFileSync('docker', ['build', '-t', baselineImage, context], { stdio: 'pipe', timeout: 600_000 });
    }
    compose(['--profile', 'local-db', 'up', '-d', '--wait', 'db', 'minio']);
    compose(['run', '--rm', 'flyway', 'migrate']);
    compose(['run', '--rm', 'seed']);
    reset();
    console.log('Test schema, master seed, and synthetic users ready.');
    compose(['--profile', 'app', 'up', '-d', '--no-build', 'backend', 'frontend']);
    execFileSync('docker', ['run', '-d', '--name', 'mdirect-e2e-baseline-frontend', '--label', 'mdirect.e2e=true',
      '--network', 'mdirect-e2e_default', '-p', '127.0.0.1:33101:80', baselineImage], { stdio: 'pipe' });
    for (let i = 0; i < 60; i++) {
      try {
        const response = await fetch(`${baseURL}/api/v1/health`);
        const data = await response.json();
        if (response.ok && data.tableCount === 35) { console.log('Isolated API and browser stack ready.'); return; }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Isolated UI stack did not become healthy');
  } catch (error) { await stop(); throw error; }
}
module.exports = { start, stop, reset, sql, baseURL, password, state };
