import { sol } from '@mychain/daisy'
import abi from './Counter.sol.abi'
import source from './Counter.sol' with { type: 'text' }

export async function compileCounter() {
  const result = await sol(String(source), { abi: abi.Counter })
  if (result.status !== 'ok') throw Error(JSON.stringify(result))
  return result.type.bytecode
}
