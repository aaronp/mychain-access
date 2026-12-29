// A second app using public packages only. Run with Bun.
import { KeyGroups } from '@mychain/bundle'
import { actions } from '@mychain/sdk'
import { MyChain, Signers } from '@mychain/sdk/local'

const owner = Signers.random(), laptop = Signers.random()
const chain = await MyChain.sandbox({ admin: owner })
try {
  if (!chain.access) throw Error('Expected an access registry')
  const admins = await KeyGroups.admins({ public: chain.public, ...chain.sender(owner) }, chain.access)
  const app = actions(chain, admins.prepared)
  const first = app.as(owner)
  const second = app.as(laptop)

  await first.add(laptop.address)
  if (!await admins.isMember(laptop.address)) throw Error('Membership missing')
  await second.remove(laptop.address)
  if (await admins.isMember(laptop.address)) throw Error('Removal failed')
  console.log('Added and removed a second administrator')
} finally {
  await chain.close()
}
