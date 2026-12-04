#!/usr/bin/env node
/*
 * Generate the Angular API client from a pinned, reviewed OpenAPI contract.
 *
 * The contract directory must contain openapi.json and manifest.json produced
 * by agstack/inatrace-backend from a clean revision. The script never talks to
 * a running backend and never writes into src/api in --check mode.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const defaultOutput = path.join(root, 'src/api');
const defaultGenerator = path.join(
  root,
  'node_modules/openapi-typescript-angular-generator/bin/ng-ts-codegen.js'
);

const rootOwnedFiles = new Set([
  'api.module.ts',
  'configuration.ts',
  'encoder.ts',
  'variables.ts'
]);

// The focused farmer-import generator owns these files; the full client
// generator must not overwrite them. index.ts/api/api.ts/model/models.ts are
// generated but intentionally not tracked.
const excludedFiles = new Set([
  'api/farmerImportConfirmation.service.ts',
  'model/apiUserCustomerImportColumnValidationError.ts',
  'model/apiUserCustomerImportResponse.ts',
  'index.ts',
  'api/api.ts',
  'model/models.ts',
  'README.md',
  '.gitignore',
  '.openapi-generator-ignore',
  'git_push.sh'
]);

function usage() {
  return [
    'Usage: node scripts/generate-angular-api.js --check|--update <contract-dir>',
    '       [--output <dir>] [--generator <ng-ts-codegen.js>]'
  ].join('\n');
}

function parseArgs(argv) {
  let mode = null;
  let contractDir = null;
  let outputDir = defaultOutput;
  let generator = defaultGenerator;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check' || arg === '--update') {
      if (mode) throw new Error('Only one of --check/--update may be provided.\n' + usage());
      mode = arg.slice(2);
    } else if (arg === '--output') {
      const value = argv[++i];
      if (!value) throw new Error('--output requires a directory.\n' + usage());
      outputDir = path.resolve(value);
    } else if (arg === '--generator') {
      const value = argv[++i];
      if (!value) throw new Error('--generator requires a path.\n' + usage());
      generator = path.resolve(value);
    } else if (!contractDir) {
      contractDir = path.resolve(arg);
    } else {
      throw new Error('Unexpected argument: ' + arg + '\n' + usage());
    }
  }

  if (!mode || !contractDir) throw new Error(usage());
  return { mode, contractDir, outputDir, generator };
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function readContract(contractDir) {
  const openapiPath = path.join(contractDir, 'openapi.json');
  const manifestPath = path.join(contractDir, 'manifest.json');
  if (!fs.existsSync(openapiPath)) {
    throw new Error('Missing OpenAPI contract: ' + openapiPath
      + '. Run npm run generate-api:live until api-contract/openapi.json is pinned (see api-contract/README.md).');
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error('Missing contract manifest: ' + manifestPath
      + '. See api-contract/README.md for the pinned-artifact requirements.');
  }

  const openapiBytes = fs.readFileSync(openapiPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const problems = [];

  if (manifest.schema_version !== 1) problems.push('manifest.schema_version must be 1');
  if (manifest.repository !== 'agstack/inatrace-backend') {
    problems.push('manifest.repository must be agstack/inatrace-backend');
  }
  if (manifest.source_state !== 'clean') problems.push('manifest.source_state must be clean');
  if (manifest.source_tree_digest) problems.push('manifest.source_tree_digest is not allowed');
  if (!/^[0-9a-f]{40}$/i.test(manifest.source_revision || '')) {
    problems.push('manifest.source_revision must be a 40-character Git revision');
  }
  if (manifest.openapi_version !== '3.0.1') problems.push('manifest.openapi_version must be 3.0.1');
  if (manifest.normalization_version !== 'inatrace-openapi-v1') {
    problems.push('manifest.normalization_version must be inatrace-openapi-v1');
  }
  if (manifest.spec_sha256 !== sha256(openapiBytes)) {
    problems.push('manifest.spec_sha256 does not match openapi.json');
  }
  if (problems.length) throw new Error(problems.join('\n'));

  let spec;
  try {
    spec = JSON.parse(openapiBytes.toString('utf8'));
  } catch (error) {
    throw new Error('openapi.json is not valid JSON: ' + error.message);
  }
  if (!spec.paths || Object.keys(spec.paths).length === 0) {
    throw new Error('openapi.json has no paths');
  }
  const methods = new Set(['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace']);
  const hasOperation = Object.values(spec.paths).some(operations =>
    Object.keys(operations).some(method => methods.has(method))
  );
  if (!hasOperation) throw new Error('openapi.json has no operations');

  return { openapiPath, manifest };
}

function walk(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      files.push(...walk(path.join(dir, entry.name), relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files;
}

function isOwnedFile(file) {
  if (excludedFiles.has(file)) return false;
  if (file.startsWith('.openapi-generator/')) return false;
  if (file.startsWith('api/') || file.startsWith('model/')) return true;
  return rootOwnedFiles.has(file);
}

function generatedOwnedFiles(generatedDir) {
  const owned = [];
  for (const file of walk(generatedDir)) {
    if (excludedFiles.has(file) || file.startsWith('.openapi-generator/')) continue;
    if (!isOwnedFile(file)) {
      throw new Error('Generator produced an unclassified file: ' + file);
    }
    owned.push(file);
  }
  if (owned.length === 0) throw new Error('Generator produced no owned client files');
  return owned.sort();
}

function existingOwnedFiles(outputDir) {
  return walk(outputDir).filter(isOwnedFile).sort();
}

function filesEqual(a, b) {
  return fs.readFileSync(a).equals(fs.readFileSync(b));
}

function generate(openapiPath, generator, tempDir) {
  const generatedDir = path.join(tempDir, 'generated');
  const result = spawnSync(process.execPath, [generator, '-i', openapiPath, '-o', generatedDir], {
    cwd: root,
    stdio: 'inherit'
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error('Angular API generator exited with status ' + result.status);
  }
  if (!fs.existsSync(generatedDir)) throw new Error('Generator did not create an output directory');
  return generatedDir;
}

function check(generatedDir, outputDir) {
  const generated = generatedOwnedFiles(generatedDir);
  const generatedSet = new Set(generated);
  const existing = existingOwnedFiles(outputDir);
  const differences = [];

  for (const file of generated) {
    const target = path.join(outputDir, file);
    if (!fs.existsSync(target)) {
      differences.push('missing: ' + file);
    } else if (!filesEqual(path.join(generatedDir, file), target)) {
      differences.push('differs: ' + file);
    }
  }
  for (const file of existing) {
    if (!generatedSet.has(file)) differences.push('stale: ' + file);
  }

  if (differences.length > 0) {
    console.error('Angular API client is not in sync with the pinned contract:');
    for (const difference of differences) console.error('  ' + difference);
    throw new Error('Run npm run generate-api and review the diff.');
  }

  console.log('Angular API client is in sync with the pinned contract.');
}

function update(generatedDir, outputDir) {
  const generated = generatedOwnedFiles(generatedDir);
  const generatedSet = new Set(generated);
  const existing = existingOwnedFiles(outputDir);
  let written = 0;
  let removed = 0;

  for (const file of generated) {
    const source = path.join(generatedDir, file);
    const target = path.join(outputDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (!fs.existsSync(target) || !filesEqual(source, target)) {
      fs.writeFileSync(target, fs.readFileSync(source));
      written++;
    }
  }
  for (const file of existing) {
    if (!generatedSet.has(file)) {
      fs.rmSync(path.join(outputDir, file), { force: true });
      removed++;
    }
  }

  console.log('Angular API client updated: ' + written + ' written, ' + removed + ' removed.');
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  readContract(options.contractDir);

  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'inatrace-angular-api-'));
  try {
    const generatedDir = generate(
      path.join(options.contractDir, 'openapi.json'),
      options.generator,
      temporary
    );
    if (options.mode === 'check') {
      check(generatedDir, options.outputDir);
    } else {
      update(generatedDir, options.outputDir);
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error.message || error);
  process.exitCode = 1;
}
