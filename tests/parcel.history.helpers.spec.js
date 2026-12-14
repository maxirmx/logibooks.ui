/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, expect, it, vi } from 'vitest'
import { buildParcelHistoryLocation, openParcelHistory, formatParcelHistoryChange } from '@/helpers/parcel.history.helpers.js'
import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'

describe('parcel history navigation and labels', () => {
  it.each(['broken', '{}', '[1,null]'])('preserves unreadable association data %s', newValue => {
    expect(formatParcelHistoryChange({ field: 'KeyWordIds', newValue })).toBe('Ключевые слова и фразы: ' + newValue)
  })

  it('keeps unknown and malformed check codes readable', () => {
    expect(formatParcelHistoryChange({ field: 'CheckStatus', oldValue: '-1', newValue: '4294967295' }))
      .toBe('Статус проверки: Статус 0xFFFFFFFF → Статус 0xFFFFFFFF')
    expect(formatParcelHistoryChange({ field: 'CheckStatus', oldValue: '-2147483649', newValue: '4294967296' }))
      .toBe('Статус проверки: -2147483649 → 4294967296')
    expect(formatParcelHistoryChange({ field: 'CheckStatus', oldValue: 'bad', newValue: '65535' }))
      .toBe('Статус проверки: bad → Статус 0x0000FFFF')
  })

  it('preserves safe editor context and normalizes unsafe inputs', () => {
    expect(buildParcelHistoryLocation({
      registerId: 12, parcelId: 3, parcelNumber: '00000-AbC',
      mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/5', boxId: '8'
    })).toEqual({
      name: 'История посылки', params: { registerId: 12, id: 3 },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/5', boxId: '8', parcelNumber: '00000-AbC' }
    })
    expect(buildParcelHistoryLocation({
      registerId: 12, parcelId: 3, mode: 'invalid', returnUrl: '//outside.test', boxId: 'invalid'
    }).query).toEqual({ mode: OP_MODE_PAPERWORK })
  })

  it.each([undefined, null, '', ' \t ', 17])('omits an unavailable parcel number %s', parcelNumber => {
    expect(buildParcelHistoryLocation({ registerId: 12, parcelId: 3, parcelNumber }).query)
      .toEqual({ mode: OP_MODE_PAPERWORK })
  })

  it('opens the resolved internal route in a separate tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const router = { resolve: vi.fn().mockReturnValue({ href: '/registers/12/parcels/3/history' }) }
    openParcelHistory(router, { registerId: 12, parcelId: 3 })
    expect(router.resolve).toHaveBeenCalledWith(buildParcelHistoryLocation({ registerId: 12, parcelId: 3 }))
    expect(open).toHaveBeenCalledWith('/registers/12/parcels/3/history', '_blank', 'noopener,noreferrer')
    open.mockRestore()
  })

  it.each([['TrackingNumber','0001','Трек-номер: 0001'], ['WbOutcome','accepted','Результат передачи: Передан'],
    ['WbOutcome','simulated','Результат передачи: Имитирован'], ['WbOutcome','duplicate','Результат передачи: Уже передан'], ['WbOutcome','rejected','Результат передачи: Отклонён'],
    ['WbOutcome','future','Результат передачи: future'], ['WbErrorCode','121','Код ошибки: 121']])('formats new WB detail %s %s', (field,newValue,expected) => {
    expect(formatParcelHistoryChange({field,newValue})).toBe(expected)
  })

  it('formats the simulation timestamp distinctly from a WB response', () => {
    const value = '2026-12-13T10:00:00Z'
    expect(formatParcelHistoryChange({ field: 'WbSimulatedAt', newValue: value }))
      .toBe('Дата и время имитации: ' + new Date(value).toLocaleString('ru-RU'))
  })

  it('formats WB fields and preserves unknown fields and old/new values', () => {
    expect(formatParcelHistoryChange({ field: 'WbStatus', newValue: 'BrokerRegistered' }))
      .toBe('Статус: BrokerRegistered')
    expect(formatParcelHistoryChange({ field: 'constructor', oldValue: 'A', newValue: 'B' }))
      .toBe('constructor: A → B')
    expect(formatParcelHistoryChange({ field: '__proto__', newValue: 'B' }))
      .toBe('__proto__: B')
    expect(formatParcelHistoryChange({ field: 'FutureField', oldValue: 'A', newValue: 'B' }))
      .toBe('FutureField: A → B')
    expect(formatParcelHistoryChange({ field: 'FutureField', oldValue: '', newValue: null }))
      .toBe('FutureField: не указано → не указано')
    expect(formatParcelHistoryChange({ field: 'WbStatusAt', oldValue: null, newValue: '2026-12-11T10:00:00Z' }))
      .toBe('Дата и время статуса: ' + new Date('2026-12-11T10:00:00Z').toLocaleString('ru-RU'))
  })
})
