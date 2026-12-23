const DAY = 86400000
const MIN = Date.parse('0001-01-01')
const MAX = Date.parse('9999-12-31')
const isoDay = ms => new Date(ms).toISOString().slice(0, 10)
const monthStart = iso => iso.slice(0, 8) + '01'

// Только «сегодня» зависит от часового пояса. Остальные даты считаем от полуночи UTC.
export function today() {
  const now = new Date()
  return isoDay(now.getTime() - now.getTimezoneOffset() * 60000)
}

export function parseDay(text) {
  if (typeof text !== 'string') return null
  const iso = text.trim().replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, '$3-$2-$1')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const time = Date.parse(iso)
  return time >= MIN && time <= MAX && isoDay(time) === iso ? iso : null
}

export function shiftDay(iso, delta) {
  return isoDay(Math.max(MIN, Math.min(MAX, Date.parse(iso) + delta * DAY)))
}

export function shiftMonth(iso, delta) {
  const end = new Date(iso)
  const day = end.getUTCDate()
  // Нулевой день следующего месяца — последний день целевого.
  end.setUTCMonth(end.getUTCMonth() + delta + 1, 0)
  if (end < MIN || end > MAX || !Number.isFinite(end.getTime())) return isoDay(delta < 0 ? MIN : MAX)
  end.setUTCDate(Math.min(day, end.getUTCDate()))
  return isoDay(end)
}

export function monthDays(iso) {
  const first = new Date(monthStart(iso))
  const monday = first.getTime() - (first.getUTCDay() + 6) % 7 * DAY
  return Array.from({ length: 42 }, (_, index) => {
    const time = monday + index * DAY
    return time < MIN || time > MAX ? null : isoDay(time)
  })
}

export function dayCount(from, to) {
  return (Date.parse(to) - Date.parse(from)) / DAY + 1
}

export function presets(minDate, maxDate, now = today()) {
  const yesterday = shiftDay(now, -1)
  const start = monthStart(now)
  return [
    { label: 'За всё время', from: minDate, to: maxDate },
    { label: 'Сегодня', from: now, to: now },
    { label: 'Вчера', from: yesterday, to: yesterday },
    { label: 'Последние 7 дней', from: shiftDay(now, -6), to: now },
    { label: 'Последние 30 дней', from: shiftDay(now, -29), to: now },
    { label: 'Этот месяц', from: start, to: now },
    { label: 'Прошлый месяц', from: shiftMonth(start, -1), to: shiftDay(start, -1) },
  ]
}
