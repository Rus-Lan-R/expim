import { fees, summary, total } from './metrics.js'
import { date, icon, color, money, pct, product, marketBadge, marketName, empty } from './format.js'
import { segments } from './overview.js'

const line = (label, value, css = '') => `<div class="line ${css}"><span>${label}</span><b>${value}</b></div>`
const units = row => `${row.quantity} × ${money(row.price)}`

function lotLines(lots) {
  return lots.map(lot => line(`№${lot.id} от ${date(lot.date)} · ${units(lot)}`, money(lot.quantity * lot.price), 'sub')).join('')
}

export function inventory(data, to) {
  return `<section class="panel inventory">
    <div class="section-head"><h2>На ${date(to)}</h2><b>${total(data.stock, 'quantity')} шт. · ${money(total(data.stock, 'cost'))}</b></div>
    ${data.stock.map(item => `<div class="stock-row">
      ${line(product(data, item.productId), item.quantity + ' шт. · ' + money(item.cost), 'sum')}
      ${item.lots.length ? lotLines(item.lots) : '<p>Нет остатка на выбранную дату</p>'}
    </div>`).join('')}
  </section>`
}

export function operations(data, type) {
  const sales = data.sales.map(row => ({ ...row, type: 'sale' }))
  const receipts = data.receipts.map(row => ({ ...row, type: 'receipt' }))
  const rows = [...receipts, ...sales].filter(row => type === 'all' || row.type === type)
    .sort((a, b) => b.date.localeCompare(a.date))
  return `<section class="panel">
    <div class="section-head">
      <h2>Журнал операций</h2>
      ${segments('type', type, { all: 'Все', sale: 'Продажи', receipt: 'Поступления' })}
    </div>
    ${rows.length ? `<table><thead><tr>
      <th>Операция</th><th>Дата</th><th>Товар</th><th>Площадка</th>
      <th>Кол-во</th><th>Цена за шт.</th><th>Сумма</th><th></th>
    </tr></thead>
    <tbody>${rows.map(row => `<tr data-action="${row.type}" data-key="${row.id}">
      <td><button class="row-title">${row.type === 'sale' ? 'Продажа' : 'Поступление'} №${row.id}</button></td>
      <td data-label="Дата">${date(row.date)}</td><td data-label="Товар">${product(data, row.productId)}</td>
      <td data-label="Площадка">${row.market ? marketBadge(row.market) : '—'}</td>
      <td data-label="Кол-во">${row.quantity}</td><td data-label="Цена за шт.">${money(row.price)}</td>
      <td data-label="Сумма"><b>${money(row.quantity * row.price)}</b></td>
      <td class="end">${icon('next')}</td></tr>`).join('')}</tbody></table>` : empty('За этот период операций нет')}
  </section>`
}

function saleDetails(data, sale) {
  const s = summary([sale])
  return `<p>${marketBadge(sale.market)} ${product(data, sale.productId)} · ${date(sale.date)}</p>
    ${line('Выручка · ' + units(sale), money(sale.revenue))}
    ${line('Себестоимость по FIFO', money(s.cost), 'sum')}
    ${lotLines(sale.lots)}
    ${line('Расходы', money(s.expenses), 'sum')}
    ${Object.entries(fees).map(([key, label]) => line(label, money(sale[key]), 'sub')).join('')}
    ${line('Прибыль', money(s.profit), 'sum ' + color(s.profit))}
    <p class="formula">${money(s.revenue)} − ${money(s.cost)} − ${money(s.expenses)} = ${money(s.profit)}</p>
    ${line('Маржинальность', pct(s.margin))}`
}

export function details(data, action, key) {
  if (action === 'sale') {
    const sale = data.sales.find(row => row.id === Number(key))
    return ['Продажа №' + key, saleDetails(data, sale)]
  }
  if (action === 'receipt') {
    const r = data.receipts.find(row => row.id === Number(key))
    return ['Поступление №' + key, `<p>${product(data, r.productId)} · ${date(r.date)}</p>` +
      line(units(r), money(r.quantity * r.price), 'sum')]
  }
  const field = { day: 'date', marketExpenses: 'market', market: 'market', productId: 'productId' }[action]
  const filtered = Boolean(field)
  const rows = filtered ? data.sales.filter(row => String(row[field]) === key) : data.sales
  const s = summary(rows)
  const captions = {
    profit: 'Прибыль', expenses: 'Расходы', revenue: 'Выручка',
    market: marketName(key), fee: fees[key], marketExpenses: 'Расходы на ' + marketName(key),
  }
  if (action === 'productId') captions.productId = product(data, Number(key))
  if (action === 'day') captions.day = date(key)
  const expenseView = action === 'expenses' || action === 'marketExpenses'
  const value = sale => {
    if (expenseView) return summary([sale]).expenses
    if (action === 'fee') return sale[key]
    return action === 'revenue' ? sale.revenue : sale.profit
  }
  const totals = action === 'fee' ? line('Всего', money(total(rows, key))) :
    line('Выручка', money(s.revenue)) +
    line('Себестоимость по FIFO', money(s.cost)) +
    line('Расходы', money(s.expenses)) +
    Object.entries(fees).map(([k, label]) => line(label, money(total(rows, k)), 'sub')).join('') +
    line('Прибыль', money(s.profit), 'sum ' + color(s.profit)) +
    line('Маржинальность', pct(s.margin))
  const column = expenseView ? 'Расходы' : filtered ? 'Прибыль' : captions[action]
  return [captions[action], totals + `<h3>${column} по продажам</h3>
    ${rows.map(sale => `<button class="sale-link" data-action="sale" data-key="${sale.id}">
      ${marketBadge(sale.market)}<span>${product(data, sale.productId)}<small>№${sale.id} от ${date(sale.date)}</small></span>
      <b>${money(value(sale))}</b>${icon('next')}
    </button>`).join('') || empty('Нет продаж')}`]
}
