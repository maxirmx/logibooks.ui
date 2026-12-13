// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import ParcelEditView from '@/views/Parcel_EditView.vue'
import OzonParcelEditDialog from '@/dialogs/OzonParcel_EditDialog.vue'
import WbrParcelEditDialog from '@/dialogs/WbrParcel_EditDialog.vue'
import WbrNParcelEditDialog from '@/dialogs/WbrNParcel_EditDialog.vue'
import GtcParcelEditDialog from '@/dialogs/GtcParcel_EditDialog.vue'
import {
  OZON_COMPANY_ID,
  WBR_COMPANY_ID,
  GTC_COMPANY_ID,
  WBRN_REGISTER_ID
} from '@/helpers/company.constants.js'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import { useAlertStore } from '@/stores/alert.store.js'
import * as errorHelpers from '@/helpers/error.helpers.js'

const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('@/l2/WbSyncRecovery.vue', () => ({ default: { props: ['registerId'], template: '<div data-testid="wb-recovery" :data-register-id="registerId" />' } }))

vi.mock('@/router', () => ({ default: router }))

const subscriptionOptions = vi.hoisted(() => [])
vi.mock('@/composables/useParcelCheckStatusSubscription.js', () => ({
  useParcelCheckStatusSubscription: (options) => subscriptionOptions.push(options)
}))

// Mock fetchWrapper
const mockGet = vi.fn()
vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: (...args) => mockGet(...args)
  }
}))

// Mock config
vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://test-api'
}))

const commonStubs = {
  ActionButton: { emits: ['click'], template: '<button @click="$emit(\'click\')">Закрыть</button>' },
  OzonParcelEditDialog: true,
  WbrParcelEditDialog: true,
  WbrNParcelEditDialog: true,
  GtcParcelEditDialog: true,
  Suspense: false
}

describe('Parcel_EditView.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    subscriptionOptions.length = 0
  })

  it('switches to the editor for each loaded register type', async () => {
    mockGet.mockResolvedValue({ id: 1, registerType: OZON_COMPANY_ID })
    const wrapper = mount(ParcelEditView, {
      props: { registerId: 1, id: 100 },
      global: { stubs: commonStubs }
    })
    await flushPromises()
    await nextTick()
    expect(mockGet).toHaveBeenCalledWith('http://test-api/registers/1')
    expect(wrapper.vm.editComponent).toBe(OzonParcelEditDialog)

    for (const [registerId, parcelId, registerType, expectedComponent] of [
      [2, 200, WBR_COMPANY_ID, WbrParcelEditDialog],
      [40, 4000, GTC_COMPANY_ID, GtcParcelEditDialog],
      [33, 330, WBRN_REGISTER_ID, WbrNParcelEditDialog],
      [4, 400, 999, null]
    ]) {
      mockGet.mockResolvedValue({ id: registerId, registerType })
      await wrapper.setProps({ registerId, id: parcelId })
      await flushPromises()
      expect(mockGet).toHaveBeenLastCalledWith(`http://test-api/registers/${registerId}`)
      expect(wrapper.vm.editComponent).toBe(expectedComponent)
    }
    wrapper.unmount()
  })

  it('keeps the same WB recovery mounted while loading the register and opening or replacing its editor', async () => {
    let resolve
    mockGet.mockReturnValueOnce(new Promise(done => { resolve = done }))
    const wrapper = mount(ParcelEditView, {
      props: { registerId: 7, id: 100 }, global: { stubs: commonStubs }
    })
    const recovery = wrapper.getComponent({ name: 'WbSyncRecovery' }).vm
    resolve({ id: 7, registerType: WBRN_REGISTER_ID })
    await flushPromises()
    expect(wrapper.findComponent(WbrNParcelEditDialog).exists()).toBe(true)
    expect(wrapper.getComponent({ name: 'WbSyncRecovery' }).vm).toBe(recovery)
    await wrapper.setProps({ id: 101 })
    expect(wrapper.getComponent({ name: 'WbSyncRecovery' }).vm).toBe(recovery)
    mockGet.mockResolvedValue({ id: 8, registerType: WBRN_REGISTER_ID })
    await wrapper.setProps({ registerId: 8 })
    await flushPromises()
    expect(wrapper.getComponent({ name: 'WbSyncRecovery' }).vm).toBe(recovery)
    expect(wrapper.get('[data-testid="wb-recovery"]').attributes('data-register-id')).toBe('8')
    wrapper.unmount()
  })

  it.each(['resolve', 'reject'])('ignores stale register responses on a register change (%s)', async (outcome) => {
    const report = vi.spyOn(errorHelpers, 'reportError').mockImplementation(() => {})
    let resolveOld, rejectOld
    mockGet.mockImplementationOnce(() => new Promise((resolve, reject) => { resolveOld = resolve; rejectOld = reject }))
      .mockResolvedValue({ id: 13, registerType: GTC_COMPANY_ID })
    const wrapper = mount(ParcelEditView, { props: { id: 3, registerId: 12 }, global: { stubs: commonStubs } })
    await wrapper.setProps({ id: 4, registerId: 13 })
    await flushPromises()
    if (outcome === 'resolve') resolveOld({ id: 12, registerType: WBR_COMPANY_ID })
    else rejectOld(new Error('Stale register failure'))
    await flushPromises()
    expect(wrapper.findComponent(GtcParcelEditDialog).exists()).toBe(true)
    expect(wrapper.findComponent(WbrParcelEditDialog).exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
    expect(mockGet).toHaveBeenCalledWith('http://test-api/registers/13')
    report.mockRestore()
  })

  it('closes a failed register page with navigation context and reports navigation failures', async () => {
    mockGet.mockRejectedValue(new Error('Реестр недоступен'))
    router.push.mockRejectedValueOnce(new Error('Ошибка закрытия карточки')).mockResolvedValue()
    const wrapper = mount(ParcelEditView, {
      props: { id: 3, registerId: 12, mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/42/monitor', boxId: 17 },
      global: { stubs: commonStubs }
    })
    await flushPromises()
    expect(wrapper.get('[data-testid="wb-recovery"]').attributes('data-register-id')).toBe('12')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Ошибка закрытия карточки')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith('/scanjobs/42/monitor')
  })
})
