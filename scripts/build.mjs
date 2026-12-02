import { execFileSync } from 'node:child_process';
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const agent = fileURLToPath(new URL('../MyAIAgent/scenario-agent.mjs', import.meta.url));
const transcript = execFileSync(process.execPath, [agent, '--json'], { encoding: 'utf8' });

await cp(new URL('../src/', import.meta.url), dist, { recursive: true });
await mkdir(new URL('fixtures/', dist), { recursive: true });
await writeFile(new URL('fixtures/scenarios.json', dist), transcript);
console.log(`PlayKit 빌드 완료 · ${fileURLToPath(dist)}`);
