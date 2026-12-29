// Puts the site together in dist/: the files in site/ as they are, the two
// model runners from node_modules, the notices, and the offline copy's lists.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'site'), dist, { recursive: true });

// The version is in the folder's name, so a phone never mixes two of them.
// Keep both in step with https://github.com/bell-kevin/ai (see site/src/brain.js).
const RUNNERS = [
  ['@mlc-ai/web-llm', 'web-llm', { 'lib/index.js': 'index.js' }, 'LICENSE'],
  ['@wllama/wllama', 'wllama', { 'esm/index.js': 'index.js', 'esm/wasm/wllama.wasm': 'wllama.wasm' }, 'LICENCE'],
];
const runnerFiles = [];
let notices = readFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
for (const [name, short, files, license] of RUNNERS) {
  const from = join(root, 'node_modules', name);
  const { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'));
  if (version !== dependencies[name]) throw new Error(`${name} is ${version}, but package.json asks for ${dependencies[name]}. Run npm ci.`);
  const folder = `vendor/${short}-${version}`;
  const code = readFileSync(join(dist, 'src/brain.js'), 'utf8') + readFileSync(join(dist, 'src/worker.js'), 'utf8');
  if (!code.includes(`../${folder}/`)) throw new Error(`site/src doesn't use ${folder}`);
  mkdirSync(join(dist, folder), { recursive: true });
  for (const [source, target] of Object.entries(files)) {
    if (target.endsWith('.js')) {
      // The package's source map isn't published here, so don't point to it.
      writeFileSync(join(dist, folder, target), readFileSync(join(from, source), 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
    } else cpSync(join(from, source), join(dist, folder, target));
    runnerFiles.push(`./${folder}/${target}`);
  }
  notices += `\n\n${'='.repeat(72)}\n${name} ${version}\n${'='.repeat(72)}\n\n${readFileSync(join(from, license), 'utf8')}`;
}
writeFileSync(join(dist, 'notices.txt'), notices);

// Everything but the runners is kept on the phone from the first visit. The
// version comes from what's in the files, so it changes exactly when they do.
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => './' + relative(dist, join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter((f) => !f.startsWith('./vendor/') && f !== './sw.js')
  .sort();
const hash = createHash('sha256');
for (const f of [...files, './sw.js']) hash.update(f).update(readFileSync(join(dist, f)));
const worker = readFileSync(join(dist, 'sw.js'), 'utf8')
  .replace('__VERSION__', hash.digest('hex').slice(0, 12))
  .replace("['__FILES__']", JSON.stringify(files))
  .replace("['__RUNNER_FILES__']", JSON.stringify(runnerFiles));
writeFileSync(join(dist, 'sw.js'), worker);
console.log(`dist/ is ready: ${files.length} files, plus ${runnerFiles.length} for the AI`);
