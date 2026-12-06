// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PassportCheckStatusIndicator from '@/components/PassportCheckStatusIndicator.vue'
import { vuetifyStubs } from './helpers/test-utils.js'
import {
  createPassportCheckStatusOptions,
  getPassportCheckStatusPresentation,
  hasPassportCheckIssues,
  isPassportCheckInProgress,
  PassportCheckStatusFilterValue,
  resolveEffectivePassportCheckStatus,
  resolvePassportCheckStatus
} from '@/helpers/passport.check.status.helpers.js'

describe('passport check status helpers', () => {
  it.each([
    [0, 'fa-solid fa-circle-question', 'not-checked'],
    [5, 'fa-solid fa-triangle-exclamation', 'has-issues'],
    [6, 'fa-solid fa-circle-exclamation', 'has-issues'],
    [10, 'fa-solid fa-arrow-rotate-left', 'not-checked'],
    [20, 'fa-solid fa-circle-check', 'no-issues'],
    [21, 'fa-solid fa-circle-check', 'presence-only'],
    ['21', 'fa-solid fa-circle-check', 'presence-only'],
    [30, 'fa-solid fa-circle-xmark', 'has-issues'],
    [40, 'fa-solid fa-circle-exclamation', 'has-issues'],
    [999, 'fa-solid fa-circle-question', 'not-checked']
  ])('selects the icon and color for passport status %s', (value, icon, color) => {
    expect(getPassportCheckStatusPresentation(value)).toEqual({
      icon,
      colorClass: `passport-check-status__icon--color-${color}`
    })
  })

  it('renders the presence checkmark before ops labels arrive', async () => {
    const wrapper = mount(PassportCheckStatusIndicator, {
      props: { value: 21 },
      global: { stubs: vuetifyStubs }
    })
    const icon = () => wrapper.get('[data-testid="passport-check-status-icon"]')

    expect(icon().attributes('data-icon')).toBe('fa-solid fa-circle-check')
    expect(icon().classes()).toContain('passport-check-status__icon--color-presence-only')
    expect(icon().attributes('aria-label')).toBeUndefined()

    await wrapper.setProps({ statuses: [{ value: 21, name: 'Есть паспортные данные' }] })
    expect(icon().attributes('aria-label')).toBe('Есть паспортные данные')
    wrapper.unmount()
  })

  it('identifies issue and in-progress statuses using numeric values', () => {
    for (const value of [5, 6, 30, '40']) expect(hasPassportCheckIssues(value)).toBe(true)
    for (const value of [0, 10, 20, 21, 999, null, '', 'unknown']) expect(hasPassportCheckIssues(value)).toBe(false)
    expect(isPassportCheckInProgress('10')).toBe(true)
    expect(isPassportCheckInProgress(21)).toBe(false)
  })

  it('resolves localized labels and filters by the value from ops metadata', () => {
    const statuses = [
      { value: 0, name: 'Не проверен' },
      { value: 21, name: 'Есть паспортные данные' }
    ]

    expect(resolvePassportCheckStatus(statuses, '21')).toEqual(statuses[1])
    expect(resolvePassportCheckStatus(statuses, null)).toBeNull()
    expect(resolvePassportCheckStatus(statuses, '')).toBeNull()
    expect(resolvePassportCheckStatus(null, 21)).toBeNull()

    expect(createPassportCheckStatusOptions(statuses)).toEqual([
      { value: null, title: 'Все' },
      { value: PassportCheckStatusFilterValue.Problems, title: 'С проблемами' },
      { value: 0, title: 'Не проверен' },
      { value: 21, title: 'Есть паспортные данные' }
    ])
    expect(createPassportCheckStatusOptions(null)).toEqual([
      { value: null, title: 'Все' },
      { value: PassportCheckStatusFilterValue.Problems, title: 'С проблемами' }
    ])
  })

  it('uses the not-checked value after editing passport identity, including without ops metadata', () => {
    const statuses = [
      { value: 0, name: 'Не проверен' },
      { value: 21, name: 'Есть паспортные данные' }
    ]
    const saved = { passportNumber: '123456' }
    const edited = { passportNumber: '123457' }
    const fields = ['passportNumber']

    expect(resolveEffectivePassportCheckStatus(statuses, 21, saved, saved, fields)).toEqual(statuses[1])
    expect(resolveEffectivePassportCheckStatus(statuses, 21, saved, edited, fields)).toEqual(statuses[0])
    expect(resolveEffectivePassportCheckStatus([], 21, saved, edited, fields)).toEqual({ value: 0 })
  })
})
