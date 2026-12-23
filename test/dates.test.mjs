import test from 'node:test'
import assert from 'node:assert/strict'
import { dayCount, monthDays, parseDay, presets, shiftDay, shiftMonth } from '../public/dates.js'

test('Ручной ввод принимает обе записи даты и отсекает несуществующие дни', () => {
  assert.equal(parseDay('29.02.2024'), '2024-02-29')
  assert.equal(parseDay('2026-12-07'), '2026-12-07')
  for (const value of ['31.02.2026', '2025-02-29', '12/01/2026', '0000-12-01', '']) {
    assert.equal(parseDay(value), null)
  }
})

test('Сетка начинается с понедельника, учитывает соседние месяцы и границы годов', () => {
  const days = monthDays('2026-12-07')
  assert.equal(days.length, 42)
  assert.deepEqual([days[0], days[1], days[41]], ['2026-11-30', '2026-12-01', '2027-01-10'])
  assert.equal(monthDays('9999-12-31').at(-1), null)
  assert.equal(shiftDay('0001-01-01', -1), '0001-01-01')
  assert.equal(shiftMonth('9999-12-05', 1), '9999-12-31')
  assert.equal(shiftMonth('2024-01-31', 1), '2024-02-29')
  assert.equal(shiftMonth('2025-03-31', -1), '2025-02-28')
})

test('Быстрые периоды включают обе даты и корректно переходят через Новый год', () => {
  const periods = presets('2026-12-01', '2026-12-07', '2027-01-01')
  assert.deepEqual(periods.map(p => dayCount(p.from, p.to)), [7, 1, 1, 7, 30, 1, 31])
  assert.equal(periods[3].from, '2026-12-26')
  assert.deepEqual(periods[6], { label: 'Прошлый месяц', from: '2026-12-01', to: '2026-12-31' })
})
