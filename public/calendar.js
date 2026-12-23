import { date, icon } from './format.js'
import { dayCount, monthDays, parseDay, presets, shiftDay, shiftMonth, today } from './dates.js'

const months = 'Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' ')
const week = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const plural = new Intl.PluralRules('ru')
const fullDate = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeZone: 'UTC' })

export function dateField(name, value, label = '') {
  return `<div class="date-field">
    ${label ? `<label for="${name}">${label}</label>` : ''}
    <input type="text" id="${name}" name="${name}" value="${date(value)}" autocomplete="off"
      maxlength="10" placeholder="ДД.ММ.ГГГГ" spellcheck="false" required>
    <button type="button" data-open="${name}" aria-controls="calendar"
      aria-label="${label ? (name === 'from' ? 'Начало периода' : 'Конец периода') : 'Открыть календарь'}"
      ${label ? '' : 'aria-expanded="false"'}>${icon('calendar')}</button>
  </div>`
}

export function periodForm(from, to, data) {
  const options = presets(data.minDate, data.maxDate)
  return `<form id="period">
    <div class="date-pair">
      ${dateField('from', from, 'С')}${icon('right')}${dateField('to', to, 'По')}
    </div>
    <div class="date-layout">
      <div class="presets" role="group" aria-label="Быстрый выбор">
        ${options.map(({ label, from, to }) => `<button type="button" aria-label="${label}" data-start="${from}" data-end="${to}">
          <span>${label.replace('Последние ', '<span class="preset-prefix">Последние </span>')}</span>${icon('check')}</button>`).join('')}
      </div>
      <div class="calendar" id="calendar"></div>
    </div>
    <p role="alert"></p>
    <div class="actions">
      <output aria-live="polite"></output>
      <button type="button" class="btn" data-action="close">Отмена</button>
      <button class="btn primary">Применить</button>
    </div>
  </form>`
}

export function readDay(input) {
  const iso = parseDay(input.value)
  if (!iso) {
    input.focus()
    throw new Error('Укажите существующую дату в формате ДД.ММ.ГГГГ')
  }
  return iso
}

export function readPeriod(form) {
  const from = readDay(form.elements.from)
  const to = readDay(form.elements.to)
  if (to < from) throw new Error('Дата начала позже даты окончания')
  return form.dataset.all === 'true' ? null : { from, to }
}

function daysLabel(n) {
  const word = { one: 'день', few: 'дня', many: 'дней' }[plural.select(n)]
  return `${n} ${word}`
}

