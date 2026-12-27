// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { ozonRegisterColumnTitles } from '@/helpers/ozon.register.mapping.js'
import { scanjobCheckStatusText } from '@/helpers/scanjob.check-status.helpers.js'
import { wbrRegisterColumnTitles } from '@/helpers/wbr.register.mapping.js'
import { wbrnRegisterColumnTitles } from '@/helpers/wbrn.register.mapping.js'
import { OZON_COMPANY_ID, WBR_COMPANY_ID, WBRN_REGISTER_ID } from '@/helpers/company.constants.js'

const parcelScanProgressTitle = 'Посылки всего / сканировано / не сканировано'
export const scanjobParcelsProgressTitle = `${parcelScanProgressTitle} / запретов`

const scanjobParcelActionsHeader = { title: '', key: 'actions', align: 'center', sortable: false, width: '144px' }

export const scanjobParcelScannedInfoHeader = {
  title: 'Пользователь\nВремя\nСканированный код',
  key: 'scannedInfo',
  align: 'start',
  sortable: false
}

export const scanjobBoxHeaders = [
  { title: '', key: 'actions', align: 'center', sortable: false, width: '104px' },
  { title: '', key: 'boxStickerScanned', align: 'start' },
  { title: 'Посылки', key: 'parcelsProgress', align: 'start', sortable: false },
  { title: 'Номер коробки', key: 'boxCode', align: 'center' },
  { title: 'Габариты', key: 'dimensions', align: 'center', sortable: false },
  { title: 'Вес, кг', key: 'weightKg', align: 'end' },
  { title: 'Пользователь', key: 'boxScannedUserName', align: 'start' },
  { title: 'Время сканирования', key: 'boxScannedTime', align: 'start' },
  { title: 'Код стикера', key: 'boxSticker', align: 'center' }
]

export const scanjobParcelScanHeaders = [
  scanjobParcelActionsHeader,
  { title: '', key: 'stickerScanned', align: 'start' },
  {
    title: 'Проверка',
    key: 'checkStatusProjection',
    align: 'center',
    sort: compareScanjobCheckStatusProjection
  },
  { title: 'Зона', key: 'zone', align: 'start' },
  { title: 'Статус', key: 'statusId', align: 'start' },
  scanjobParcelScannedInfoHeader
]

export const scanjobParcelHeaders = [
  scanjobParcelActionsHeader,
  { title: '', key: 'stickerScanned', align: 'start' },
  { title: 'Посылка', key: 'parcelNumber', align: 'start' },
  scanjobParcelScannedInfoHeader,
  { title: 'Зона', key: 'zoneName', align: 'start' },
  { title: 'Статус', key: 'statusTitle', align: 'start' }
]

export const scanjobOzonParcelHeaders = [
  ...scanjobParcelScanHeaders,
  { title: ozonRegisterColumnTitles.postingNumber, key: 'postingNumber', align: 'start' },
  { title: ozonRegisterColumnTitles.ozonId, key: 'ozonId', align: 'start' },
  { title: ozonRegisterColumnTitles.barcode, key: 'barcode', align: 'start' },
  { title: ozonRegisterColumnTitles.productName, key: 'productName', align: 'start' },
  { title: ozonRegisterColumnTitles.weightKg, key: 'weightKg', align: 'start' },
  { title: ozonRegisterColumnTitles.quantity, key: 'quantity', align: 'start' }
]

export const scanjobWbrParcelHeaders = [
  ...scanjobParcelScanHeaders,
  { title: wbrRegisterColumnTitles.shk, key: 'shk', align: 'start' },
  { title: wbrRegisterColumnTitles.sticker, key: 'sticker', align: 'start' },
  { title: wbrRegisterColumnTitles.stickerCode, key: 'stickerCode', align: 'start' },
  { title: wbrRegisterColumnTitles.barcode, key: 'barcode', align: 'start' },
  { title: wbrRegisterColumnTitles.productName, key: 'productName', align: 'start' },
  { title: wbrRegisterColumnTitles.weightKg, key: 'weightKg', align: 'start' },
  { title: wbrRegisterColumnTitles.quantity, key: 'quantity', align: 'start' }
]

export const scanjobWbrNParcelHeaders = [
  ...scanjobParcelScanHeaders,
  { title: wbrnRegisterColumnTitles.shk, key: 'shk', align: 'start' },
  { title: wbrnRegisterColumnTitles.sticker, key: 'sticker', align: 'start' },
  { title: wbrnRegisterColumnTitles.stickerCode, key: 'stickerCode', align: 'start' },
  { title: wbrnRegisterColumnTitles.productName, key: 'productName', align: 'start' },
  { title: wbrnRegisterColumnTitles.weightKg, key: 'weightKg', align: 'start' },
  { title: wbrnRegisterColumnTitles.quantity, key: 'quantity', align: 'start' }
]
export const scanjobMonitorArea = {
  Boxes: 0,
  Box: 1,
  Unassigned: 2,
  NotInRegister: 3,
  Lookup: 4
}

export const scanjobMonitorMode = {
  Boxes: 'boxes',
  Lookup: 'lookup'
}

export function scanjobMonitorLocation(scanjobId, mode) {
  return {
    name: mode === scanjobMonitorMode.Lookup ? 'scanjob-monitor-lookup' : 'scanjob-monitor-register',
    params: { id: scanjobId }
  }
}

