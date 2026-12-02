import { execFileSync } from 'node:child_process';
import { watch } from 'node:fs';
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const source = new URL('../src/', import.meta.url);
const agent = fileURLToPath(new URL('../MyAIAgent/scenario-agent.mjs', import.meta.url));

async function build() {
  const transcript = execFileSync(process.execPath, [agent, '--json'], { encoding: 'utf8' });
  await cp(source, dist, { recursive: true });
  await mkdir(new URL('fixtures/', dist), { recursive: true });
  await writeFile(new URL('fixtures/scenarios.json', dist), transcript);
  console.log(`PlayKit 빌드 완료 · ${fileURLToPath(dist)}`);
}

await build();

if (process.argv.includes('--watch')) {
  let timer;
  let queue = Promise.resolve();

  function scheduleBuild() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      queue = queue.then(build).catch((error) => console.error('PlayKit 빌드 실패:', error.message));
    }, 150);
  }

  watch(source, { recursive: true }, scheduleBuild);
  watch(new URL('../MyAIAgent/', import.meta.url), (_event, file) => {
    if (file === null || file === 'scenario-agent.mjs') scheduleBuild();
  });
  console.log('PlayKit 변경 감시 중 · Ctrl+C로 종료');
}
