// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, expect, it } from 'vitest'
import { dTagFormatControl, getDTagDate } from '@/helpers/dTagFormatControl.js'

describe('dTagFormatControl', () => {
  it.each([
    [' 00000001/290200/0000002 ', '29.02.2000'],
    ['12345678/010126/1234567', '01.01.2026'],
    ['00000001/311299/0000002', '31.12.2099']
  ])('decodes the calendar date in %s', (dTag, date) => {
    expect(dTagFormatControl(dTag)).toBe(true)
    expect(getDTagDate(dTag)).toBe(date)
  })

  it.each([
    null, undefined, '', '  ', 'A/290228/B', '123/290228/42',
    '00000001/290226/0000002', '00000001/２９０２２８/0000002',
    '00000001/290228/0000002/X', '12345678/290228/П000123'
  ])('returns no date for an absent or invalid DTag %s', (dTag) => {
    expect(dTagFormatControl(dTag)).toBe(false)
    expect(getDTagDate(dTag)).toBe('')
  })
})
