/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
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

const mockItems = ref([])
const mockLoading = ref(false)
const mockError = ref(null)

const getByNumber = vi.fn()

const parcelsNumber = ref('')
const parcelsBnPerPage = ref(100)
const parcelsBnPage = ref(1)
const parcelsBnSortBy = ref([{ key: 'id', order: 'asc' }])

const mockAlert = ref(null)
const alertError = vi.fn()
const alertClear = vi.fn()
const ensureLoaded = vi.fn().mockResolvedValue()
const getStatusTitle = vi.fn((id) => `Status ${id}`)

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({
    items_bn: mockItems,
    loading: mockLoading,
    error: mockError,
    getByNumber
  })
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

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    alert: mockAlert,
    error: alertError,
    clear: alertClear
  })
}))

describe('ParcelsByNumber_List.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockItems.value = []
    mockLoading.value = false
    mockError.value = null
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

  it('triggers load when search button is clicked', async () => {
    parcelsNumber.value = '  P-123  '
    const wrapper = mount(ParcelsByNumberList, {
      global: {
        stubs: {
          ...vuetifyStubs,
          ActionButton: actionButtonStub,
          TruncateTooltipCell: {
            template: '<span data-testid="truncate-cell"></span>'
          }
        }
      }
    })

    await wrapper.find('[data-testid="parcels-by-number-search"]').trigger('click')

    expect(getByNumber).toHaveBeenCalledWith('P-123')
  })

  it('routes to register view when register deal number is clicked', async () => {
    mockItems.value = [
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
    ]

    const wrapper = mount(ParcelsByNumberList, {
      global: {
        stubs: {
          ...vuetifyStubs,
          ActionButton: actionButtonStub,
          TruncateTooltipCell: {
            template: '<span data-testid="truncate-cell"></span>'
          }
        }
      }
    })

    await wrapper
      .find('[data-testid="parcels-by-number-cell-registerDealNumber-42"]')
      .trigger('click')

    expect(router.push).toHaveBeenCalledWith('/register/edit/7')
  })

  it('replaces the comment with the ДО1 number and keeps the previous declaration clickable', async () => {
    parcelsBnSortBy.value = [{ key: 'dTagComment', order: 'desc' }]
    mockItems.value = [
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
    ]

    const expectedNavigation = {
      name: 'Редактирование посылки',
      params: { id: 100, registerId: 8 },
      query: {
        mode: OP_MODE_PAPERWORK,
        returnUrl: '/parcels/by-number'
      }
    }

    const wrapper = mount(ParcelsByNumberList, {
      global: {
        stubs: {
          ...vuetifyStubs,
          ActionButton: actionButtonStub,
          TruncateTooltipCell: {
            props: ['text'],
            template: '<span>{{ text }}</span>'
          }
        }
      }
    })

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
    mockItems.value = [{ id: 101, do1Number: null, dTagComment: 'Comment-101' }]

    const wrapper = mount(ParcelsByNumberList, {
      global: { stubs: { ...vuetifyStubs, ActionButton: actionButtonStub } }
    })

    expect(wrapper.get('[data-testid="parcels-by-number-cell-do1Number-101"]').text()).toBe('')
    expect(parcelsBnSortBy.value).toEqual([{ key: 'do1Number', order: 'desc' }])

    parcelsBnSortBy.value = ['dTagComment']
    await nextTick()
    expect(parcelsBnSortBy.value).toEqual([{ key: 'id', order: 'asc' }])
  })

  it('shows alert when number is empty', async () => {
    const wrapper = mount(ParcelsByNumberList, {
      global: {
        stubs: {
          ...vuetifyStubs,
          ActionButton: actionButtonStub,
          TruncateTooltipCell: {
            template: '<span data-testid="truncate-cell"></span>'
          }
        }
      }
    })

    await wrapper.find('[data-testid="parcels-by-number-search"]').trigger('click')

    expect(alertError).toHaveBeenCalledWith('Введите номер посылки')
    expect(getByNumber).not.toHaveBeenCalled()
  })

})
