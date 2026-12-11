/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, expect, it, vi } from 'vitest'
import { buildParcelHistoryLocation, openParcelHistory, formatParcelHistoryChange } from '@/helpers/parcel.history.helpers.js'
import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'

describe('parcel history navigation and labels', () => {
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

  it('formats WB fields and preserves unknown fields and old/new values', () => {
    expect(formatParcelHistoryChange({ field: 'WbStatus', newValue: 'BrokerRegistered' }))
      .toBe('Статус РВБ: BrokerRegistered')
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
