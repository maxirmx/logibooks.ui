// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

/* @vitest-environment jsdom */

import { describe, it, expect } from 'vitest'
import { canChangeParcelWeights } from '@/helpers/weight.correction.helpers.js'

describe('raw parcel weight editing', () => {
  it.each([null, undefined, '', 0, -1])('allows edits without an active target (%s)', value => {
    expect(canChangeParcelWeights({ realWeightKg: value })).toBe(true)
  })

  it.each([5, ' 5 ', '0,001'])('blocks edits while a target is configured (%s)', value => {
    expect(canChangeParcelWeights({ realWeightKg: value, derivedTotalsPending: true })).toBe(false)
  })
})
