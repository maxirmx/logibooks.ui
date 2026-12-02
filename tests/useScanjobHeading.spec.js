// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { useScanjobHeading } from '@/composables/useScanjobHeading.js'

const getById = vi.hoisted(() => vi.fn())

vi.mock('@/stores/scanjobs.store.js', () => ({ useScanjobsStore: () => ({ getById }) }))

describe('useScanjobHeading', () => {
  beforeEach(() => getById.mockReset())

  it('omits an unavailable name and ignores a response after unmount', async () => {
    getById.mockResolvedValueOnce({ id: 1 }).mockResolvedValueOnce({ id: 1, name: 'Старое задание' })
    const isComponentMounted = ref(true)
    const { loadScanjob, scanjobHeading } = useScanjobHeading(ref(1), { isComponentMounted })

    await loadScanjob()
    expect(scanjobHeading.value).toBe('')
    isComponentMounted.value = false
    await loadScanjob()
    expect(scanjobHeading.value).toBe('')
  })
})
