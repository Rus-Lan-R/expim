import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSessions } from '../server/sessions.mjs'

function fixture(t, options) {
  const dir = mkdtempSync(join(tmpdir(), 'expim-sessions-'))
  let sessions = createSessions(dir, options)
  t.after(() => { sessions.close(); rmSync(dir, { recursive: true }) })
  function client() {
    const headers = {}
    const res = { setHeader(name, value) {
      assert.equal(name, 'Set-Cookie')
      assert.match(value, /^__Host-expim=.+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400$/)
      headers.cookie = value.split(';')[0]
    } }
    return {
      headers,
      run: (...args) => sessions.run({ headers }, res, ...args),
    }
  }
  return {
    client,
    files: () => readdirSync(dir).filter(f => f.endsWith('.sqlite')),
    restart() { sessions.close(); sessions = createSessions(dir, options) },
  }
}

const receipt = { type: 'receipt', date: '2026-12-02', productId: 1, price: 90025, quantity: 2 }

test('Два посетителя независимо меняют данные и сбрасывают демо после перезапуска', t => {
  const demo = fixture(t)
  const a = demo.client()
  const b = demo.client()
  const initial = a.run('report')
  assert.deepEqual(b.run('report'), initial)
  assert.notEqual(a.headers.cookie, b.headers.cookie)
  assert.equal(demo.files().length, 0)
  a.run('add', receipt)
  assert.deepEqual(b.run('report'), initial)
  b.run('add', { ...receipt, price: 80000 })
  demo.restart()
  assert.equal(a.run('report').sales[1].profit, 29975)
  assert.equal(b.run('report').sales[1].profit, 40000)
  a.run('reset')
  assert.deepEqual(a.run('report'), initial)
  assert.equal(b.run('report').sales[1].profit, 40000)
  assert.equal(demo.files().length, 1)
})

test('Запись требует действующую серверную cookie, старые данные удаляются', t => {
  let now = Date.now()
  const demo = fixture(t, { now: () => now })
  const a = demo.client()
  assert.throws(() => a.run('add', receipt), { status: 401 })
  const initial = a.run('report')
  const valid = a.headers.cookie
  a.run('add', receipt)
  a.headers.cookie = valid.slice(0, -1) + (valid.endsWith('a') ? 'b' : 'a')
  assert.throws(() => a.run('reset'), { status: 401 })
  assert.deepEqual(a.run('report'), initial)
  a.headers.cookie = valid
  now += 86400000
  assert.throws(() => a.run('add', receipt), { status: 401 })
  demo.restart()
  assert.equal(demo.files().length, 0)
  assert.deepEqual(a.run('report'), initial)
  assert.notEqual(a.headers.cookie, valid)
})

test('Лимиты сессий и операций не мешают просмотру и сбросу', t => {
  const demo = fixture(t, { maxSessions: 1, maxAdded: 1 })
  const a = demo.client()
  const b = demo.client()
  const initial = a.run('report')
  assert.throws(() => a.run('add', { ...receipt, productId: 9 }), { status: 400 })
  assert.equal(demo.files().length, 0)
  a.run('add', receipt)
  assert.throws(() => a.run('add', receipt), { status: 409 })
  assert.deepEqual(b.run('report'), initial)
  assert.throws(() => b.run('add', receipt), { status: 503 })
  a.run('reset')
  b.run('add', receipt)
  assert.equal(b.run('report').receipts.length, 4)
})
