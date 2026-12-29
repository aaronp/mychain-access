import { MyChain } from '@mychain/sdk/auth'
import { signingUrl } from '@mychain/protocol/authWire'
import { createWallets, popupLink, windowWallet } from '@mychain/wallet'
import type { Wallet } from '@mychain/signer'
import type { Address, Hex } from 'viem'
import { walletSender } from '@mychain/sdk'
import type { sandbox } from './scenario'
import { identityRequest, loadSigners } from '@mychain/wallet/directory'

type Chain = Pick<Awaited<ReturnType<typeof sandbox>>, 'id' | 'evmChainId' | 'sender'>
export const providers = () => loadSigners('./wallets.json')
type Provider = Awaited<ReturnType<typeof providers>>[number]
type Observe = (event: string, details: object) => void

// Observe the typed wallet boundary. Exclude signed bytes, request bodies and grant tokens.
function inspect(wallet: Wallet, log: Observe): Wallet {
  return { ...wallet, async grant(request) {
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
  log('Identity response', result)
  return result.address
}

// Each explicit action owns a short-lived wallet connection.
export async function useWallet(provider: Provider, address: Address, chain: Chain, purpose: string,
  log: Observe, to: Address, data: Hex, selection: AbortSignal) {
  // Older MyChain builds render the approval panel below the full-height identity screen.
  const url = provider.signIn ? new URL('#cards', provider.endpoint).href : signingUrl(provider.endpoint, address)
  const signal = AbortSignal.any([selection, AbortSignal.timeout(300_000)])
  const link = await popupLink(url, signal)()
  try {
    return await bindWallet(windowWallet(async () => link), provider, address, chain, purpose, log, signal).send(to, data)
  } catch (error) {
    signal.throwIfAborted()
    throw error
  } finally { link.close() }
}

export function bindWallet(wallet: Wallet, provider: Provider, address: Address, chain: Chain, purpose: string, log: Observe, signal?: AbortSignal) {
  const wallets = createWallets()
  wallets.register(provider.url, inspect(wallet, log))
  return walletSender(chain, wallets, { walletId: provider.url, key: address, purpose, signal })
}
