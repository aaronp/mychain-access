import { expect, test } from 'bun:test'
import { newKey } from '@mychain/signer'
import { sandbox } from './scenario'
import { compileCounter } from './counter'

test('a scoped signer can increment until revoked and cannot add admins', async () => {
  const owner = newKey(), session = newKey(), laptop = newKey()
  const lab = await sandbox(owner, await compileCounter())
  try {
    const admin = lab.as(owner), limited = lab.as(session)
    const initial = await lab.snapshot()
    expect(initial.admins).toEqual([owner.address])
    await admin.increment()
    await expect(limited.increment()).rejects.toThrow()
    await admin.approve(session.address, 'https://lab.test', Math.floor(Date.now() / 1000) + 900)
    await limited.increment()
    await expect(limited.addAdmin(laptop.address)).rejects.toThrow()
    const current = await lab.snapshot()
    expect(current.count).toBe(2n)
    expect(current.admins).toEqual(initial.admins)
    expect(current.sessions[0]?.grants).toMatchObject([{
      target: lab.increment.to, functions: [lab.increment.selector], read: false, write: true, deploy: false,
    }])
    expect(current.sessions[0]).toMatchObject({ key: session.address, approvedBy: owner.address, revoked: false })
    await admin.revoke(session.address)
    await expect(limited.increment()).rejects.toThrow()
    expect((await lab.snapshot()).count).toBe(2n)
    await admin.addAdmin(laptop.address)
    await lab.as(laptop).increment()
    expect((await lab.snapshot()).count).toBe(3n)
  } finally { await lab.close() }
})

test('removing the approver suspends access, restoring it respects explicit revocation', async () => {
  const owner = newKey(), approver = newKey(), key = newKey()
  const lab = await sandbox(owner, await compileCounter())
  try {
    const admin = lab.as(owner), session = lab.as(key)
    await admin.addAdmin(approver.address)
    await lab.as(approver).approve(key.address, 'https://lab.test', Math.floor(Date.now() / 1000) + 900)
    await session.increment()
    await admin.removeAdmin(approver.address)
    const suspended = await lab.snapshot()
    expect(suspended.sessions[0]).toMatchObject({ approvedBy: approver.address, canIncrement: false, revoked: false })
    await expect(session.increment()).rejects.toThrow()
    await expect(lab.as(approver).increment()).rejects.toThrow()
    expect((await lab.snapshot()).count).toBe(1n)
    await admin.addAdmin(approver.address)
    expect((await lab.snapshot()).sessions[0]?.canIncrement).toBe(true)
    await session.increment()
    await admin.revoke(key.address)
    await admin.removeAdmin(approver.address)
    await admin.addAdmin(approver.address)
    await expect(session.increment()).rejects.toThrow()
    const final = await lab.snapshot()
    expect(final.sessions[0]).toMatchObject({ canIncrement: false, revoked: true })
    expect(final.count).toBe(2n)
  } finally { await lab.close() }
})

test('the initial admin can step down, lose write access and rejoin', async () => {
  const first = newKey(), next = newKey(), session = newKey()
  const lab = await sandbox(first, await compileCounter())
  try {
    await lab.as(first).approve(session.address, 'https://lab.test', Math.floor(Date.now() / 1000) + 900)
    await lab.as(first).addAdmin(next.address)
    await lab.as(first).removeAdmin(first.address)
    const snapshot = await lab.snapshot()
    expect(snapshot.admins).toEqual([next.address])
    expect(snapshot.sessions[0]?.canIncrement).toBe(false)
    await expect(lab.as(first).increment()).rejects.toThrow()
    await expect(lab.as(first).addAdmin(first.address)).rejects.toThrow()
    await expect(lab.as(next).removeAdmin(next.address)).rejects.toThrow()
    await lab.as(next).increment()
    await lab.as(next).addAdmin(first.address)
    await lab.as(session).increment()
    expect((await lab.snapshot()).count).toBe(2n)
  } finally { await lab.close() }
})