export async function navigateToScanjobMonitor(router, scanjobId, mode) {
  const failure = await router.push(scanjobMonitorLocation(scanjobId, mode))
  if (isNavigationFailure(failure, NavigationFailureType.cancelled | NavigationFailureType.duplicated)) {
    // The monitor is already open, or another navigation has taken over.
    return
  }
  if (failure) throw failure
}

export function supportsLookupMonitor(job) {
  return Number(job?.operation) === 30 &&
    [OZON_COMPANY_ID, WBR_COMPANY_ID, WBRN_REGISTER_ID].includes(Number(job.registerType))
}

export const scanjobMonitorTargetKind = {
  None: 0,
  Box: 1,
  Parcel: 2
}

export const scannedItemSource = {
  Unknown: 0,
  ParcelSticker: 10,
  BoxSticker: 20,
  NotInRegister: 30
}

export function formatCount(value) {
  return Number(value ?? 0).toLocaleString('ru-RU')
}

export const boxMetricNotSetText = 'не задано'

export function formatBoxDimensions(box) {
  const values = [box?.lengthCm, box?.widthCm, box?.heightCm]
  if (values.some((value) => value == null || value === '' || !Number.isFinite(Number(value)))) {
    return boxMetricNotSetText
  }

  return `${values.map((value) => Number(value).toLocaleString('ru-RU', {
    maximumFractionDigits: 2
  })).join(' × ')} см`
}

export function formatBoxWeight(value) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) {
    return boxMetricNotSetText
  }

  return `${Number(value).toLocaleString('ru-RU', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} кг`
}

export function formatParcelProgress(item, includeRestrictions = true) {
  const counts = [
    item?.totalParcels,
    item?.parcelsWithStickerScanned,
    item?.parcelsWithStickerNotScanned
  ]
  if (includeRestrictions) counts.push(item?.restrictedParcels)
  return counts.map(formatCount).join(' / ')
}

export function buildScanjobProgressCards(snapshot, { includeRestrictions = true } = {}) {
  const { lookupRemainingCount, lookupFoundCount, lookupNotFoundCount } = snapshot
  const hasLookupStats = lookupRemainingCount != null || lookupFoundCount != null || lookupNotFoundCount != null
  return [
    {
      key: 'boxes',
      label: 'Коробки всего / сканировано / не сканировано',
      value: `${snapshot.totalBoxes ?? 0} / ${snapshot.boxesWithStickerScanned ?? 0} / ${snapshot.boxesWithStickerNotScanned ?? 0}`
    },
    {
      key: 'parcels',
      label: includeRestrictions ? scanjobParcelsProgressTitle : parcelScanProgressTitle,
      value: formatParcelProgress(snapshot, includeRestrictions)
    },
    ...(hasLookupStats ? [{
      key: 'lookupProgress',
      label: 'Найдено / Не найдено',
      value: [lookupFoundCount, lookupNotFoundCount]
        .map(count => count == null ? '—' : formatCount(count))
        .join(' / ')
    }] : [])
  ]
}

export function getLookupParcelProgressStats(item) {
  if (item?.lookupFoundCount == null || item.lookupNotFoundCount == null) return []
  return [
    { label: 'Найдено', value: formatCount(item.lookupFoundCount) },
    { label: 'Не найдено', value: formatCount(item.lookupNotFoundCount) }
  ]
}

export function getParcelProgressStats(item) {
  return [
    { label: 'Всего', value: formatCount(item?.totalParcels) },
    { label: 'Сканировано', value: formatCount(item?.parcelsWithStickerScanned) },
    {
      label: 'Запретов',
      value: formatCount(item?.restrictedParcels),
      isRestricted: Number(item?.restrictedParcels ?? 0) !== 0
    },
    { label: 'Не сканировано', value: formatCount(item?.parcelsWithStickerNotScanned) }
  ]
}

export function valueOrDash(value) {
  return value || '-'
}

export function formatScanTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${hh}:${min} ${dd}.${mm}`
}

export function formatScannedInfoLines(item) {
  return [
    valueOrDash(item?.scannedUserName),
    valueOrDash(formatScanTime(item?.scannedTime)),
    valueOrDash(item?.scannedSticker)
  ]
}

export function stickerText(scanned) {
  return scanned ? 'Сканирована' : 'Не сканирована'
}

export function compareScanjobCheckStatusProjection(a, b) {
  return scanjobCheckStatusText(a).localeCompare(scanjobCheckStatusText(b), 'ru', {
    sensitivity: 'accent'
  })
}

export function stickerClass(scanned, notFound = false) {
  if (notFound) return 'monitor-status monitor-status-not-found'
  return scanned ? 'monitor-status monitor-status-scanned' : 'monitor-status monitor-status-waiting'
}

export function isUnassignedMonitorBox(box) {
  return Number(box?.area) === scanjobMonitorArea.Unassigned
    || (box?.boxId == null && box?.bucketIndex != null)
}

export function isPhysicalMonitorBox(box) {
  return Number(box?.area) === scanjobMonitorArea.Box && box?.boxId != null
}

export function monitorBoxStickerText(box) {
  return isUnassignedMonitorBox(box) ? 'Без коробки' : stickerText(box?.boxStickerScanned)
}

export function monitorBoxStickerClass(box) {
  return isUnassignedMonitorBox(box)
    ? 'monitor-status monitor-status-neutral'
    : stickerClass(box?.boxStickerScanned)
}
