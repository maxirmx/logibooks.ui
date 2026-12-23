// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { isValidIsoCalendarDate } from './date.validation.js'

// All DTag number format checks, including ДО1, belong here.
const dTagPattern = /^\d{8}\/(?<dTagDate>\d{6})\/\d{7}$/

export function dTagFormatControl(dTag) {
  return getDTagDate(dTag) !== ''
}

export function formatPreviousDo1Number(number) {
  return number?.trim() ? 'Номер ДО1 ' + number : ''
}

export function getDTagDate(dTag) {
  const match = typeof dTag === 'string' && dTagPattern.exec(dTag.trim())
  if (!match) return ''

  const { dTagDate } = match.groups
  const day = dTagDate.slice(0, 2)
  const month = dTagDate.slice(2, 4)
  const year = '20' + dTagDate.slice(4)
  return isValidIsoCalendarDate(`${year}-${month}-${day}`) ? `${day}.${month}.${year}` : ''
}
