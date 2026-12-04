const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const script = path.join(__dirname, 'generate-angular-api.js');
const generator = path.join(root, 'node_modules/openapi-typescript-angular-generator/bin/ng-ts-codegen.js');

let temporary;
let contractDir;
let outputDir;

function fixtureSpec() {
  return {
    openapi: '3.0.1',
    info: { title: 'Fixture API', version: '1.0.0' },
    servers: [{ url: 'http://localhost:8080/' }],
    paths: {
      '/widgets': {
        get: {
          operationId: 'listWidgets',
          tags: ['widget'],
          responses: { 200: { description: 'OK' } }
        }
      }
    }
  };
}

function writeContract(spec, overrides = {}) {
  fs.mkdirSync(contractDir, { recursive: true });
  const bytes = Buffer.from(JSON.stringify(spec, null, 2));
  fs.writeFileSync(path.join(contractDir, 'openapi.json'), bytes);
  const manifest = {
    schema_version: 1,
    repository: 'agstack/inatrace-backend',
    source_revision: 'a'.repeat(40),
    source_state: 'clean',
    spec_sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    openapi_version: '3.0.1',
    normalization_version: 'inatrace-openapi-v1',
    ...overrides
  };
  fs.writeFileSync(path.join(contractDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

function run(args) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8'
  });
}

function walk(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) files.push(...walk(path.join(dir, entry.name), relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

function generatedFiles() {
  return walk(outputDir).filter(file => file.startsWith('api/') || file.startsWith('model/'));
}

beforeEach(() => {
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'angular-api-test-'));
  contractDir = path.join(temporary, 'contract');
  outputDir = path.join(temporary, 'src/api');
  writeContract(fixtureSpec());
});

afterEach(() => {
  fs.rmSync(temporary, { recursive: true, force: true });
});

test('updates the client and then checks it as clean', () => {
  const update = run(['--update', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(update.status, 0, update.stderr + update.stdout);
  assert.ok(generatedFiles().length > 0, 'generator should create client files');

  const check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 0, check.stderr + check.stdout);
});

test('detects a one-line client drift', () => {
  assert.equal(run(['--update', contractDir, '--output', outputDir, '--generator', generator]).status, 0);
  const file = generatedFiles().find(candidate => candidate.endsWith('.service.ts'));
  assert.ok(file, 'fixture generator should create a service');
  fs.appendFileSync(path.join(outputDir, file), '\n// drift\n');

  const check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 1, check.stderr + check.stdout);
  assert.match(check.stderr, /differs:/);
});

test('rejects a manifest whose spec hash does not match', () => {
  writeContract(fixtureSpec(), { spec_sha256: '0'.repeat(64) });

  const check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /spec_sha256/);
});

test('rejects a dirty or fork artifact', () => {
  writeContract(fixtureSpec(), { source_state: 'dirty' });
  let check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /source_state/);

  writeContract(fixtureSpec(), { repository: 'manaiba/inatrace-backend' });
  check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /repository/);
});

test('rejects a contract without paths', () => {
  const spec = fixtureSpec();
  spec.paths = {};
  writeContract(spec);

  const check = run(['--check', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /no paths/);
});

test('does not write the output in check mode', () => {
  assert.equal(run(['--update', contractDir, '--output', outputDir, '--generator', generator]).status, 0);
  const missing = path.join(temporary, 'missing-output');
  const check = run(['--check', contractDir, '--output', missing, '--generator', generator]);

  assert.equal(check.status, 1);
  assert.equal(fs.existsSync(missing), false);
});

test('preserves the focused farmer-import files on update', () => {
  const focused = path.join(outputDir, 'api/farmerImportConfirmation.service.ts');
  fs.mkdirSync(path.dirname(focused), { recursive: true });
  fs.writeFileSync(focused, '// focused generator output\n');

  const update = run(['--update', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(update.status, 0, update.stderr + update.stdout);
  assert.equal(fs.readFileSync(focused, 'utf8'), '// focused generator output\n');
});

test('removes stale owned files on update', () => {
  const stale = path.join(outputDir, 'api/stale.service.ts');
  fs.mkdirSync(path.dirname(stale), { recursive: true });
  fs.writeFileSync(stale, '// stale\n');

  const update = run(['--update', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(update.status, 0, update.stderr + update.stdout);
  assert.equal(fs.existsSync(stale), false);
});

test('propagates a generator failure', () => {
  const failingGenerator = path.join(temporary, 'failing-generator.js');
  fs.writeFileSync(failingGenerator, 'process.exit(1);\n');

  const update = run(['--update', contractDir, '--output', outputDir, '--generator', failingGenerator]);
  assert.equal(update.status, 1);
  assert.match(update.stderr, /exited with status 1/);
});

test('fails when the generator produces no output', () => {
  const emptyGenerator = path.join(temporary, 'empty-generator.js');
  fs.writeFileSync(emptyGenerator, 'process.exit(0);\n');

  const update = run(['--update', contractDir, '--output', outputDir, '--generator', emptyGenerator]);
  assert.equal(update.status, 1);
  assert.match(update.stderr, /did not create an output directory/);
});

test('cleans its temporary generation directory', () => {
  const before = new Set(fs.readdirSync(os.tmpdir()).filter(name => name.startsWith('inatrace-angular-api-')));
  const update = run(['--update', contractDir, '--output', outputDir, '--generator', generator]);
  assert.equal(update.status, 0, update.stderr + update.stdout);

  const after = fs.readdirSync(os.tmpdir()).filter(name => name.startsWith('inatrace-angular-api-'));
  for (const name of after) assert.ok(before.has(name), 'temporary directory was not cleaned: ' + name);
});
