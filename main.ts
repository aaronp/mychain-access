import { newKey } from '@mychain/signer'
import type { Address, Hex, LocalAccount } from 'viem'
import { createSenderSelection } from '@mychain/wallet'
import { sandbox } from './scenario'
import { providers, identify, readCounter, useWallet } from './wallet'
declare const COUNTER_BYTECODE: Hex
const initial = newKey()
const lab = await sandbox(initial, COUNTER_BYTECODE).catch(error => {
  status('Could not deploy the sandbox. Reload to try again.', true)
  throw error
})
type Provider = Awaited<ReturnType<typeof providers>>[number]
type Key = { name: string; address: Address } & ({ account: LocalAccount } | { provider: Provider })
const keys: Key[] = [{ name: 'Initial key', address: initial.address, account: initial }]
const signing = createSenderSelection(lab)
let operation: { title: string; log: ReturnType<typeof record> } | undefined
function select(key: Key) {
  const sender = signing.select('account' in key ? key.account : {
    address: key.address,
    send(to, data, signal) {
      if (!operation) throw Error('No active operation')
      status('Review the request in ' + key.name + '.')
      return useWallet(key.provider, key.address, lab, operation.title, operation.log, to, data, signal)
    },
  })
  return { key, commands: lab.as(sender) }
}
let active = select(keys[0]!)
let state = await lab.snapshot()
function get(id: string) { return document.getElementById(id)! }
function element(tag: string, text = '', style = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = style
  return node
}
function button(label: string, click: () => void) {
  const node = element('button', label)
  node.onclick = click
  return node
}
const short = (address: Address) => address.slice(0, 8) + '…' + address.slice(-6)
const label = (address: Address) => keys.find(key => key.address === address)?.name ?? short(address)
function record(title: string, signer: string) {
  const row = element('details')
  const summary = element('summary', title)
  summary.append(element('small', signer))
  row.append(summary)
  get('log').prepend(row)
  get('inspect').hidden = false
  return (name: string, data: object) => {
    if (name === 'Error') summary.classList.add('error')
    const json = JSON.stringify(data, (_, value) => typeof value === 'bigint' ? value.toString() : value, 2)
    row.append(element('pre', name + '\n' + json))
  }
}
function status(text: string, failed = false) {
  get('status').textContent = text
  get('status').classList.toggle('error', failed)
}
async function run(title: string, task: (log: ReturnType<typeof record>) => Promise<void>, provider?: Provider) {
  if (operation) return
  const log = record(title, provider?.name ?? active.key.name)
  operation = { title, log }
  const controls = get('lab').querySelectorAll<HTMLElement>('#actions, #new, #providers, #connect, #request, #clear')
  controls.forEach(control => control.inert = true)
  status(title + '…')
  try {
    await task(log)
    status(title + ' completed.')
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Operation failed'
    const denied = title === 'Counter.increment()' && reason.includes("can't write to")
    status(denied ? 'The chain denied this increment. Check the signer’s Counter permissions.' : reason, true)
    log('Error', { reason })
  } finally {
    operation = undefined
    controls.forEach(control => control.inert = false)
    render()
  }
}
type Commands = ReturnType<typeof lab.as>
function write(title: string, send: (commands: Commands) => Promise<Hex>, added?: Key) {
  const { key, commands } = active
  return run(title, async log => {
    log('Sender', { address: key.address, chain: lab.id })
    const hash = await send(commands)
    log('Mined', { hash })
    if (added) keys.push(added)
    const before = state
    state = await lab.snapshot()
    log('Counter', { before: before.count, after: state.count })
    if (before.admins.length !== state.admins.length) {
      log('Admin group', { before: before.admins, after: state.admins })
      for (const session of state.sessions) {
        const previous = before.sessions.find(s => s.key === session.key)
        if (previous && previous.canIncrement !== session.canIncrement)
          log('Session.allows · increment()', { key: session.key, approvedBy: session.approvedBy,
            before: previous.canIncrement, after: session.canIncrement, revoked: session.revoked })
      }
    }
    if (added) log('Session', state.sessions.find(s => s.key === added.address) ?? { status: 'Missing' })
  })
}
function render() {
  get('count').textContent = String(state.count)
  get('current').textContent = 'Signing as ' + active.key.name + ' · ' + short(active.key.address)
  get('keys').replaceChildren()
  for (const key of keys) {
    const row = element('div', '', 'row')
    const pick = button('', () => {
      if (key === active.key) return
      active = select(key)
      status('Current signer changed locally.')
      render()
    })
    pick.className = 'key'
    pick.setAttribute('aria-pressed', String(key === active.key))
    const admin = state.admins.includes(key.address)
    pick.append(element('strong', key.name + (admin ? ' · Admin' : '')), element('small', short(key.address)))
    pick.title = key.address
    row.append(pick)
    get('keys').append(row)
  }
  renderCounterAccess()
  renderAdmins()
  renderSessions()
}

const candidate = get('candidate') as HTMLSelectElement
const grant = get('grant') as HTMLButtonElement
// Keep unauthorized calls available as an explicit experiment. The chain still decides.
function renderCounterAccess() {
  const key = active.key
  const session = state.sessions.find(s => s.key === key.address)
  const allowed = state.admins.includes(key.address) ||
    (session?.canIncrement && Number(session.expiry) > Date.now() / 1000)
  const increment = get('increment')
  increment.textContent = allowed ? 'Increment +1' : 'Increment (test denial)'
  increment.classList.toggle('primary', !!allowed)
  get('access-help').hidden = !!allowed
  if (allowed) return
  const admin = keys.find(k => state.admins.includes(k.address))
  const setup = get('setup')
  setup.hidden = !!session || !admin
  if (session) {
    get('access-note').textContent = 'This session is inactive. Choose an admin to approve a new session.'
    return
  }
  get('access-note').textContent = key.name + ' cannot increment this Counter. ' + (admin
    ? 'Switch to ' + admin.name + ' to review and grant admin rights to this key.'
    : 'Choose an existing admin to grant access.')
  setup.onclick = () => {
    if (!admin) return
    active = select(admin)
    render()
    candidate.value = key.address
    status('Signing as ' + admin.name + '. Choose Grant admin, then select ' + key.name + ' again.')
    grant.focus()
  }
}

