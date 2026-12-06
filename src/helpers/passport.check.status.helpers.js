// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

const PassportCheckStatusValue = Object.freeze({
  NotChecked: 0,
  CheckError: 5,
  NoPassportData: 6,
  InProgress: 10,
  Checked: 20,
  CheckedPresenceOnly: 21,
  NotExists: 30,
  Invalid: 40
})

export const PassportCheckStatusFilterValue = Object.freeze({
  Problems: 'problems'
})

const passportCheckStatusPresentation = Object.freeze({
  [PassportCheckStatusValue.NotChecked]: Object.freeze({
    icon: 'fa-solid fa-circle-question',
    colorClass: 'passport-check-status__icon--color-not-checked'
  }),
  [PassportCheckStatusValue.CheckError]: Object.freeze({
    icon: 'fa-solid fa-triangle-exclamation',
    colorClass: 'passport-check-status__icon--color-has-issues'
  }),
  [PassportCheckStatusValue.NoPassportData]: Object.freeze({
    icon: 'fa-solid fa-circle-exclamation',
    colorClass: 'passport-check-status__icon--color-has-issues'
  }),
  [PassportCheckStatusValue.CheckedPresenceOnly]: Object.freeze({
    icon: 'fa-solid fa-circle-check',
    colorClass: 'passport-check-status__icon--color-presence-only'
  }),
  [PassportCheckStatusValue.InProgress]: Object.freeze({
    icon: 'fa-solid fa-arrow-rotate-left',
    colorClass: 'passport-check-status__icon--color-not-checked'
  }),
  [PassportCheckStatusValue.Checked]: Object.freeze({
    icon: 'fa-solid fa-circle-check',
    colorClass: 'passport-check-status__icon--color-no-issues'
  }),
  [PassportCheckStatusValue.Invalid]: Object.freeze({
    icon: 'fa-solid fa-circle-exclamation',
    colorClass: 'passport-check-status__icon--color-has-issues'
  }),
  [PassportCheckStatusValue.NotExists]: Object.freeze({
    icon: 'fa-solid fa-circle-xmark',
    colorClass: 'passport-check-status__icon--color-has-issues'
  })
})

const passportCheckIssueValues = new Set([
  PassportCheckStatusValue.CheckError,
  PassportCheckStatusValue.NoPassportData,
  PassportCheckStatusValue.Invalid,
  PassportCheckStatusValue.NotExists
])

function numericPassportStatus(value) {
  if (typeof value === 'number') return value
  return typeof value === 'string' && value.trim() !== '' ? Number(value) : null
}

export function resolvePassportCheckStatus(statuses, value) {
  if (!Array.isArray(statuses)) return null
  const numericValue = numericPassportStatus(value)
  if (!Number.isFinite(numericValue)) return null
  return statuses.find((status) => numericPassportStatus(status?.value) === numericValue) ?? null
}

export function hasPassportCheckIssues(value) {
  return passportCheckIssueValues.has(numericPassportStatus(value))
}

export function isPassportCheckInProgress(value) {
  return numericPassportStatus(value) === PassportCheckStatusValue.InProgress
}

export function hasPassportIdentityChanged(initialValues, currentValues, fields) {
  if (!Array.isArray(fields)) return false

  return fields.some((field) => normalizeIdentityValue(initialValues?.[field]) !== normalizeIdentityValue(currentValues?.[field]))
}

export function resolveEffectivePassportCheckStatus(statuses, value, initialValues, currentValues, fields) {
  if (hasPassportIdentityChanged(initialValues, currentValues, fields)) {
    return resolvePassportCheckStatus(statuses, PassportCheckStatusValue.NotChecked) ?? { value: PassportCheckStatusValue.NotChecked }
  }

  return resolvePassportCheckStatus(statuses, value)
}

function normalizeIdentityValue(value) {
  return value == null ? '' : String(value).trim()
}

export function getPassportCheckStatusPresentation(value) {
  return passportCheckStatusPresentation[numericPassportStatus(value)] ??
    passportCheckStatusPresentation[PassportCheckStatusValue.NotChecked]
}

export function createPassportCheckStatusOptions(statuses = []) {
  return [
    { value: null, title: 'Все' },
    { value: PassportCheckStatusFilterValue.Problems, title: 'С проблемами' },
    ...(Array.isArray(statuses)
      ? statuses.map((status) => ({
          value: status.value,
          title: status.name
        }))
      : [])
  ]
}
