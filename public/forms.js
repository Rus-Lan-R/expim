import { fees } from './metrics.js'
import { date } from './format.js'
import { dateField, readDay } from './calendar.js'

function moneyInput(name, label, required = false) {
  return `<label>${label}, ₽<input name="${name}" type="text" inputmode="decimal" placeholder="0"
    pattern="[0-9]{1,7}([.,][0-9]{1,2})?" title="До 7 цифр и до 2 знаков после запятой" ${required ? 'required' : ''}></label>`
}

export function newOperation(data, to, initialType) {
  return `<form id="operation">
    <div class="choice">
      <label><input type="radio" name="type" value="sale" ${initialType === 'sale' ? 'checked' : ''}>Продажа</label>
      <label><input type="radio" name="type" value="receipt" ${initialType === 'receipt' ? 'checked' : ''}>Поступление</label>
    </div>
    <div class="fields">
      <div class="operation-date">
        <label for="date">Дата</label>
        ${dateField('date', to)}
        <div class="calendar" id="calendar" hidden></div>
      </div>
      <div class="select-field">
        <label for="productId" id="productId-label">Товар</label>
        <select name="productId" id="productId">
          ${data.products.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}
        </select>
      </div>
      <label>Количество, шт.<input name="quantity" type="number" inputmode="numeric" required value="1" min="1" max="10000"></label>
      ${moneyInput('price', 'Цена за единицу', true)}
    </div>
    <fieldset ${initialType === 'receipt' ? 'hidden disabled' : ''}>
      <div class="select-field">
        <label for="market" id="market-label">Площадка</label>
        <select name="market" id="market">
          <option value="Ozon">Ozon</option>
          <option value="WB">Wildberries</option>
        </select>
      </div>
      <h3>Расходы на всю продажу</h3>
      <div class="fields three">${Object.entries(fees).map(([key, label]) => moneyInput(key, label)).join('')}</div>
    </fieldset>
    <p role="alert"></p>
    <div class="actions"><button type="button" class="btn" data-action="close">Отмена</button>
      <button class="btn primary">Сохранить</button></div>
  </form>`
}

function kopecks(text) {
  const [whole, fraction = ''] = (text || '0').split(/[.,]/)
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function readOperation(form) {
  const row = Object.fromEntries(new FormData(form))
  row.date = readDay(form.elements.date)
  row.quantity = Number(row.quantity)
  row.productId = Number(row.productId)
  row.price = kopecks(row.price)
  if (row.type === 'sale') {
    for (const key of Object.keys(fees)) row[key] = kopecks(row[key])
  }
  return row
}

export function periodLabel(from, to) {
  if (from === to) return date(to)
  const left = date(from)
  const right = date(to)
  return (left.slice(6) === right.slice(6) ? left.slice(0, 5) : left) + ' — ' + right
}
