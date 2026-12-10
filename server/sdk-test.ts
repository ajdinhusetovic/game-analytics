import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const binary = process.env.LUAU_BIN || 'luau';
const directory = await mkdtemp(join(tmpdir(), 'analytics-sdk-'));
try {
  const template = await readFile('tests/sdk-harness.luau', 'utf8');
  const sdk = await readFile('sdk/Analytics.server.luau', 'utf8');
  const file = join(directory, 'test.luau');
  await writeFile(file, template.replace('-- SDK_SOURCE', sdk));
  const result = spawnSync(binary, [file], { encoding: 'utf8', timeout: 30000 });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = 1;
} finally {
  await rm(directory, { recursive: true, force: true });
}
