import { icon } from './format.js'

function decorateSelect(select) {
  const field = select.closest('.select-field')
  const name = select.name
  const caption = option => {
    const mark = name === 'market'
      ? `<span aria-hidden="true" class="market-mark ${option.value}">${option.value === 'WB' ? 'WB' : 'OZ'}</span>`
      : icon('box')
    return `<span class="option-name">${mark}<span>${option.innerHTML}</span></span>`
  }

  // Значение для FormData остаётся в исходном select.
  select.hidden = true
  select.removeAttribute('id')
  field.insertAdjacentHTML('beforeend', `
    <button id="${name}" type="button" class="select-trigger" role="combobox"
      aria-expanded="false" aria-controls="${name}-options" aria-labelledby="${name}-label">
      ${caption(select.selectedOptions[0])}${icon('down')}
    </button>
    <div id="${name}-options" role="listbox" aria-labelledby="${name}-label" hidden>
      ${Array.from(select.options, (option, index) => `
        <div role="option" id="${name}-option-${index}" aria-selected="${option.selected}">
          ${caption(option)}${icon('check')}
        </div>`).join('')}
    </div>`)

  const trigger = field.querySelector('.select-trigger')
  const list = field.querySelector('[role=listbox]')
  const options = Array.from(list.children)
  let active = select.selectedIndex

  function highlight(index) {
    active = Math.max(0, Math.min(index, options.length - 1))
    options.forEach((option, i) => option.classList.toggle('highlighted', i === active))
    trigger.setAttribute('aria-activedescendant', options[active].id)
    options[active].scrollIntoView({ block: 'nearest' })
  }

  function open() {
    trigger.focus({ preventScroll: true })
    trigger.setAttribute('aria-expanded', 'true')
    list.hidden = false
    const box = trigger.getBoundingClientRect()
    const dialog = field.closest('dialog').getBoundingClientRect()
    const below = dialog.bottom - box.bottom
    list.classList.toggle('above', below < list.offsetHeight + 12 && box.top - dialog.top > below)
    highlight(select.selectedIndex)
  }

  function close() {
    list.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    trigger.removeAttribute('aria-activedescendant')
  }

  function choose(index) {
    select.selectedIndex = index
    options.forEach((option, i) => option.setAttribute('aria-selected', i === index))
    trigger.innerHTML = caption(select.options[index]) + icon('down')
    close()
    trigger.focus({ preventScroll: true })
    select.dispatchEvent(new Event('input', { bubbles: true }))
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }

  trigger.addEventListener('click', () => list.hidden ? open() : close())
  list.addEventListener('mousedown', event => event.preventDefault())
  list.addEventListener('click', event => {
    const option = event.target.closest('[role=option]')
    if (option) choose(options.indexOf(option))
  })
  trigger.addEventListener('keydown', event => {
    const key = event.key
    if (key === 'Escape' && !list.hidden) {
      event.preventDefault()
      close()
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      if (list.hidden) open()
      else choose(active)
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      event.preventDefault()
      if (list.hidden) open()
      if (key === 'Home') highlight(0)
      else if (key === 'End') highlight(options.length - 1)
      else highlight(active + (key === 'ArrowDown' ? 1 : -1))
    } else if (key === 'Tab') close()
  })

  return event => {
    if (!list.hidden && !field.contains(event.target)) close()
  }
}

export function attachSelects(form) {
  const dialog = form.closest('dialog')
  const controller = new AbortController()
  const options = { signal: controller.signal }
  for (const select of form.querySelectorAll('select')) {
    const dismiss = decorateSelect(select)
    dialog.addEventListener('pointerdown', dismiss, options)
    dialog.addEventListener('focusin', dismiss, options)
  }
  dialog.addEventListener('close', () => controller.abort(), { once: true })
}
