// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, expect, it } from 'vitest'

import {
  REGISTER_STATUS_FILTER_ALL,
  REGISTER_STATUS_FILTER_ALL_ICON,
  REGISTER_STATUS_FILTER_IN_PROGRESS,
  REGISTER_STATUS_FILTER_IN_PROGRESS_ICON,
  buildRegisterStatusFilterOptions,
  normalizeRegisterStatusFilterValue
} from '@/helpers/register.status.filter.helpers.js'

describe('register status filter helpers', () => {
  it('distinguishes an empty persisted filter from an unset filter', () => {
    expect(normalizeRegisterStatusFilterValue('')).toBe(REGISTER_STATUS_FILTER_ALL)
    expect(normalizeRegisterStatusFilterValue(null)).toBe(REGISTER_STATUS_FILTER_IN_PROGRESS)
  })

  it('returns the synthetic choices when statuses are unavailable', () => {
    expect(buildRegisterStatusFilterOptions(null)).toEqual([
      {
        id: REGISTER_STATUS_FILTER_ALL,
        title: 'Все',
        icon: REGISTER_STATUS_FILTER_ALL_ICON,
        bkColor: '#EEF2F6',
        fgColor: '#495057'
      },
      {
        id: REGISTER_STATUS_FILTER_IN_PROGRESS,
        title: 'В работе',
        icon: REGISTER_STATUS_FILTER_IN_PROGRESS_ICON,
        bkColor: '#E7F1FF',
        fgColor: '#0D6EFD'
      }
    ])
  })
})
