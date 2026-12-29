# Access Lab

Each tab runs an in-memory chain with enforced access and a Counter. Reload to discard
the sandbox. Use test wallets only. Local experiments work without a wallet or node.

## Run locally

In the standalone repository, use Bun 1.3.13.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run dev
```

Open http://localhost:5197. For local HTTP, welive.here requires the literal hostname
`localhost`. The platform checkout also supports `make access-lab` from its root.

## How signing works

```ts
const lab = await sandbox(initial, await compileCounter())
try {
  const admin = lab.as(initial)
  await admin.increment()
  await admin.addAdmin(laptop.address)
  await lab.as(laptop).increment()
} finally {
  await lab.close()
}
```

The sandbox determines where the call runs. Binding a signer determines who sends it.
The contracts decide whether the signer can perform the action. See
[the executable scenarios](scenario.test.ts) for delegation, revocation and removal.

## Smallest working example

Run `bun members.ts` to try two signers without a browser.
The [script](members.ts) uses public packages only. It creates a sandbox, binds
the same actions to two accounts, then checks the membership after each write.

## Switch signers

Selecting a key binds the Lab commands locally with `lab.as(signing.select(source))`.
Only an action such as `commands.increment()` opens a wallet for approval. Switch keys
while the approval is open to cancel it. Returning to the same key requires a fresh
approval. Switching cannot undo a transaction already submitted to the chain.

## Try delegation

1. Select **Increment +1** with the initial key.
2. Select **Approve session**. Expand the operation to see the actual grant.
3. Select the new session with the chevron, then increment. The key has 15 minutes of
   write access to this Counter's `increment()` selector.
4. Select the initial key and revoke the session. Switch back and try to increment again.
   The node should refuse the request and the count should stay unchanged.
5. Add a local key. In **Admins**, choose that key and select **Grant admin** as the initial key.
   The panel lists the on-chain KeyGroup. Any admin can be removed once another key joins.
   Use **Remove admin** to remove a key you added. It stays available in **Signers**.
   Session keys are excluded from the membership picker.

To test delegated access, select the new administrator and approve another session.
Switch back to the initial key and remove the new administrator. Its session changes to
**Suspended**. Try an increment with that session. Restore the administrator to
resume the unexpired grant. Revoke the session to keep it disabled across later
membership changes. The KeyGroup prevents removing the last admin.

For the external variant, start welive.here on localhost port 5396 or check the
configured wallet destination before connecting. Choose **welive.here**, connect and
share a test key. With the initial key selected, **Grant admin** to that key. Select the wallet
key and approve a session. Select the session and increment several times. No wallet
window should open for those increments. An admin can manage the entire sandbox.
Granting admin rights and approving a session are separate transactions.

## Boundaries

- `scenario.ts` composes `MyChain.sandbox({ admin: initial })`, Daisy prepared calls and the existing
  KeyGroups and Sessions bindings. The Counter uses the chain's default submit
  group. The Lab sets the default read group to Everyone so the display keeps working
  after removing the initial key. Submission and deployment still default to Admins.
- The SDK's `actions(chain, methods)` supplies `lab.as(account)`. It binds the
  Counter method and the prepared group and session changes to the chosen writer.
  The same account signs the nonce request, transaction and submission.
  The observer reads the display independently of the selected writer.
- `wallet.ts` resolves the wallet and passes it to the SDK’s `walletSender`. MyChain Wallet opens sign-in to create or select an identity. welive.here shares a selected public key.
  The inspector shows selected fields at the wallet boundary. It omits raw signatures,
  request bodies and grant tokens. It is not a count of OS prompts or passkey taps.
- `main.ts` owns only this tab's keys, selection and presentation. Connecting a wallet
  and selecting a key leave chain state unchanged. Each external write opens its own
  wallet connection. A single grant scoped to the chain, contract and selector covers
  the nonce request, transaction and submission. The Lab revokes it when the call ends.
  The local welive.here signer asks twice for this grant. Preparing the transaction
  allows one nonce read. Signing authorizes one submission containing exactly
  those signed bytes. Other wallets may require confirmation for each signature.

## Checks and Pages

Run these commands from the application directory.

```sh
bun run typecheck
bun run test
bun members.ts
bun run build
bun run e2e
```

The browser test uses local Chrome by default. For Playwright Chromium, run
`bunx playwright install chromium` and `CI=true bun run e2e`. Set `ACCESS_DIST=dist`
to test the exact build served under `/mychain-access/`.

For standalone deployment select GitHub Actions as the Pages source. The workflow
checks pull requests and deploys the tested `dist/` from the default branch.
The repository includes the SDK package archives in `vendor/` and their relative
paths in the lockfile. Only the site assets are uploaded.

The platform maintains separate integration tests against the reference wallet
and welive.here. They cover cancellation, denial, switching during approval and
session writes without further wallet prompts.
