import { join } from 'node:path'
import { counterArtifact } from './counter'

const dir = import.meta.dir
const examples = ['signers.ts', 'wallet.ts', 'members.ts', 'sessions.ts']
export async function build(out: string, entry = join(dir, 'main.ts')) {
  const artifact = await counterArtifact()
  // revm-wasm uses ../wasm relative to the module. SQLite loads beside it.
  const modules = entry === join(dir, 'main.ts') ? join(out, 'js') : out
  const result = await Bun.build({
    entrypoints: [entry], target: 'browser', conditions: ['bun'],
    outdir: modules,
    define: { COUNTER_BYTECODE: JSON.stringify(artifact.bytecode), COUNTER_ARTIFACT: JSON.stringify(artifact) },
  })
  if (!result.success) throw new AggregateError(result.logs)
  for (const file of ['index.html', 'style.css', 'wallets.json']) await Bun.write(join(out, file), Bun.file(join(dir, file)))
  for (const file of examples) await Bun.write(join(out, file + '.txt'), Bun.file(join(dir, file)))
  const wasm = async (to: string, name: string) =>
    Bun.write(to, Bun.file(Bun.resolveSync(name, dir)))
  await wasm(join(out, 'wasm/revm.wasm'), 'revm-wasm/revm.wasm')
  for (const file of ['sql-wasm.wasm', 'sql-wasm-browser.wasm']) await wasm(join(modules, file), 'sql.js/dist/sql-wasm.wasm')
}

export async function serve(out: string, port: number) {
  const child = Bun.spawn(['bun', '--no-env-file', join(dir, 'build.ts'), out], { stderr: 'inherit' })
  if (await child.exited) throw Error('Access Lab build failed')
  return staticSite(out, port)
}

export function staticSite(out: string, port: number, prefix = '/') {
  return Bun.serve({ hostname: '127.0.0.1', port, fetch(req) {
    const url = new URL(req.url)
    // welive.here allows local HTTP callers only on the literal localhost origin.
    if (url.hostname === '127.0.0.1') {
      url.hostname = 'localhost'
      return Response.redirect(url.href, 302)
    }
    if (!url.pathname.startsWith(prefix)) return new Response(null, { status: 404 })
    const path = url.pathname.slice(prefix.length - 1)
    if (![...examples.map(file => '/' + file + '.txt'), '/', '/index.html', '/js/main.js', '/style.css', '/wallets.json', '/wasm/revm.wasm', '/js/sql-wasm-browser.wasm', '/js/sql-wasm.wasm'].includes(path))
      return new Response(null, { status: 404 })
    return new Response(Bun.file(join(out, path === '/' ? 'index.html' : path)))
  } })
}
if (import.meta.main) {
  const out = join(dir, 'dist')
  if (Bun.argv.includes('--serve')) {
    const server = await serve(out, Number(process.env.PORT ?? 5197))
    console.log(`Access Lab http://localhost:${server.port}/`)
  } else await build(Bun.argv[2] ?? out, Bun.argv[3])
}
