// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { formatPrice } from '@/helpers/number.formatters.js'
import { isCustomsChargesCalculationProcedure } from '@/helpers/customs.procedure.helpers.js'

const customsChargeHeaders = [
  { title: 'Сбор, руб', key: 'customsFee', sortable: true, align: 'end', width: '120px' },
  { title: 'Пошлина, руб', key: 'customsDuty', sortable: true, align: 'end', width: '120px' }
]

export function isCustomsChargeSort(key) {
  return customsChargeHeaders.some((header) => header.key === key)
}

export function getCustomsChargeHeaders(register, availableSorts) {
  if (!availableSorts && !isCustomsChargesCalculationProcedure(register?.customsProcedureCode)) return []
  return customsChargeHeaders
    .filter(({ key }) => availableSorts ? availableSorts.includes(key) : register[key] != null)
    .map((header) => ({ ...header }))
}

export function formatCustomsCharge(value) {
  return value == null ? '' : formatPrice(value)
}

export function getCustomsChargeValue(item, field) {
  return item?.customsChargeGroup?.[field] ?? item?.[field]
}
