// What the sign-in page downloads (#63), checked after a build: the entry chunk and every chunk it
// loads straight away. The board's libraries (the chart library, Konva, live sync, the date picker)
// must not be in them, and together they must stay under a size budget (gzipped, as they travel).
// Run by CI; `npm run check:bundle` locally. It builds on its own, with the chunk report on
// (vite.config.ts), into node_modules/.cache, so the real build in dist/ is left alone.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const OUT = 'node_modules/.cache/bundle-check';
const BUDGET_KB = 200;
const NOT_ON_SIGN_IN = [
  [/node_modules[\\/](konva|@xpyjs)[\\/]/, 'the chart library (Konva, @xpyjs/gantt-react)'],
  [/node_modules[\\/](socket\.io-client|engine\.io-client)[\\/]/, 'live sync (socket.io)'],
  [/node_modules[\\/]react-day-picker[\\/]/, 'the date picker'],
  [/src[\\/]pages[\\/](Board|dev)[\\/]/, 'the board page or the dev page'],
  // Its slice (zoom, range, switches) is the store's, which every page has: only its code counts.
  [/src[\\/]features[\\/]chart[\\/](?!.*-slice\.ts$)/, 'the chart feature'],
];

execSync(`npx vite build --outDir ${OUT} --emptyOutDir --logLevel warn`, {
  stdio: 'inherit',
  env: { ...process.env, BUNDLE_REPORT: '1' },
});

const chunks = JSON.parse(readFileSync(`${OUT}/.vite/chunks.json`, 'utf8'));
const entry = Object.keys(chunks).find((file) => chunks[file].isEntry);
const signIn = new Set();
const visit = (file) => {
  if (signIn.has(file)) return;
  signIn.add(file);
  for (const next of chunks[file].imports) visit(next);
};
visit(entry);

const kb = (file) => gzipSync(readFileSync(`${OUT}/${file}`)).length / 1024;
const problems = [];
let total = 0;
console.log('\nSign-in loads (gzipped):');
for (const file of signIn) {
  total += kb(file);
  console.log(`  ${file.padEnd(40)} ${kb(file).toFixed(1).padStart(7)} KB`);
  for (const [pattern, what] of NOT_ON_SIGN_IN) {
    const found = chunks[file].modules.find((id) => pattern.test(id));
    if (found)
      problems.push(`${what} is in ${file} (${found.replace(/^.*?(node_modules|src)/, '$1')})`);
  }
}
console.log(
  `  ${'total'.padEnd(40)} ${total.toFixed(1).padStart(7)} KB (budget ${BUDGET_KB} KB)\n`,
);
if (total > BUDGET_KB)
  problems.push(`sign-in loads ${total.toFixed(1)} KB, over the ${BUDGET_KB} KB budget`);

if (problems.length) {
  console.error(`Bundle check failed:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log('Bundle check passed.');
