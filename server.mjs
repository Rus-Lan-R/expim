import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openLedger } from './server/ledger.mjs'
import { createSessions } from './server/sessions.mjs'

const port = Number(process.env.PORT || 4178)
const host = process.env.HOST || '127.0.0.1'
const sessions = process.env.DEMO_SESSIONS === '1' ? createSessions(process.env.DB_DIR) : null
const ledger = sessions ? null : openLedger(process.env.DB_PATH || fileURLToPath(new URL('./expim.sqlite', import.meta.url)))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}

function requireInput(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { status: 400 })
}

function date(value) {
  requireInput(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value >= '0001-01-01' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().startsWith(value), 'Укажите существующую дату')
  return value
}

function amount(value) {
  requireInput(Number.isInteger(value) && value >= 0 && value <= 999999999,
    'Сумма должна быть от 0 до 9 999 999,99 ₽')
  return value
}

function operation(data) {
  requireInput(data && ['sale', 'receipt'].includes(data.type), 'Выберите тип операции')
  requireInput(Number.isSafeInteger(data.productId), 'Выберите товар')
  requireInput(Number.isInteger(data.quantity) && data.quantity > 0 && data.quantity <= 10000,
    'Количество должно быть от 1 до 10 000 шт.')
  const row = {
    type: data.type, date: date(data.date), productId: data.productId,
    quantity: data.quantity, price: amount(data.price),
  }
  if (data.type === 'sale') {
    requireInput(typeof data.market === 'string', 'Выберите площадку')
    row.market = data.market
    row.commission = amount(data.commission)
    row.logistics = amount(data.logistics)
    row.ads = amount(data.ads)
  }
  return row
}

async function body(req) {
  let text = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    text += chunk
    requireInput(text.length <= 4096, 'Слишком большой запрос')
  }
  try {
    return JSON.parse(text)
  } catch {
    throw Object.assign(new Error('Некорректный JSON'), { status: 400 })
  }
}

createServer(async (req, res) => {
  function run(action, ...args) {
    return sessions ? sessions.run(req, res, action, ...args) : ledger[action](...args)
  }

  function json(status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(value))
  }

  res.setHeader('Cache-Control', 'no-store')
  if (sessions) res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
  try {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    if (req.method === 'GET' && pathname === '/healthz') {
      return json(200, { status: 'ok', revision: process.env.REVISION || 'local' })
    }
    if (req.method === 'GET' && pathname === '/api/report') {
      const from = date(searchParams.get('from') ?? '0001-01-01')
      const to = date(searchParams.get('to') ?? '9999-12-31')
      requireInput(from <= to, 'Дата начала позже даты окончания')
      return json(200, run('report', from, to))
    }

    if (req.method === 'POST') {
      requireInput(req.headers['content-type']?.split(';')[0] === 'application/json', 'Ожидается JSON')
      if (pathname === '/api/operations') {
        run('add', operation(await body(req)))
        return json(201, { ok: true })
      }
      if (pathname === '/api/reset') {
        run('reset')
        return json(200, { ok: true })
      }
    }

    const path = pathname === '/' ? '/index.html' : pathname
    const mime = types[extname(path)]
    if (req.method === 'GET' && mime && /^\/(fonts\/)?[\w-]+\.\w+$/.test(path)) {
      const file = await readFile(new URL('./public' + path, import.meta.url))
      res.writeHead(200, { 'Content-Type': mime })
      return res.end(file)
    }
    json(404, { error: 'Не найдено' })
  } catch (err) {
    if (err.code === 'ENOENT') return json(404, { error: 'Файл не найден' })
    if (err.status) return json(err.status, { error: err.message })
    console.error(err)
    json(500, { error: 'Ошибка сервера. Проверьте журнал запуска.' })
  }
}).listen(port, host, () => console.log(`EXPIM → http://${host}:${port}`))
