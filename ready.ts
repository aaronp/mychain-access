import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'

const manifest = readFileSync('package.json', 'utf8')
const pkg = JSON.parse(manifest)
const lock = readFileSync('bun.lock', 'utf8')
assert(pkg.private && /^\d+\.\d+\.\d+$/.test(pkg.version), 'Expected a private app with a stable version')
const frozen = Bun.JSONC.parse(lock) as { overrides?: unknown }
assert.deepEqual(frozen.overrides, pkg.overrides, 'Refresh the frozen lockfile')
assert(lstatSync('vendor').isDirectory(), 'Expected a local vendor directory')
const archives = new Set<string>()
for (const [name, ref] of Object.entries<string>(pkg.overrides)) {
  const match = /^file:vendor\/mychain-([a-z0-9-]+)-\d+\.\d+\.\d+-([a-f0-9]{16})\.tgz$/.exec(ref)
  assert(match && name === '@mychain/' + match[1], 'Invalid SDK archive for ' + name)
  const path = ref.slice('file:'.length)
  assert(lstatSync(path).isFile(), 'Expected a regular file at ' + path)
  const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
  assert(digest.startsWith(match[2]!), 'Archive changed at ' + path)
  archives.add(ref)
}
for (const ref of (manifest + lock).match(/(?:file|link|portal|workspace):[^"]*/g) ?? [])
  assert(archives.has(ref), 'Unexpected local dependency ' + ref)