function renderAdmins() {
  const members = get('members')
  members.replaceChildren()
  for (const address of state.admins) {
    const key = keys.find(k => k.address === address)
    const row = element('div', '', 'row')
    const identity = element('div')
    identity.append(element('strong', key?.name ?? 'Admin key'), element('code', short(address)))
    identity.title = address
    row.append(identity)
    if (state.admins.length === 1) row.append(element('small', 'Last admin'))
    else {
      const remove = button('Remove admin', () => write('Remove admin · ' + address, c => c.removeAdmin(address)))
      remove.classList.add('error')
      row.append(remove)
    }
    members.append(row)
  }
  const previous = candidate.value
  const eligible = keys.filter(k => !state.admins.includes(k.address) && !state.sessions.some(s => s.key === k.address))
  candidate.replaceChildren(...eligible.map(k => new Option(k.name + ' · ' + short(k.address), k.address)))
  if (eligible.some(k => k.address === previous)) candidate.value = previous
  if (!eligible.length) candidate.add(new Option('Create a local key or connect a wallet', ''))
  grant.disabled = candidate.disabled = !eligible.length
  grant.onclick = () => {
    const key = eligible.find(k => k.address === candidate.value)
    if (key) void write('Grant admin · ' + key.address, c => c.addAdmin(key.address))
  }
}

function renderSessions() {
  get('sessions').replaceChildren()
  for (const session of state.sessions) {
    const remaining = Number(session.expiry) - Math.floor(Date.now() / 1000)
    const status = session.revoked ? 'Revoked' : remaining <= 0 ? 'Expired'
      : !session.canIncrement ? 'Suspended' : Math.ceil(remaining / 60) + ' min left'
    const row = element('div', '', 'row')
    row.append(element('strong', label(session.key)), element('small', status + ' · by ' + label(session.approvedBy), status === 'Suspended' ? 'error' : ''))
    if (!session.revoked && remaining > 0) row.append(button('Revoke', () =>
      write('Revoke ' + label(session.key), c => c.revoke(session.key))))
    get('sessions').append(row)
  }
}
get('increment').onclick = () => write('Counter.increment()', c => c.increment())
get('approve').onclick = () => {
  const account = newKey()
  const key = { name: 'Session ' + (state.sessions.length + 1), account, address: account.address }
  const expiry = Math.floor(Date.now() / 1000) + 900
  void write('Approve ' + key.name + ' for increment() · 15 min', c => c.approve(key.address, location.origin, expiry), key)
}
let next = 1
get('new').onclick = () => {
  const account = newKey()
  keys.push({ name: 'Local key ' + next++, account, address: account.address })
  render()
}
get('inspect').onclick = () => {
  const latest = get('log').querySelector('details')
  if (!latest) return
  latest.open = true
  latest.querySelector('summary')?.focus()
  latest.scrollIntoView({ block: 'start' })
}
get('clear').onclick = () => {
  get('log').replaceChildren()
  get('inspect').hidden = true
}
get('chain').textContent = lab.id
get('contract').textContent = short(lab.increment.to)
get('contract').title = lab.increment.to
get('admin-group').textContent = 'KeyGroup · ' + short(lab.admins)
get('admin-group').title = lab.admins
record('Deploy Counter', active.key.name)('Sandbox', { chain: lab.id, counter: lab.increment.to, selector: lab.increment.selector,
  sessions: lab.sessions, adminGroup: lab.admins, members: state.admins })
render()
get('lab').hidden = false
status('Sandbox ready. Increment directly or approve a session and select its key.')
setInterval(() => { renderSessions(); renderCounterAccess() }, 60_000)
const steps = document.querySelectorAll<HTMLButtonElement>('.guide button')
for (const step of steps) step.onclick = () => {
  for (const item of steps) {
    item.setAttribute('aria-pressed', String(item === step))
    get(item.getAttribute('aria-controls')!).hidden = item !== step
  }
}
const list = get('providers') as HTMLSelectElement
providers().then(options => {
  for (const provider of options) list.add(new Option(provider.name, provider.url))
  const connect = get('connect') as HTMLButtonElement
  connect.disabled = !options.length
  const request = get('request') as HTMLButtonElement
  const answer = get('answer')
  function changeProvider() {
    const provider = options[list.selectedIndex]
    answer.replaceChildren()
    request.disabled = !provider?.signIn
    get('scope').textContent = provider?.signIn
      ? 'Ask for count() for five minutes with a fresh key. Approval may deploy a Counter on the chosen chain.'
      : 'This signer only shares keys and signs. Choose a full wallet to request a contract.'
    if (!provider) return
    connect.onclick = () => run('Connect ' + provider.name, async log => {
      const address = await identify(provider, lab.id, log)
      if (!keys.some(key => key.address === address)) keys.push({ name: provider.name, provider, address })
    }, provider)
    request.onclick = () => run('Request count() from ' + provider.name, async log => {
      answer.replaceChildren()
      const result = await readCounter(provider, log)
      answer.append(element('strong', 'Wallet count · ' + result.value), element('code', result.uri),
        element('code', 'Counter · ' + result.address))
    }, provider)
  }
  list.onchange = changeProvider
  changeProvider()
}).catch(() => list.add(new Option('Wallet directory unavailable')))
