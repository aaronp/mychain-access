# Access Lab

Each tab runs an in-memory chain with enforced access and a Counter. Reload to discard
the sandbox. Use test wallets only. Local experiments work without a wallet or node.

## Run locally

In the standalone repository, use Bun 1.3.13.

```sh
make install
make dev
```

Open http://localhost:5197. For local HTTP, welive.here requires the literal hostname
`localhost`. Run `make access-lab` in either checkout. From the platform root this
serves `examples/access-lab` with workspace sources. Use
`make -C workspace/access access-lab` for the separate checkout and its
locked registry packages.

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

## Run the experiments

Each command starts a fresh chain, exercises one capability and checks the result.
Run all three with `make examples` in the standalone repository.

| Command | Source | What to look for |
| --- | --- | --- |
| `make signers` | [Signer selection](signers.ts) | Switching keys retires the old selection without changing membership. |
| `make members` | [KeyGroup](members.ts) | One admin adds another. The new admin can leave the group. |
| `make sessions` | [Delegation](sessions.ts) | A session increments the Counter. It cannot grant admin or write after revocation. |

## Four browser workflows

Use the numbered guides above the sandbox. Each links to TypeScript source.
Choose **Inspect latest** to open the most recent operation.
For a local full wallet, run `make wallet` in the platform checkout and select
**Local wallet**. The welive.here signer supports key sharing and signing.

1. **Public key.** Connect and inspect the identity request and response in
   Operations. A full wallet signs in. A signer can disclose a public key
   without proving control. Neither action changes the sandbox signer or admins.
2. **Contract access.** Request `count()` from a full wallet. Deny once, then
   approve on a test chain. The wallet can deploy a separate Counter. Inspect
   its chain URI, address and method in Operations. The Lab asks for five minutes
   with a fresh in-memory key, reads once and closes the transport. Closing
   the connection leaves any on-chain grant in place until expiry or revocation.
3. **Transaction.** Give the wallet admin rights with the initial key, select
   the wallet and increment. Compare a denial with an approved transaction.
   Only a mined transaction changes the sandbox count.
4. **Session.** Approve a short-lived key and switch to it. Increment twice,
   try to grant admin, then revoke as the approver and retry the increment.

[The sandbox](scenario.ts) binds the Counter and the two access contracts.
[The wallet adapter](wallet.ts) captures the fields shown in Operations.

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

In the standalone repository, `make check` runs typechecking, scenario tests,
examples and the build. `make verify` also runs the browser test. `make pages`
checks registry dependencies and a frozen install. The default browser is Chrome.

Run `make status` to inspect the local version and published tags. See the
[release guide](RELEASING.md) for version bumps, Git publication and Pages setup.

The platform maintains separate integration tests against the reference wallet
and welive.here. They cover cancellation, denial, switching during approval and
session writes without further wallet prompts.
