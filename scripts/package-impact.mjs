// Include the same offline helper used by the checkout, without caches or fixtures.
import { copyFile, mkdir } from 'node:fs/promises'

const target = new URL('../packages/context-tools/dist/impact/', import.meta.url)
await mkdir(target, { recursive: true })
for (const name of ['ecosystem_snapshot.py', 'ecosystem_resolution.py', 'ecosystem_references.py']) {
  await copyFile(new URL(name, import.meta.url), new URL(name, target))
}
