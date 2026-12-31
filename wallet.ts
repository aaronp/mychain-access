import { MyChain } from '@mychain/sdk/auth'
import { type GrantIssuer, withSigningWallet } from '@mychain/wallet'
import type { Address, Hex } from 'viem'
import { newKey } from '@mychain/signer'
import abi from './Counter.sol.abi'
import type { counterArtifact } from './counter'
import { contract, walletSender } from '@mychain/sdk'
import type { sandbox } from './scenario'
import { identityRequest, loadSigners } from '@mychain/wallet/directory'

type Chain = Pick<Awaited<ReturnType<typeof sandbox>>, 'id' | 'evmChainId' | 'sender'>
export const providers = () => loadSigners('./wallets.json')
type Provider = Awaited<ReturnType<typeof providers>>[number]
type Observe = (event: string, details: object) => void

// Observe the typed wallet boundary. Exclude signed bytes, request bodies and grant tokens.
function inspect(wallet: GrantIssuer, log: Observe): GrantIssuer {
  return { async grant(request) {
    log('Grant request', request)
    const grant = await wallet.grant(request)
    log('Grant approved', { address: grant.key.address, scope: grant.scope, mode: grant.mode })
    return { ...grant, signer() {
      const signer = grant.signer()
      return { ...signer, async sign(payload, purpose) {
        if (payload.kind === 'request') {
          const { method, target } = payload.request
          log('Sign request', { method, target })
        } else if (payload.kind === 'transaction') log('Sign transaction', payload.tx)
        const result = await signer.sign(payload, purpose)
        log('Signed', { kind: payload.kind, address: signer.key.address })
        return result
      } }
    } }
  } }
}

export async function identify(provider: Provider, chain: string, log: Observe) {
  const request = identityRequest(provider, chain)
  log('Identity request', request)
  const result = await MyChain.auth(provider.endpoint, request)
  log('Identity response', { kind: result.kind, address: result.address, publicKey: result.publicKey })
  return result.address
}

// Each explicit action owns a short-lived wallet connection.
export async function useWallet(provider: Provider, address: Address, chain: Chain, purpose: string,
  log: Observe, to: Address, data: Hex, selection: AbortSignal) {
  const signal = AbortSignal.any([selection, AbortSignal.timeout(300_000)])
  return withSigningWallet(provider, address, wallet =>
    bindWallet(wallet, provider, address, chain, purpose, log, signal).send(to, data), signal)
}

export function bindWallet(wallet: GrantIssuer, provider: Provider, address: Address, chain: Chain, purpose: string, log: Observe, signal?: AbortSignal) {
  return walletSender(chain, inspect(wallet, log), { walletId: provider.url, key: address, purpose, signal })
}

// The wallet chooses a deployment on its own chain. Never bind this temporary
// reader as the sandbox signer, even if both Counters have the same address.
declare const COUNTER_ARTIFACT: Awaited<ReturnType<typeof counterArtifact>>
export async function readCounter(provider: Provider, log: Observe) {
  if (!provider.signIn) throw Error('Choose a wallet that supports contract requests.')
  const counter = contract({ ...COUNTER_ARTIFACT, abi: abi.Counter })
    .request({ purpose: 'Read the counter once in Access Lab', allow: ['count'] })
  const key = newKey()
  const expiresIn = 300
  log('Contract request', { key: key.address, expiresIn, name: counter.name, codehash: counter.codehash,
    allow: counter.allow, purpose: counter.purpose })
  const grant = await MyChain.auth(provider.endpoint, {
    key, expiresIn, app: { name: 'mychain-access' }, contracts: { counter },
  })
  try {
    const approved = grant.status === 'granted' ? grant.response.contracts.counter : undefined
    const chain = approved && grant.chains[approved.chain]
    const uri = chain?.uri ?? (chain && chain.url !== 'port:' ? chain.url.replace(/\/$/, '') + '/chains/' + chain.chain : undefined)
    log('Contract response', { status: grant.status, error: grant.error?.code, chainURI: uri, chain: chain?.chain,
      access: chain?.access, address: approved?.address, allow: approved?.allow, deployed: approved?.deployed, expiry: grant.expiry })
    if (!chain || !approved?.allow.includes('count') || !grant.contracts.counter)
      throw Error(grant.error?.message ?? 'The wallet did not grant count().')
    const read = await grant.contracts.counter.count()
    if (read.status !== 'ok') throw Error('Could not read the wallet Counter: ' + read.status)
    log('Counter.count()', { value: read.value })
    return { uri: uri ?? chain.chain, address: approved.address, value: read.value }
  } finally {
    grant.fetch?.close()
  }
}
