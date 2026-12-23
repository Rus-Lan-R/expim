const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M4 6h16 M4 12h16 M4 18h16',
  box: 'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  undo: 'M3 4v6h6 M3 10a9 9 0 1 1 2 8',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4 M17 3v4 M3 11h18',
  plus: 'M12 5v14 M5 12h14',
  down: 'm6 9 6 6 6-6',
  arrow: 'M5 19 19 5 M6 5h13v13',
  next: 'm9 6 6 6-6 6',
  prev: 'm15 6-6 6 6 6',
  right: 'M4 12h16m-6-6 6 6-6 6',
  check: 'm4 12 5 5L20 6',
  close: 'm6 6 12 12 M6 18 18 6',
  trend: 'm3 17 7-7 4 4 7-8 M15 6h6v6',
  wallet: 'M20 8V6H5a2 2 0 0 1 0-4h12v4 M3 4v14q0 2 2 2h15v-5 M21 10h-5a2.5 2.5 0 0 0 0 5h5z',
  receipt: 'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z M9 8h6 M9 12h4',
  bars: 'M5 20v-7 M12 20V4 M19 20V9',
  back: 'M20 12H4m6-6-6 6 6 6',
}

export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const rubles = new Intl.NumberFormat('ru-RU')
const fractional = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 })

export const money = value => (value % 100 ? fractional : rubles).format(value / 100) + ' ₽'
export const shortMoney = value => money(value).length > 9 ? compact.format(value / 100) + ' ₽' : money(value)
export const pct = value => value == null ? '—' : percent.format(value)
export const date = day => day.split('-').reverse().join('.')
export const shortDay = day => date(day).slice(0, 5)
export const color = value => value < 0 ? 'loss' : value > 0 ? 'gain' : ''
export const marketName = name => name === 'WB' ? 'Wildberries' : name
export const marketBadge = name => `<span class="badge ${name}">${name}</span>`
export const empty = message => `<div class="empty">${message}</div>`
export const product = (data, id) => data.products.find(p => p.id === id).name
