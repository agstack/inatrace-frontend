/* Generate the farmer advance client from the backend OpenAPI contract.
 * Keep this focused until the whole existing API client can be regenerated reproducibly.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const child = require('child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const check = args[0] === '--check';
const contractPath = args[check ? 1 : 0];
if (!contractPath || args.length !== (check ? 2 : 1)) {
  throw new Error('Usage: node scripts/generate-farmer-advance-api.js [--check] <backend-openapi.json>');
}
const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
const operations = [
  ['/api/chain/advance-payment', 'put'],
  ['/api/chain/advance-payment/{id}', 'get'],
  ['/api/chain/advance-payment/list/company/{id}', 'get'],
  ['/api/chain/advance-payment/{id}/confirm', 'post'],
  ['/api/chain/advance-payment/{id}/adjustment', 'post'],
  ['/api/chain/advance-payment/adjustment/{id}/confirm', 'post'],
  ['/api/chain/advance-allocation/list/company/{id}', 'get'],
  ['/api/chain/advance-allocation/{id}/confirm', 'post'],
  ['/api/chain/advance-payment/summary/company/{id}', 'get']
];
const paths = {};
for (const [key, method] of operations) {
  const entry = contract.paths && contract.paths[key];
  if (!entry || !entry[method]) throw new Error('Missing expected operation: ' + method.toUpperCase() + ' ' + key);
  const tag = key.startsWith('/api/chain/advance-allocation') ? 'advance-allocation-controller' : 'advance-payment-controller';
  paths[key] = { [method]: Object.assign({}, entry[method], { tags: [tag] }) };
}
const reduced = Object.assign({}, contract, { paths, servers: [{ url: 'http://localhost:8080/' }] });
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'inatrace-advance-client-'));
try {
  const input = path.join(temporary, 'openapi.json');
  const output = path.join(temporary, 'generated');
  fs.writeFileSync(input, JSON.stringify(reduced));
  child.execFileSync(process.execPath, [path.join(root, 'node_modules/openapi-typescript-angular-generator/bin/ng-ts-codegen.js'),
    '-i', input, '-o', output], { cwd: root, stdio: 'inherit' });
  const files = [
    'api/advancePaymentController.service.ts',
    'api/advanceAllocationController.service.ts',
    'model/apiAdvanceAdjustment.ts',
    'model/apiAdvancePayment.ts',
    'model/apiAdvanceAllocation.ts',
    'model/apiPaginatedListApiAdvanceAllocation.ts',
    'model/apiPaginatedResponseApiAdvanceAllocation.ts',
    'model/apiResponseApiAdvanceAllocation.ts',
    'model/apiAdvanceSummary.ts',
    'model/apiAdvanceSummaryRow.ts',
    'model/apiPaginatedListApiAdvancePayment.ts',
    'model/apiPaginatedResponseApiAdvancePayment.ts',
    'model/apiResponseApiAdvanceAdjustment.ts',
    'model/apiResponseApiAdvancePayment.ts',
    'model/apiResponseApiAdvanceSummary.ts',
    'model/apiPayment.ts'
  ];
  const generated = files.map(file => fs.readFileSync(path.join(output, file)).toString().replace(/[ \t]+$/gm, ''));
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const target = path.join(root, 'src/api', file);
    if (check) {
      if (!fs.existsSync(target) || generated[i] !== fs.readFileSync(target, 'utf8')) {
        throw new Error('Generated file differs from the contract: ' + file);
      }
    } else {
      fs.writeFileSync(target, generated[i]);
    }
  }
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
