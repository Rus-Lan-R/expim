import { breakdown, fees, summary, total } from './metrics.js'
import { icon, money, shortMoney, pct, color, date, shortDay, product, marketName, empty } from './format.js'

function metric(key, symbol, label, value, caption) {
  return `<button class="panel metric ${key} ${value < 0 ? 'deficit' : ''}" data-action="${key}">
    <span class="metric-name">${icon(symbol)}${label}${icon('arrow')}</span>
    <strong class="${money(value).length > 10 ? 'long' : ''}">${money(value)}</strong>
    <span class="caption">${caption}</span>
  </button>`
}

function cards({ sales, stock }, to) {
  const s = summary(sales)
  const ratio = s.revenue ? pct(s.expenses / s.revenue) + ' от выручки' : 'Нет выручки'
  return `<div class="metrics">
    ${metric('profit', 'trend', 'Прибыль', s.profit, 'Маржинальность <b>' + pct(s.margin) + '</b>')}
    ${metric('revenue', 'wallet', 'Выручка', s.revenue, 'Продано ' + s.quantity + ' шт.')}
    ${metric('expenses', 'receipt', 'Расходы', s.expenses, ratio)}
    ${metric('stock', 'box', 'В остатках', total(stock, 'cost'), total(stock, 'quantity') + ' шт. на ' + date(to))}
  </div>`
}

function chart(sales) {
  if (!sales.length) return empty('В этом периоде нет продаж')
  const days = breakdown(sales, 'date')
  const min = Math.min(0, ...days.map(d => d.profit))
  const max = Math.max(0, ...days.map(d => d.revenue))
  const span = max - min || 1
  const zero = -min / span * 100
  function bar(value, field) {
    const height = Math.abs(value) / span * 100
    return `<span class="bar ${field} ${value < 0 ? 'negative' : ''}"
      style="bottom:${value < 0 ? zero - height : zero}%;height:${height}%">
      <b title="${money(value)}">${shortMoney(value)}</b></span>`
  }
  const multipleYears = days[0].key.slice(0, 4) !== days.at(-1).key.slice(0, 4)
  const wide = days.some(d => shortMoney(d.revenue).length > 7 || shortMoney(d.profit).length > 7)
  return `<div class="chart-scroll ${min < 0 ? 'with-loss' : ''}"><div class="chart ${wide ? 'wide-labels' : ''}" style="--days:${days.length};--zero:${zero}%">
    ${days.map(d => `<button class="day" data-action="day" data-key="${d.key}" title="${date(d.key)}">
      ${bar(d.revenue, 'income')}${bar(d.profit, 'net')}
      <span class="day-label">${multipleYears ? date(d.key) : shortDay(d.key)}</span>
    </button>`).join('')}
  </div></div>`
}

function expenses(sales) {
  const s = summary(sales)
  if (!s.expenses) return empty('В этом периоде нет расходов')
  let offset = 0
  const parts = Object.entries(fees).map(([field, label]) => {
    const value = total(sales, field)
    const share = value / s.expenses
    const start = offset
    offset += share * 100
    return { field, label, value, share, start }
  })
  const [biggest, next] = breakdown(sales, 'market').sort((a, b) => b.expenses - a.expenses)
  const tied = biggest.expenses === next?.expenses
  const label = tied ? 'Расходы площадок равны' :
    (next ? 'Больше всего расходов у ' : 'Расходы на ') + marketName(biggest.key)
  return `<div class="costs">
    <button class="donut" data-action="expenses" aria-label="Расходы по операциям">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        ${parts.map(p => `<circle class="${p.field}" r="52" cx="60" cy="60" pathLength="100"
          stroke-dasharray="${Math.max(0, p.share * 100 - (p.share < 1 ? 0.65 : 0))} 100"
          stroke-dashoffset="-${p.start}"/>`).join('')}
      </svg>
      <b class="${money(s.expenses).length > 8 ? 'long' : ''}" title="${money(s.expenses)}">${shortMoney(s.expenses)}</b><span>Всего</span>
    </button>
    <div class="fees">${parts.map(p => `<button data-action="fee" data-key="${p.field}">
      <i class="dot ${p.field}"></i>${p.label}<b>${money(p.value)}</b><span>${pct(p.share)}</span>
    </button>`).join('')}</div>
  </div>
  <button class="biggest" data-action="${tied ? 'expenses' : 'marketExpenses'}" data-key="${biggest.key}">
    ${label}<b>${tied ? 'по ' : ''}${money(biggest.expenses)}</b>${icon('next')}
  </button>`
}

export function segments(action, selected, labels) {
  return `<div class="segments">${Object.entries(labels).map(([key, label]) =>
    `<button data-action="${action}" data-key="${key}" aria-pressed="${key === selected}">${label}</button>`).join('')}</div>`
}

function figures(s) {
  return `<td data-label="Продано">${s.quantity} шт.</td>
    <td data-label="Выручка">${money(s.revenue)}</td>
    <td data-label="Себестоимость">${money(s.cost)}</td>
    <td data-label="Расходы">${money(s.expenses)}</td>
    <td data-label="Прибыль" class="${color(s.profit)}"><b>${money(s.profit)}</b></td>
    <td data-label="Маржа">${pct(s.margin)}</td>`
}

function performanceTable(data, group) {
  const byProduct = group === 'productId'
  const rows = breakdown(data.sales, group).sort((a, b) => b.profit - a.profit)
  return `<section class="panel">
    <div class="section-head"><h2>Эффективность</h2>
      ${segments('group', group, { productId: 'По товарам', market: 'По площадкам' })}
    </div>
    ${rows.length ? `<table>
      <thead><tr><th>${byProduct ? 'Товар' : 'Площадка'}</th><th>Продано</th><th>Выручка</th>
        <th>Себестоимость</th><th>Расходы</th><th>Прибыль</th><th>Маржа</th><th></th></tr></thead>
      <tbody>${rows.map(row => `<tr data-action="${group}" data-key="${row.key}">
        <td><button class="row-title"><i class="tile ${byProduct ? 'product' : row.key}">${icon(byProduct ? 'box' : 'bars')}</i>
          ${byProduct ? product(data, row.key) : marketName(row.key)}</button></td>
        ${figures(row)}<td class="end">${icon('next')}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td>Итого</td>${figures(summary(data.sales))}<td class="end"></td></tr></tfoot>
    </table>` : empty('Продаж нет. Выберите другой период или добавьте продажу.')}
  </section>`
}

export function overview(data, to, group) {
  return `${cards(data, to)}
    <div class="charts">
      <section class="panel">
        <div class="section-head">
          <h2>Продажи по дням</h2>
          <div class="legend"><i class="dot income"></i>Выручка<i class="dot net"></i>Прибыль</div>
        </div>
        ${chart(data.sales)}
      </section>
      <section class="panel">
        <div class="section-head"><h2>Структура расходов</h2></div>
        ${expenses(data.sales)}
      </section>
    </div>
    ${performanceTable(data, group)}`
}
