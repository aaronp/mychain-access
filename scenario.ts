import { KeyGroups, Sessions } from '@mychain/bundle'
import { ChainAccess } from '@mychain/contracts'
import { actions, prepare } from '@mychain/sdk'
import { MyChain } from '@mychain/sdk/local'
import { encodeFunctionData, type Address, type Hex, type LocalAccount } from 'viem'
import abi from './Counter.sol.abi'

// The first key bootstraps the sandbox. Every command uses an explicitly supplied sender.
export async function sandbox(initial: LocalAccount, bytecode: Hex) {
  const chain = await MyChain.sandbox({ admin: initial })
  try { return await installScenario(chain, initial, bytecode) }
  catch (error) { await chain.close(); throw error }
}

export async function installScenario(chain: Awaited<ReturnType<typeof MyChain.sandbox>>, initial: LocalAccount, bytecode: Hex) {
  if (!chain.access) throw Error('Access Lab requires an enforced chain')
  const observer = { public: chain.public, ...chain.sender(initial) }
  const admins = await KeyGroups.admins(observer, chain.access)
  // Keep the display readable through admin changes on this disposable chain.
  const { target: everyone } = await chain.public.readContract({
    address: chain.access, abi: ChainAccess.abi, functionName: 'get', args: ['everyone'],
  })
  await chain.sender(initial).send(chain.access, encodeFunctionData({
    abi: ChainAccess.abi, functionName: 'setDefaults', args: [admins.address, admins.address, everyone],
  }))
  const sessions = await Sessions.open(observer, chain.access)
  const counter = await chain.deployArtifact({ name: 'Counter', abi: abi.Counter, bytecode })
  const { increment } = prepare(counter)
  const call = increment()
  const { as } = actions(chain, {
    increment,
    addAdmin: admins.prepared.add,
    removeAdmin: admins.prepared.remove,
    approve: (address: Address, site: string, expiry: number) =>
      sessions.prepared.approve(address, site, expiry, [{ target: call.to, write: true, functions: [call.selector] }]),
    revoke: sessions.prepared.revoke,
  })
  async function snapshot() {
    const count = await counter.count()
    if (count.status !== 'ok') throw Error(count.reason)
    // Ask the installed contract about the actual selector, including the grantor's current rights.
    const now = Math.floor(Date.now() / 1000)
    const records = await Promise.all((await sessions.list()).map(async session => ({
      ...session, canIncrement: await sessions.allows(session.key, call.to, call.selector, true, now),
    })))
    return { count: count.value, admins: await admins.members(), sessions: records }
  }
  return { as, sender: chain.sender, evmChainId: chain.evmChainId, snapshot, close: chain.close, increment: call, id: chain.id, sessions: sessions.address, admins: admins.address }
}
