// Switch the acting signer without changing the admin group.
import { strict as assert } from 'node:assert'
import { newKey } from '@mychain/signer'
import { createSenderSelection } from '@mychain/wallet'
import { compileCounter } from './counter'
import { sandbox } from './scenario'

const first = newKey(), second = newKey()
const lab = await sandbox(first, await compileCounter())
const selection = createSenderSelection(lab)
try {
  const original = lab.as(selection.select(first))
  await original.addAdmin(second.address)
  const before = await lab.snapshot()
  const current = lab.as(selection.select(second))
  assert.deepEqual((await lab.snapshot()).admins, before.admins)
  await assert.rejects(original.increment(), /Signing key changed/)
  await current.increment()
  assert.equal((await lab.snapshot()).count, 1n)
  console.log('Switched signers locally. Only the new selection incremented the counter.')
} finally {
  selection.clear()
  await lab.close()
}
