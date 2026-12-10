// Copies the built site from source/dist to the repository root, which GitHub
// Pages serves.
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const dist = resolve(import.meta.dirname, '..', 'dist');

rmSync(join(root, 'assets'), { recursive: true, force: true });
for (const entry of readdirSync(dist)) {
	cpSync(join(dist, entry), join(root, entry), { recursive: true });
}
console.log(`Copied ${readdirSync(dist).join(', ')} to the repository root`);
