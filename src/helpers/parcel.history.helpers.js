// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { buildParcelEditLocation } from '@/helpers/parcel.navigation.helpers.js'
import { formatDateTime } from '@/helpers/date.formatters.js'

import { CheckStatusCode } from './check.status.code.js'

const fieldLabels = {
  StatusId: 'Статус посылки',
  CheckStatus: 'Статус проверки',
  StopWordIds: 'Стоп-слова и фразы',
  FeacnPrefixIds: 'Запреты по ТН ВЭД',
  KeyWordIds: 'Ключевые слова и фразы',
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

function formatAssociations(value, names) {
  let ids
  try {
    ids = JSON.parse(value)
  } catch {
    // Older or unrecognized values remain visible verbatim.
    return value
  }
  if (!Array.isArray(ids) || !ids.every(Number.isSafeInteger)) return value
  return ids.length ? ids.map(id => names?.get(id) || '№' + id).join(', ') : 'нет'
}

function formatValue(field, value, lookups) {
  if (value === null || value === undefined || value === '') return 'не указано'
  if (field === 'StatusId') return lookups?.StatusId?.get(Number(value)) || 'Статус №' + value
  if (field === 'CheckStatus' && /^-?\d+$/.test(value)) {
    const code = Number(value)
    if (code >= -0x80000000 && code <= 0xffffffff) return CheckStatusCode.fromInt(code).toString(true)
  }
  if (['StopWordIds', 'FeacnPrefixIds', 'KeyWordIds'].includes(field)) {
    return formatAssociations(value, lookups?.[field])
  }
  if (field === 'WbOutcome') return ({ accepted: 'Передан', duplicate: 'Уже передан', rejected: 'Отклонён', simulated: 'Имитирован' })[value] || value
  return ['WbStatusAt', 'WbReceivedAt', 'WbSimulatedAt'].includes(field) ? formatDateTime(value) : value
}

export function formatParcelHistoryChange(change, lookups) {
  const label = Object.hasOwn(fieldLabels, change.field) ? fieldLabels[change.field] : change.field
  const value = formatValue(change.field, change.newValue, lookups)
  if (change.oldValue === null || change.oldValue === undefined) {
    return label + ': ' + value
  }
  return label + ': ' + formatValue(change.field, change.oldValue, lookups) + ' → ' + value
}
