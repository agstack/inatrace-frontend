/*
 * Summarise the lcov report produced by `npm run test:coverage`.
 * The totals cover every file Karma instrumented. The file counts are limited
 * to src/app and are reach indicators, not a coverage percentage.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const lcovPath = path.join(root, 'coverage', 'INATrace-fe', 'lcov.info');
const summaryPath = path.join(root, 'coverage', 'coverage-summary.json');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(lcovPath)) {
  fail(`Missing ${path.relative(root, lcovPath)}. Run npm run test:coverage first.`);
}

function normalise(file) {
  return file.replace(/\\/g, '/').replace(/^\.\//, '');
}

function appRelative(file) {
  const normalised = normalise(file);
  const marker = 'src/app/';
  const index = normalised.lastIndexOf(marker);
  if (index >= 0) {
    return normalised.slice(index);
  }
  return null;
}

function countAppSourceFiles(directory) {
  let count = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      count += countAppSourceFiles(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.ts')
        && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.d.ts')) {
      count++;
    }
  }
  return count;
}

const totals = { lines: { covered: 0, total: 0 }, branches: { covered: 0, total: 0 }, functions: { covered: 0, total: 0 } };
const appFiles = new Set();
const appFilesWithExecutedLine = new Set();
let currentFile = null;
let currentLinesHit = 0;

for (const rawLine of fs.readFileSync(lcovPath, 'utf8').split(/\r?\n/)) {
  const line = rawLine.trim();
  if (line.startsWith('SF:')) {
    currentFile = normalise(line.slice(3));
    currentLinesHit = 0;
  } else if (currentFile && line.startsWith('LF:')) {
    totals.lines.total += Number(line.slice(3));
  } else if (currentFile && line.startsWith('LH:')) {
    currentLinesHit = Number(line.slice(3));
    totals.lines.covered += currentLinesHit;
  } else if (currentFile && line.startsWith('BRF:')) {
    totals.branches.total += Number(line.slice(4));
  } else if (currentFile && line.startsWith('BRH:')) {
    totals.branches.covered += Number(line.slice(4));
  } else if (currentFile && line.startsWith('FNF:')) {
    totals.functions.total += Number(line.slice(4));
  } else if (currentFile && line.startsWith('FNH:')) {
    totals.functions.covered += Number(line.slice(4));
  } else if (line === 'end_of_record') {
    const appFile = currentFile ? appRelative(currentFile) : null;
    if (appFile && !appFile.endsWith('.spec.ts')) {
      appFiles.add(appFile);
      if (currentLinesHit > 0) {
        appFilesWithExecutedLine.add(appFile);
      }
    }
    currentFile = null;
  }
}

if (appFiles.size === 0) {
  fail(`No src/app records found in ${path.relative(root, lcovPath)}.`);
}

const appSourceFiles = countAppSourceFiles(path.join(root, 'src', 'app'));
const percent = (covered, total) => total === 0 ? '0.00' : (covered * 100 / total).toFixed(2);
const format = value => value.toLocaleString('en-US');

const summary = {
  totals,
  app: {
    filesInReport: appFiles.size,
    filesWithExecutedLine: appFilesWithExecutedLine.size,
    sourceFiles: appSourceFiles
  }
};
fs.writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);

console.log('## Frontend unit-test coverage');
console.log('');
console.log('| Metric | Covered | Total | % |');
console.log('|---|---:|---:|---:|');
for (const [label, key] of [['Lines', 'lines'], ['Branches', 'branches'], ['Functions', 'functions']]) {
  const metric = totals[key];
  console.log(`| ${label} | ${format(metric.covered)} | ${format(metric.total)} | ${percent(metric.covered, metric.total)}% |`);
}
console.log('');
console.log(`- \`src/app\` files in report: ${format(appFiles.size)} / ${format(appSourceFiles)}`);
console.log(`- \`src/app\` files with at least one executed line: ${format(appFilesWithExecutedLine.size)} / ${format(appSourceFiles)}`);
console.log('');
console.log('The totals include every file Karma instrumented. Only files loaded by the specs are instrumented; `src/api` generated code is not a coverage target.');
