import { strict as assert } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'

const manifest = readFileSync('package.json', 'utf8')
const pkg = JSON.parse(manifest)
const lock = readFileSync('bun.lock', 'utf8')
assert(pkg.private && /^\d+\.\d+\.\d+$/.test(pkg.version), 'Expected a private app with a stable version')
assert(!existsSync('vendor') && !pkg.overrides && !(Bun.JSONC.parse(lock) as { overrides?: unknown }).overrides, 'Use registry releases for Pages')
assert(!/(file|link|portal|workspace):/.test(manifest + lock), 'Unexpected local dependency')
for (const [name, version] of Object.entries<string>(pkg.dependencies)) {
  if (name.startsWith('@mychain/')) assert(/^\d+\.\d+\.\d+$/.test(version), 'Expected released version for ' + name)
}
