import { overview } from './overview.js'
import { details, inventory, operations } from './details.js'
import { newOperation, readOperation, periodLabel } from './forms.js'
import { attachCalendar, periodForm, readPeriod } from './calendar.js'
import { attachSelects } from './select.js'
import { icon } from './format.js'

const report = document.querySelector('#report')
const modal = document.querySelector('#modal')
const toast = document.querySelector('#toast')
const titles = { overview: 'Финансовый обзор', operations: 'Операции', stock: 'Остатки на складе' }
const section = () => Object.hasOwn(titles, location.hash.slice(1)) ? location.hash.slice(1) : 'overview'

let data
let period = null
let group = 'productId'
let type = 'all'
let previous
let timeout

for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon)

function notify(message) {
  clearTimeout(timeout)
  toast.textContent = message
  timeout = setTimeout(() => { toast.textContent = '' }, 5000)
}

async function request(path, payload) {
  const response = await fetch('/api/' + path, payload && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

function render() {
  const page = section()
  const from = period?.from ?? data.minDate
  const to = period?.to ?? data.maxDate
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.querySelector('h1').textContent = titles[page]
  document.querySelector('#range').textContent = periodLabel(from, to)
  report.innerHTML = page === 'overview' ? overview(data, to, group)
    : page === 'operations' ? operations(data, type) : inventory(data, to)
  const chart = report.querySelector('.chart-scroll')
  if (chart) chart.scrollLeft = chart.scrollWidth
}

async function load(filter) {
  const query = filter ? '?' + new URLSearchParams(filter) : ''
  data = await request('report' + query)
  period = filter
  render()
}

function show(title, html, back = false) {
  modal.innerHTML = `<div class="dialog-head">
    ${back ? `<button class="quiet" data-action="back" aria-label="Назад">${icon('back')}</button>` : ''}
    <h2 id="heading">${title}</h2>
    <button class="quiet" data-action="close" aria-label="Закрыть">${icon('close')}</button>
  </div>${html}`
  if (!modal.open) modal.showModal()
  else modal.querySelector('button').focus()
  modal.scrollTop = 0
}

async function act(action, key) {
  const to = period?.to ?? data.maxDate
  switch (action) {
    case 'close': return modal.close()
    case 'stock': location.hash = 'stock'; return
    case 'period':
      show('Период отчёта', periodForm(period?.from ?? data.minDate, to, data))
      return attachCalendar(modal.querySelector('form'), !period)
    case 'add':
      show('Новая операция', newOperation(data, to,
        section() === 'stock' || (section() === 'operations' && type === 'receipt') ? 'receipt' : 'sale'))
      attachSelects(modal.querySelector('form'))
      return attachCalendar(modal.querySelector('form'))
    case 'reset':
      return show('Сбросить демо?', `<form id="reset">
        <p>Все добавленные операции удалятся. Останутся три поступления и три продажи из задания.</p>
        <p role="alert"></p><div class="actions">
          <button type="button" class="btn" data-action="close">Отмена</button>
          <button class="btn danger">Сбросить</button>
        </div></form>`)
    case 'group':
    case 'type':
      if (action === 'group') group = key
      else type = key
      render()
      return report.querySelector('[aria-pressed="true"]').focus({ preventScroll: true })
    case 'back':
      return show(...details(data, ...previous))
    default:
      if (action === 'sale' && modal.open) return show(...details(data, action, key), true)
      previous = [action, key]
      return show(...details(data, action, key))
  }
}

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  if (!target || !data) return
  act(target.dataset.action, target.dataset.key).catch(error => notify(error.message))
})

// Браузеры без closedby отправляют клики по фону самому dialog.
if (!('closedBy' in modal)) {
  const outside = event => {
    if (event.target !== modal) return false
    const { left, top, right, bottom } = modal.getBoundingClientRect()
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
  }
  let startedOutside = false
  modal.addEventListener('pointerdown', event => {
    startedOutside = outside(event)
  })
  modal.addEventListener('click', event => {
    if (startedOutside && outside(event)) modal.close()
    startedOutside = false
  })
}

modal.addEventListener('input', event => {
  event.target.form.querySelector('[role="alert"]').textContent = ''
})

modal.addEventListener('change', event => {
  if (event.target.name !== 'type') return
  const fields = modal.querySelector('fieldset')
  fields.hidden = fields.disabled = event.target.value === 'receipt'
})

modal.addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.target
  const submit = form.querySelector('.primary, .danger')
  if (submit.disabled) return
  submit.disabled = true
  try {
    if (form.id === 'period') {
      await load(readPeriod(form))
      modal.close()
      return
    }
    let filter = period
    let message = 'Исходные данные восстановлены'
    if (form.id === 'operation') {
      const row = readOperation(form)
      await request('operations', row)
      message = row.type === 'sale' ? 'Продажа добавлена' : 'Поступление добавлено'
      if (filter && (row.date < filter.from || row.date > filter.to)) {
        filter = { from: row.date < filter.from ? row.date : filter.from, to: row.date > filter.to ? row.date : filter.to }
        message += '. Период расширен до даты операции'
      }
      if (type !== 'all') type = row.type
    } else {
      await request('reset', {})
      filter = null
      type = 'all'
    }
    modal.close()
    await load(filter)
    notify(message)
  } catch (error) {
    if (modal.open) form.querySelector('[role="alert"]').textContent = error.message
    else notify('Изменения сохранены. Обновите страницу, чтобы увидеть отчёт.')
  } finally {
    submit.disabled = false
  }
})

window.addEventListener('hashchange', () => {
  modal.close()
  if (data) render()
  window.scrollTo(0, 0)
})
load(null).catch(error => { report.textContent = 'Не удалось загрузить отчёт. ' + error.message })