export function attachCalendar(form, all = false) {
  const calendar = form.querySelector('.calendar')
  const range = form.id === 'period'
  const start = range ? form.elements.from : form.elements.date
  const end = range ? form.elements.to : start
  const shortcuts = [...form.querySelectorAll('[data-start]')]
  const current = today()
  let cursor = parseDay(start.value)
  let anchor = null
  let editing = null
  let monthView = false
  form.dataset.all = String(all)

  function paint(hover = null) {
    let from = parseDay(start.value)
    let to = parseDay(end.value)
    if (anchor && hover) [from, to] = [anchor, hover].sort()
    for (const button of calendar.querySelectorAll('[data-date]')) {
      const iso = button.dataset.date
      const selected = Boolean(from && to && from <= iso && iso <= to)
      button.classList.toggle('in-range', selected)
      button.classList.toggle('first', iso === from)
      button.classList.toggle('last', iso === to)
      button.setAttribute('aria-pressed', selected)
    }
    if (!range) return
    shortcuts.forEach((button, i) => {
      const active = !anchor && (i === 0 ? form.dataset.all === 'true' :
        form.dataset.all !== 'true' && from === button.dataset.start && to === button.dataset.end)
      button.setAttribute('aria-pressed', active)
    })
    form.querySelector('output').textContent = from && to && from <= to ? daysLabel(dayCount(from, to)) : ''
    for (const input of [start, end]) {
      input.parentElement.classList.toggle('editing', input === editing || (anchor && input === end))
    }
  }

  function draw(focus = false) {
    const year = cursor.slice(0, 4)
    const month = Number(cursor.slice(5, 7)) - 1
    const title = monthView ? year : months[month] + ' ' + year
    const monthGrid = months.map((label, i) => `<button type="button" data-month="${i}"
      aria-pressed="${i === month}">${label}</button>`).join('')
    const dayGrid = () => week.map(day => `<span class="weekday">${day}</span>`).join('') +
      monthDays(cursor).map(iso => iso ? `<button type="button" data-date="${iso}"
        class="cal-day ${iso.slice(0, 7) === cursor.slice(0, 7) ? '' : 'adjacent'}"
        tabindex="${iso === cursor ? 0 : -1}" aria-label="${fullDate.format(new Date(iso))}"
        ${iso === current ? 'aria-current="date"' : ''}><span>${Number(iso.slice(-2))}</span></button>` : '<span></span>').join('')
    calendar.innerHTML = `<div class="month-head">
      <button type="button" data-step="-1" aria-label="Предыдущий ${monthView ? 'год' : 'месяц'}"
        ${year === '0001' && (monthView || month === 0) ? 'disabled' : ''}>${icon('prev')}</button>
      <button type="button" data-view aria-live="polite" aria-expanded="${monthView}">${title}${icon('down')}</button>
      <button type="button" data-step="1" aria-label="Следующий ${monthView ? 'год' : 'месяц'}"
        ${year === '9999' && (monthView || month === 11) ? 'disabled' : ''}>${icon('next')}</button>
    </div>
    <div class="${monthView ? 'month-grid' : 'day-grid'}" role="group" aria-label="${title}">
      ${monthView ? monthGrid : dayGrid()}
    </div>`
    paint()
    if (focus) calendar.querySelector('[tabindex="0"], [data-month][aria-pressed="true"]').focus({ preventScroll: true })
  }

  function hide() {
    if (range) return
    calendar.hidden = true
    form.querySelector('[data-open]').setAttribute('aria-expanded', 'false')
  }

  function open(input) {
    cursor = parseDay(input.value) || cursor
    monthView = false
    editing = input
    anchor = null
    calendar.hidden = false
    if (!range) form.querySelector('[data-open]').setAttribute('aria-expanded', 'true')
    draw()
  }

  function setDates(from, to, isAll = false) {
    start.value = date(from)
    end.value = date(to)
    form.dataset.all = String(isAll)
    form.querySelector('[role="alert"]').textContent = ''
  }

  function choose(iso) {
    cursor = iso
    if (!range) {
      setDates(iso, iso)
      hide()
      form.querySelector('[data-open]').focus()
      return
    }
    if (anchor) {
      setDates(...[anchor, iso].sort())
      anchor = null
    } else if (editing) {
      const other = parseDay((editing === start ? end : start).value)
      if (other && editing === start && iso <= other) setDates(iso, other)
      else if (other && editing === end && iso >= other) setDates(other, iso)
      else setDates(iso, iso)
      editing = null
    } else {
      anchor = iso
      setDates(iso, iso)
    }
    draw(true)
  }

  form.addEventListener('click', event => {
    const target = event.target.closest('button, input')
    if (!target) return
    const key = target.dataset
    if (key.open) {
      if (!range && !calendar.hidden) hide()
      else open(form.elements[key.open])
    } else if (target === start || target === end) {
      open(target)
    } else if (key.start) {
      anchor = editing = null
      monthView = false
      cursor = key.start
      setDates(key.start, key.end, target === shortcuts[0])
      draw()
    } else if (key.date) {
      choose(key.date)
    } else if (key.step) {
      cursor = shiftMonth(cursor, Number(key.step) * (monthView ? 12 : 1))
      draw()
      calendar.querySelector(`[data-step="${key.step}"]`).focus({ preventScroll: true })
    } else if ('view' in key) {
      monthView = !monthView
      draw(true)
    } else if (key.month) {
      cursor = shiftMonth(cursor, Number(key.month) - Number(cursor.slice(5, 7)) + 1)
      monthView = false
      draw(true)
    }
  })

  form.addEventListener('input', event => {
    if (event.target !== start && event.target !== end) return
    form.dataset.all = 'false'
    open(event.target)
  })

  calendar.addEventListener('pointerover', event => {
    if (anchor && event.pointerType === 'mouse') paint(event.target.closest('[data-date]')?.dataset.date)
  })
  calendar.addEventListener('pointerleave', () => { if (anchor) paint() })
  calendar.addEventListener('keydown', event => {
    const day = event.target.dataset.date
    if (!day) return
    const shifts = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (event.key in shifts) cursor = shiftDay(day, shifts[event.key])
    else if (event.key === 'PageUp' || event.key === 'PageDown') cursor = shiftMonth(day, event.key === 'PageUp' ? -1 : 1)
    else return
    event.preventDefault()
    draw(true)
    if (anchor) paint(cursor)
  })

  if (range) draw()
  else {
    form.addEventListener('focusin', e => { if (!e.target.closest('.operation-date')) hide() })
    form.addEventListener('pointerdown', e => { if (!e.target.closest('.operation-date')) hide() })
    form.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || calendar.hidden) return
      e.preventDefault()
      hide()
      form.querySelector('[data-open]').focus()
    })
  }
}
