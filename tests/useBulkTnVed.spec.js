// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useBulkTnVed } from '@/composables/useBulkTnVed.js'
import * as errors from '@/helpers/error.helpers.js'

const registers = vi.hoisted(() => ({ item: {}, getById: vi.fn(), refreshDerived: vi.fn() }))
const parcels = vi.hoisted(() => ({ bulkAssignTnved: vi.fn() }))
vi.mock('@/stores/registers.store.js', () => ({ useRegistersStore: () => registers }))
vi.mock('@/stores/parcels.store.js', () => ({ useParcelsStore: () => parcels }))

describe('useBulkTnVed', () => {
  let wrapper
  let diagnostic

  beforeEach(() => {
    vi.resetAllMocks()
    registers.item = {}
    wrapper = mount(PageAlertRegion, { global: { plugins: [createPinia()] } })
    diagnostic = vi.spyOn(errors, 'reportError').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  function setup() {
    const registerId = ref(11)
    const boxId = ref(5)
    const runningAction = ref(false)
    const isComponentMounted = ref(true)
    const onSaved = vi.fn()
    const loadParcels = vi.fn().mockResolvedValue(true)
    const refreshDetail = vi.fn()
    const assign = useBulkTnVed({
      scope: () => [1, registerId.value, boxId.value], isComponentMounted, runningAction, onSaved, loadParcels, refreshDetail
    })
    return { assign, registerId, boxId, runningAction, isComponentMounted, onSaved, loadParcels, refreshDetail }
  }

  it('shows the original failure once after a potentially partial write, even if refresh fails', async () => {
    const { assign, onSaved } = setup()
    const refreshError = new Error('Rows could not be reloaded')
    parcels.bulkAssignTnved.mockRejectedValue(Object.assign(new Error('Internal error'), { status: 500 }))
    registers.refreshDerived.mockRejectedValue(refreshError)
    await assign([31], '2222222222')
    expect(parcels.bulkAssignTnved).toHaveBeenCalledOnce()
    expect(registers.refreshDerived).toHaveBeenCalledExactlyOnceWith(11, { afterMutation: true })
    expect(onSaved).not.toHaveBeenCalled()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось назначить код ТН ВЭД')
    expect(wrapper.text()).not.toContain('Rows could not be reloaded')
    expect(diagnostic).toHaveBeenCalledWith(refreshError, { context: 'Refresh register after bulk TN VED assignment failed' })
  })

  it('leaves a replacement register alone when the old request rejects', async () => {
    const { assign, registerId, onSaved } = setup()
    let reject
    parcels.bulkAssignTnved.mockImplementation(() => new Promise((_resolve, fail) => { reject = fail }))
    const pending = assign([31], '2222222222')
    registerId.value = 12
    const error = new Error('No response')
    reject(error)
    await pending
    expect(registers.refreshDerived).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Bulk TN VED assignment after scope change' })
  })

  it('reports the register load failure separately after the write succeeds', async () => {
    const { assign, onSaved, loadParcels } = setup()
    parcels.bulkAssignTnved.mockResolvedValue({})
    registers.getById.mockRejectedValue(new Error('Read failed'))
    await assign([31], '2222222222')
    expect(onSaved).toHaveBeenCalledOnce()
    expect(loadParcels).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось обновить реестр после назначения кода ТН ВЭД')
  })

  it('passes a rejected submission to the current dialog and suppresses a late dialog error', async () => {
    const { assign } = setup()
    const showError = vi.fn()
    const isCurrent = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false)
    const error = Object.assign(new Error('Invalid TN VED code'), { response: { status: 400 } })
    parcels.bulkAssignTnved.mockRejectedValue(error)

    await assign([31], '2222222222', { isCurrent, showError })
    await assign([31], '2222222222', { isCurrent, showError })

    expect(showError).toHaveBeenCalledExactlyOnceWith(error, { fallback: 'Не удалось назначить код ТН ВЭД' })
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Bulk TN VED assignment after scope change' })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(registers.refreshDerived).not.toHaveBeenCalled()
  })

  it('guards disabled, busy and disposed scopes', async () => {
    const { assign, runningAction, isComponentMounted, onSaved } = setup()
    registers.item = { readOnly: true }
    await assign([31], '2222222222')
    registers.item = {}
    runningAction.value = true
    await assign([31], '2222222222')
    expect(parcels.bulkAssignTnved).not.toHaveBeenCalled()

    runningAction.value = false
    let resolve
    parcels.bulkAssignTnved.mockImplementation(() => new Promise(done => { resolve = done }))
    const pending = assign([31], '2222222222')
    isComponentMounted.value = false
    resolve({})
    await pending
    await flushPromises()
    expect(onSaved).not.toHaveBeenCalled()
    expect(registers.getById).not.toHaveBeenCalled()
  })
})
