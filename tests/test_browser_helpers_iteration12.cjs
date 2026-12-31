// Test-only TypeScript loader: browser URL helpers, account-scoped shortcut storage, extraction script generation.
const fs = require('fs');
const vm = require('vm');
const assert = require('node:assert/strict');
const ts = require('/app/frontend/node_modules/typescript');
const base = '/app/frontend/src/browser/';
function load(name, deps = {}) {
  const source = fs.readFileSync(base + name + '.ts', 'utf8');
  const js = ts.transpileModule(source, {compilerOptions:{module: ts.ModuleKind.CommonJS}}).outputText;
  const exports = {};
  vm.runInNewContext(js, {exports, URL, require: key => deps[key]});
  return exports;
}
async function main() {
  const urls = load('urls');
  for (const bad of ['javascript:alert(1)', 'file:///tmp/x', 'data:text/plain,x', 'http://example.com', 'https://u:p@example.com', 'https://', 'https://example.com:bad', 'https://example.com:99999']) assert.throws(() => urls.websiteUrl(bad));
  assert.equal(urls.sourceUrl('https://example.com/path?token=SECRET#two'), 'https://example.com/path');
  assert.equal(urls.addressDestination('quiet cafés & parks'), 'https://duckduckgo.com/?q=quiet%20caf%C3%A9s%20%26%20parks&kp=1');
  console.log('PASS URL normalization, unsafe/malformed rejection, DuckDuckGo encoding');
  const memory = {};
  const secureStorage = {get: async k => memory[k], set: async (k,v) => {memory[k]=v;}};
  const links = load('links', {'./urls': urls, '@/src/vault': {secureStorage}});
  await links.writeLinks('TEST_owner', [{id:'TEST_link', title:'TEST_site', url:'https://example.com/path?secret=1#two'}]);
  assert.equal((await links.readLinks('TEST_owner'))[0].url, 'https://example.com/path');
  assert.equal((await links.readLinks('TEST_other')).length, 0);
  console.log('PASS account-scoped shortcut keys/read sanitization (storage adapter MOCKED in unit only)');
  const extract = load('extract');
  fs.writeFileSync('/app/test_reports/extraction_script12.json', JSON.stringify(extract.extractionScript('TEST_EXPLICIT_NONCE')));
  console.log('PASS exact extraction script generated for DOM test');
}
main().catch(e => {console.error('FAIL', e);process.exitCode=1;});