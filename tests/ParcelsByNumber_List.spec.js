/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useAlertStore } from '@/stores/alert.store.js'
import { nextTick, ref } from 'vue'
import ParcelsByNumberList from '@/lists/ParcelsByNumber_List.vue'
import { vuetifyStubs } from './helpers/test-utils.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

enableAutoUnmount(afterEach)

vi.mock('@/router', () => ({
  default: {
    push: vi.fn(),
    currentRoute: ref({ fullPath: '/parcels/by-number' })
  }
}))

import router from '@/router'

const getByNumber = vi.fn()

const parcelsNumber = ref('')
const parcelsBnPerPage = ref(100)
const parcelsBnPage = ref(1)
const parcelsBnSortBy = ref([{ key: 'id', order: 'asc' }])

const ensureLoaded = vi.fn().mockResolvedValue()
const getStatusTitle = vi.fn((id) => `Status ${id}`)

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({ getByNumber })
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    ensureLoaded,
    getStatusTitle
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    parcels_number: parcelsNumber,
    parcels_bn_per_page: parcelsBnPerPage,
    parcels_bn_page: parcelsBnPage,
    parcels_bn_sort_by: parcelsBnSortBy
  })
}))

describe('ParcelsByNumber_List.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    getByNumber.mockReset().mockResolvedValue([])
    parcelsNumber.value = ''
    parcelsBnPerPage.value = 100
    parcelsBnPage.value = 1
    parcelsBnSortBy.value = [{ key: 'id', order: 'asc' }]
    ensureLoaded.mockClear()
    getStatusTitle.mockClear()
    router.push.mockClear()
  })

  const actionButtonStub = {
    template: '<button data-testid="parcels-by-number-search" @click="$emit(\'click\')"></button>'
  }

  function mountSearch() {
    return mount(ParcelsByNumberList, {
      global: { stubs: { ...vuetifyStubs, ActionButton: actionButtonStub } }
    })
  }

  const searchButton = '[data-testid="parcels-by-number-search"]'
  const row = '.v-data-table-row'
  const alertMessage = '[role="alert"] .page-alert-region__content'

  it('reuses the saved number on reopen but shows only the new response', async () => {
    getByNumber.mockResolvedValueOnce([{ id: 1, productName: 'Old product' }])
    const first = mountSearch()
    await first.get('input').setValue('  P-123  ')
    await first.get(searchButton).trigger('click')
    await flushPromises()
    expect(first.get(row).text()).toContain('Old product')
    first.unmount()

    const fresh = Promise.withResolvers()
    getByNumber.mockReturnValueOnce(fresh.promise)
    const reopened = mountSearch()
    expect(reopened.get('input').element.value).toBe('  P-123  ')
    expect(reopened.find(row).exists()).toBe(false)
    await flushPromises()
    expect(reopened.find(row).exists()).toBe(false)
    expect(reopened.get('input').element.disabled).toBe(true)
    fresh.resolve([{ id: 2, productName: 'Fresh product' }])
    await flushPromises()
    expect(reopened.get(row).text()).toContain('Fresh product')
    expect(reopened.text()).not.toContain('Old product')
    expect(getByNumber).toHaveBeenCalledTimes(2)
    expect(getByNumber).toHaveBeenCalledWith('P-123')
  })

  it('ignores a late response from a closed search even for the same saved number', async () => {
    const pending = Promise.withResolvers()
    parcelsNumber.value = 'SAME'
    getByNumber.mockReturnValueOnce(pending.promise).mockResolvedValueOnce([{ id: 2 }])
    const first = mountSearch()
    first.unmount()
    const reopened = mountSearch()
    await flushPromises()
    pending.resolve([{ id: 1 }])
    await flushPromises()
    expect(reopened.find('[data-testid="parcels-by-number-cell-id-2"]').exists()).toBe(true)
    expect(reopened.find('[data-testid="parcels-by-number-cell-id-1"]').exists()).toBe(false)
  })

  it('searches a late restored filter once and ignores an earlier request still in flight', async () => {
    const pending = Promise.withResolvers()
    getByNumber.mockReturnValueOnce(pending.promise).mockResolvedValueOnce([{ id: 8 }])
    const wrapper = mountSearch()
    expect(getByNumber).not.toHaveBeenCalled()
    parcelsNumber.value = 'P-7'
    await nextTick()
    expect(wrapper.get('input').element.disabled).toBe(true)
    parcelsNumber.value = 'P-8'
    await flushPromises()
    pending.resolve([{ id: 7 }])
    await flushPromises()
    expect(getByNumber.mock.calls).toEqual([['P-7'], ['P-8']])
    expect(wrapper.get('input').element.value).toBe('P-8')
    expect(wrapper.find('[data-testid="parcels-by-number-cell-id-8"]').exists()).toBe(true)
    parcelsNumber.value = null
    await nextTick()
    expect(wrapper.find(row).exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('clears rows when editing the number and keeps them empty for an empty response', async () => {
    parcelsNumber.value = 'P-1'
    getByNumber.mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce(null)
    const wrapper = mountSearch()
    await flushPromises()
    expect(wrapper.find(row).exists()).toBe(true)
    await wrapper.get('input').setValue('P-2')
    expect(wrapper.find(row).exists()).toBe(false)
    expect(getByNumber).toHaveBeenCalledTimes(1)
    await wrapper.get('input').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(getByNumber).toHaveBeenLastCalledWith('P-2')
    expect(wrapper.find(row).exists()).toBe(false)
  })

  it('shows a status load failure once without suppressing the saved search', async () => {
    parcelsNumber.value = 'P-3'
    ensureLoaded.mockRejectedValueOnce(new Error('Internal exception'))
    getByNumber.mockResolvedValueOnce([{ id: 3 }])
    const error = vi.spyOn(useAlertStore(), 'error')
    const wrapper = mountSearch()
    await flushPromises()
    expect(wrapper.get(alertMessage).text()).toBe('Не удалось загрузить статусы посылок')
    expect(error).toHaveBeenCalledTimes(1)
    expect(wrapper.find(row).exists()).toBe(true)
  })

  it('clears rows while refreshing, presents a failure once and retries the saved number', async () => {
    parcelsNumber.value = 'P-42'
    const pending = Promise.withResolvers()
    getByNumber.mockResolvedValueOnce([{ id: 42 }]).mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce([{ id: 43 }])
    const error = vi.spyOn(useAlertStore(), 'error')
    const wrapper = mountSearch()
    await flushPromises()
    expect(wrapper.find(row).exists()).toBe(true)
    await wrapper.get(searchButton).trigger('click')
    expect(wrapper.find(row).exists()).toBe(false)
    await wrapper.get(searchButton).trigger('click')
    pending.reject(new Error('Internal exception'))
    await flushPromises()
    expect(wrapper.find(row).exists()).toBe(false)
    expect(wrapper.get(alertMessage).text()).toBe('Ошибка при загрузке информации о посылках')
    expect(error).toHaveBeenCalledTimes(1)
    await wrapper.get(searchButton).trigger('click')
    await flushPromises()
    expect(getByNumber.mock.calls).toEqual([['P-42'], ['P-42'], ['P-42']])
    expect(wrapper.get(row).text()).toContain('43')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(router.push).not.toHaveBeenCalled()
  })

  it.each([
    ['search', getByNumber, 'Parcel number search'],
    ['status lookup', ensureLoaded, 'Parcel statuses']
  ])('reports a late %s failure only to diagnostics after leaving the search', async (_, request, context) => {
    const pending = Promise.withResolvers()
    const failure = new Error('Late failure')
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    parcelsNumber.value = 'LATE'
    request.mockReturnValueOnce(pending.promise)
    const wrapper = mountSearch()
    wrapper.unmount()
    pending.reject(failure)
    await flushPromises()
    expect(diagnostic).toHaveBeenCalledWith(expect.stringContaining(context), failure)
    expect(useAlertStore().alert).toBeNull()
    diagnostic.mockRestore()
  })

  it('routes to register view when register deal number is clicked', async () => {
    parcelsNumber.value = 'N-777'
    getByNumber.mockResolvedValueOnce([
      {
        id: 42,
        registerId: 7,
        registerDealNumber: 'D-777',
        number: 'N-777',
        productName: 'Product',
        tnVed: 'TN',
        dTag: 'DT',
        do1Number: '10002010/311026/0000001',
        previousDTagComment: 'Prev'
      }
    ])

    const wrapper = mountSearch()
    await flushPromises()

    await wrapper
      .find('[data-testid="parcels-by-number-cell-registerDealNumber-42"]')
      .trigger('click')

    expect(router.push).toHaveBeenCalledWith('/register/edit/7')
  })

  it('replaces the comment with the ДО1 number and keeps the previous declaration clickable', async () => {
    parcelsBnSortBy.value = [{ key: 'dTagComment', order: 'desc' }]
    parcelsNumber.value = 'N-100'
    getByNumber.mockResolvedValueOnce([
      {
        id: 100,
        registerId: 8,
        registerDealNumber: 'D-100',
        number: 'N-100',
        productName: 'Static Product',
        tnVed: 'TN-100',
        statusId: 3,
        checkStatus: CheckStatusCode.NotChecked.value,
        dTag: 'DT-100',
        do1Number: '10002010/311026/0000002',
        dTagComment: 'Comment-100',
        previousDTagComment: 'Prev-100'
      }
    ])

    const expectedNavigation = {
      name: 'Редактирование посылки',
      params: { id: 100, registerId: 8 },
      query: {
        mode: OP_MODE_PAPERWORK,
        returnUrl: '/parcels/by-number'
      }
    }

    const wrapper = mountSearch()
    await flushPromises()

    const header = wrapper.get('.v-data-table-header-row').text()
    expect(header).toContain('Номер ДО1')
    expect(header).not.toContain('Комментарий')
    expect(wrapper.text()).not.toContain('Comment-100')
    expect(parcelsBnSortBy.value).toEqual([{ key: 'id', order: 'asc' }])

    const do1 = wrapper.get('[data-testid="parcels-by-number-cell-do1Number-100"]')
    expect(do1.text()).toBe('10002010/311026/0000002')
    await do1.trigger('click')
    expect(router.push).toHaveBeenCalledWith(expectedNavigation)
    router.push.mockClear()

    const previous = wrapper.get('[data-testid="parcels-by-number-cell-previousDTagComment-100"]')
    expect(previous.text()).toBe('Prev-100')
    await previous.trigger('click')
    expect(router.push).toHaveBeenCalledWith(expectedNavigation)
    router.push.mockClear()

    await wrapper.find('[data-testid="parcels-by-number-cell-statusId-100"]').trigger('click')
    expect(router.push).toHaveBeenCalledWith(expectedNavigation)

    router.push.mockClear()

    await wrapper.find('[data-testid="parcels-by-number-cell-checkStatus-100"]').trigger('click')
    expect(router.push).toHaveBeenCalledWith(expectedNavigation)
  })

  it('leaves missing ДО1 numbers blank and handles a delayed restore of the old sort', async () => {
    parcelsBnSortBy.value = [{ key: 'do1Number', order: 'desc' }]
    parcelsNumber.value = 'N-101'
    getByNumber.mockResolvedValueOnce([{ id: 101, do1Number: null, dTagComment: 'Comment-101' }])
    const wrapper = mountSearch()
    await flushPromises()

    expect(wrapper.get('[data-testid="parcels-by-number-cell-do1Number-101"]').text()).toBe('')
    expect(parcelsBnSortBy.value).toEqual([{ key: 'do1Number', order: 'desc' }])

    parcelsBnSortBy.value = ['dTagComment']
    await nextTick()
    expect(parcelsBnSortBy.value).toEqual([{ key: 'id', order: 'asc' }])
  })

  it('shows alert when number is empty', async () => {
    const wrapper = mountSearch()
    await wrapper.get('input').setValue('P-1')
    wrapper.getComponent(vuetifyStubs['v-text-field']).vm.$emit('update:modelValue', null)
    await nextTick()
    expect(parcelsNumber.value).toBe('')
    await wrapper.get(searchButton).trigger('click')
    expect(wrapper.get(alertMessage).text()).toBe('Введите номер посылки')
    expect(wrapper.find(row).exists()).toBe(false)
    expect(getByNumber).not.toHaveBeenCalled()
  })

})
