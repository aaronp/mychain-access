import { sol } from '@mychain/daisy'
import abi from './Counter.sol.abi'
import source from './Counter.sol' with { type: 'text' }

export async function counterArtifact() {
  const result = await sol(String(source), { abi: abi.Counter })
  if (result.status !== 'ok') throw Error(JSON.stringify(result))
  const { name, bytecode, runtime } = result.type
  return { name, bytecode, runtime, source: String(source) }
}

export async function compileCounter() {
  return (await counterArtifact()).bytecode
}
