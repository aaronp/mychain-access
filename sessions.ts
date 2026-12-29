// Delegate a single Counter method for up to 15 minutes.
import { strict as assert } from 'node:assert'
import { newKey } from '@mychain/signer'
import { compileCounter } from './counter'
import { sandbox } from './scenario'

const owner = newKey(), temporary = newKey()
const lab = await sandbox(owner, await compileCounter())
try {
  const admin = lab.as(owner)
  const session = lab.as(temporary)
  await admin.approve(temporary.address, 'https://demo.example', Math.floor(Date.now() / 1000) + 900)
  await session.increment()
  await assert.rejects(session.addAdmin(temporary.address))
  assert.deepEqual((await lab.snapshot()).admins, [owner.address])
  await admin.revoke(temporary.address)
  await assert.rejects(session.increment())
  assert.equal((await lab.snapshot()).count, 1n)
  console.log('One delegated increment. Admin changes and writes after revocation were denied.')
} finally {
  await lab.close()
}
