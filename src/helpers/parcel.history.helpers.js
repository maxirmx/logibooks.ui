// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { buildParcelEditLocation } from '@/helpers/parcel.navigation.helpers.js'
import { formatDateTime } from '@/helpers/date.formatters.js'

const fieldLabels = {
  WbStatus: 'Статус',
  WbStatusAt: 'Дата и время статуса',
  TrackingNumber: 'Трек-номер',
  WbReceivedAt: 'Дата и время ответа',
  WbSimulatedAt: 'Дата и время имитации',
  WbOutcome: 'Результат передачи',
  WbErrorCode: 'Код ошибки'
}

export function buildParcelHistoryLocation(context) {
  const location = buildParcelEditLocation({ ...context, routeName: 'История посылки' })
  if (typeof context.parcelNumber === 'string' && context.parcelNumber.trim()) {
    location.query.parcelNumber = context.parcelNumber
  }
  return location
}

export function openParcelHistory(router, context) {
  window.open(router.resolve(buildParcelHistoryLocation(context)).href, '_blank', 'noopener,noreferrer')
}

function formatValue(field, value) {
  if (value === null || value === undefined || value === '') return 'не указано'
  if (field === 'WbOutcome') return ({ accepted: 'Передан', duplicate: 'Уже передан', rejected: 'Отклонён', simulated: 'Имитирован' })[value] || value
  return ['WbStatusAt', 'WbReceivedAt', 'WbSimulatedAt'].includes(field) ? formatDateTime(value) : value
}

export function formatParcelHistoryChange(change) {
  const label = Object.hasOwn(fieldLabels, change.field) ? fieldLabels[change.field] : change.field
  const value = formatValue(change.field, change.newValue)
  if (change.oldValue === null || change.oldValue === undefined) {
    return label + ': ' + value
  }
  return label + ': ' + formatValue(change.field, change.oldValue) + ' → ' + value
}
