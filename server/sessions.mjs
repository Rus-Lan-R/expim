import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openLedger } from './ledger.mjs'

const ttl = 24 * 60 * 60
const cookie = /(?:^|;\s*)__Host-expim=(\d{10}-[a-f0-9]{32})\.([a-zA-Z0-9_-]{43})(?:;|$)/
const filename = /^(\d{10})-[a-f0-9]{32}\.sqlite$/

function reject(status, message) {
  throw Object.assign(new Error(message), { status })
}

export function createSessions(dir, { now = Date.now, maxSessions = 256, maxAdded = 200 } = {}) {
  if (!dir) throw new Error('Для DEMO_SESSIONS=1 укажите DB_DIR на постоянном диске')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const keyPath = join(dir, '.session-key')
  if (!existsSync(keyPath)) writeFileSync(keyPath, randomBytes(32), { mode: 0o600, flag: 'wx' })
  const key = readFileSync(keyPath)
  if (key.length !== 32) throw new Error('Некорректный ключ сессий')
  const sign = id => createHmac('sha256', key).update(id).digest('base64url')
  const seconds = () => Math.floor(now() / 1000)

  // До первого изменения все посетители читают одни и те же исходные данные.
  const demo = openLedger(':memory:')
  const count = report => report.sales.length + report.receipts.length
  const limit = count(demo.report()) + maxAdded

  function sweep() {
    let active = 0
    for (const file of readdirSync(dir)) {
      const match = filename.exec(file)
      if (!match) continue
      if (Number(match[1]) <= seconds()) rmSync(join(dir, file), { force: true })
      else active++
    }
    return active
  }

  function run(req, res, action, ...args) {
    const match = cookie.exec(req.headers.cookie || '')
    const id = match?.[1]
    if (!id || Number(id.slice(0, 10)) <= seconds() ||
        !timingSafeEqual(Buffer.from(sign(id)), Buffer.from(match[2]))) {
      if (action !== 'report') reject(401, 'Сессия демо истекла. Обновите страницу и разрешите cookie.')
      const next = (seconds() + ttl) + '-' + randomBytes(16).toString('hex')
      res.setHeader('Set-Cookie', `__Host-expim=${next}.${sign(next)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`)
      return demo.report(...args)
    }

    const path = join(dir, id + '.sqlite')
    const exists = existsSync(path)
    if (action === 'reset') {
      if (exists) rmSync(path)
      return
    }
    if (!exists && action === 'report') return demo.report(...args)
    if (!exists && sweep() >= maxSessions) reject(503, 'Слишком много активных демо. Попробуйте позже.')

    const ledger = openLedger(path)
    let discard = !exists
    try {
      if (action === 'report') return ledger.report(...args)
      if (count(ledger.report()) >= limit) reject(409, 'Достигнут лимит операций. Сбросьте демо для продолжения.')
      ledger.add(...args)
      discard = false
    } finally {
      ledger.close()
      // Не занимаем место новой сессией после отклонённой первой продажи.
      if (discard) rmSync(path, { force: true })
    }
  }

  sweep()
  const timer = setInterval(sweep, 15 * 60 * 1000).unref()
  return { run, close() { clearInterval(timer); demo.close() } }
}
