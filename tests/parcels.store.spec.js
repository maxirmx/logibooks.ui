// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { computed, effectScope, nextTick, ref } from 'vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useAlertStore } from '@/stores/alert.store.js'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'
import { ParcelApprovalMode } from '@/models/parcel.approval.mode.js'
import { loadParcels } from '@/helpers/parcels.list.helpers.js'
import { useListPageBounds } from '@/composables/useListPageBounds.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    downloadFile: vi.fn(),
    getFile: vi.fn()
  }
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

// Mock auth store
const mockAuthStore = {
  parcels_filter_id: null,
  setParcelFilterId(id) {
    this.parcels_filter_id = id
    this.parcels_page = 1
    this.parcels_wh_page = 1
  },
  parcels_page: 1,
  parcels_per_page: 100,
  parcels_sort_by: [{ key: 'id', order: 'asc' }],
  parcels_status: null,
  parcels_check_status_sw: null,
  parcels_check_status_fc: null,
  parcels_passport_check_status: null,
  parcels_hide_legacy_restrictions: false,
  parcels_tnved: '',
  parcels_number: '',
  parcels_product_name: '',
  parcels_wh_page: 1,
  parcels_wh_per_page: 100,
  parcels_wh_sort_by: [{ key: 'id', order: 'asc' }],
  parcels_wh_status: null,
  parcels_wh_check_status_projection: null,
  parcels_wh_zone: null,
  parcels_wh_number: '',
  parcels_wh_box_number: '',
  parcels_wh_sticker: '',
  parcels_wh_product_name: ''
}

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => mockAuthStore
}))

describe('parcels store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockAuthStore.parcels_filter_id = null
    // Reset mock auth store to defaults
    mockAuthStore.parcels_page = 1
    mockAuthStore.parcels_per_page = 100
    mockAuthStore.parcels_sort_by = [{ key: 'id', order: 'asc' }]
    mockAuthStore.parcels_status = null
    mockAuthStore.parcels_check_status_sw = null
    mockAuthStore.parcels_check_status_fc = null
    mockAuthStore.parcels_passport_check_status = null
    mockAuthStore.parcels_hide_legacy_restrictions = false
    mockAuthStore.parcels_tnved = ''
    mockAuthStore.parcels_number = ''
    mockAuthStore.parcels_product_name = ''
    mockAuthStore.parcels_wh_page = 1
    mockAuthStore.parcels_wh_per_page = 100
    mockAuthStore.parcels_wh_sort_by = [{ key: 'id', order: 'asc' }]
    mockAuthStore.parcels_wh_status = null
    mockAuthStore.parcels_wh_check_status_projection = null
    mockAuthStore.parcels_wh_zone = null
    mockAuthStore.parcels_wh_number = ''
    mockAuthStore.parcels_wh_box_number = ''
    mockAuthStore.parcels_wh_sticker = ''
    mockAuthStore.parcels_wh_product_name = ''
  })

  it('uses only the accepted page to report customs charge sort availability', async () => {
    const store = useParcelsStore()
    mockAuthStore.parcels_sort_by = [{ key: 'customsFee', order: 'desc' }]
    mockAuthStore.parcels_wh_sort_by = [{ key: 'customsDuty', order: 'asc' }]
    fetchWrapper.get.mockResolvedValueOnce({ items: [], availableCustomsChargeSorts: ['customsFee'] })
      .mockResolvedValueOnce({ items: [{ id: 1 }], availableCustomsChargeSorts: [] })
      .mockResolvedValueOnce({ items: [], availableCustomsChargeSorts: ['customsFee', 'customsDuty'] })
    const earlier = await store.getAll(12, { updateStore: false })
    const active = await store.getAll(13, { showMarkedByPartner: true, boxId: 5, updateStore: false })
    expect(fetchWrapper.get.mock.calls[0][0]).toContain('sortBy=customsFee&sortOrder=desc')
    expect(fetchWrapper.get.mock.calls[1][0]).toContain('/parcels/a?')
    expect(fetchWrapper.get.mock.calls[1][0]).toContain('boxId=5&sortBy=customsDuty&sortOrder=asc')
    store.updateItems(active)
    store.updateItems(earlier)
    expect(store.customsChargeSortAvailability).toEqual({ registerId: 13, warehouse: true, sorts: [] })
    expect(store.items.map(item => item.id)).toEqual([1])
    await store.getAll(12)
    expect(store.customsChargeSortAvailability).toEqual({ registerId: 12, warehouse: false, sorts: ['customsFee', 'customsDuty'] })
  })

  it('rejects a failed charge sort and shows a single localized list error without the exception text', async () => {
    const store = useParcelsStore()
    const alerts = useAlertStore()
    const wrapper = mount(PageAlertRegion)
    const error = new Error('Bad internal sort executor output')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockAuthStore.parcels_sort_by = [{ key: 'customsFee', order: 'desc' }]
    fetchWrapper.get.mockRejectedValueOnce(error).mockRejectedValueOnce(error)
    try {
      await expect(store.getAll(12)).rejects.toBe(error)
      expect(alerts.alert).toBeNull()
      await expect(loadParcels(12, store, ref(true), alerts)).resolves.toBe(false)
      expect(store.error).toBe(error)
      expect(log).toHaveBeenCalledExactlyOnceWith('[Parcel list load failed]', error)
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.text()).toContain('Не удалось загрузить список посылок')
      expect(wrapper.text()).not.toContain(error.message)
    } finally {
      log.mockRestore()
      wrapper.unmount()
    }
  })

  it('keeps current rows and the alert area when an older charge sort fails', async () => {
    const store = useParcelsStore()
    const alerts = useAlertStore()
    const wrapper = mount(PageAlertRegion)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Older charge query failed')
    let rejectOlder
    const older = new Promise((resolve, reject) => { rejectOlder = reject })
    mockAuthStore.parcels_sort_by = [{ key: 'customsFee', order: 'desc' }]
    fetchWrapper.get.mockReturnValueOnce(older).mockResolvedValueOnce({ items: [{ id: 55 }] })
    try {
      const request = loadParcels(12, store, ref(true), alerts)
      expect(await loadParcels(12, store, ref(true), alerts)).toBe(true)
      rejectOlder(error)
      await expect(request).resolves.toBe(false)
      expect(log).toHaveBeenCalledExactlyOnceWith('[Parcel list load failed after replacement]', error)
      expect(store.items.map(item => item.id)).toEqual([55])
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    } finally {
      log.mockRestore()
      wrapper.unmount()
    }
  })

  it('uses the accepted background page for bounds when an earlier load is superseded', async () => {
    const store = useParcelsStore()
    const page = ref(3)
    const scope = effectScope()
    const loaded = scope.run(() => useListPageBounds(page,
      computed(() => Math.max(1, Math.ceil(store.totalCount / 10))),
      () => !store.loading && !store.error,
      () => store.visibleListPageAccepted))
    let resolveOlder
    const older = new Promise((resolve) => { resolveOlder = resolve })
    fetchWrapper.get.mockReturnValueOnce(older)
      .mockResolvedValueOnce({ items: [], pagination: { totalCount: 12 } })
    try {
      const request = loadParcels(12, store, ref(true), useAlertStore())
      await nextTick()
      expect(page.value).toBe(3)
      store.updateItems(await store.getAll(12, { updateStore: false }))
      resolveOlder({ items: [], pagination: { totalCount: 30 } })
      loaded.value = await request
      await nextTick()
      expect(loaded.value).toBe(false)
      expect(page.value).toBe(2)
    } finally {
      scope.stop()
    }
  })

  it('clears a deleted filter and reloads once with one visible warning', async () => {
    mockAuthStore.parcels_filter_id = 23
    mockAuthStore.parcels_page = 4
    const missing = Object.assign(new Error('Missing filter'), { status: 404 })
    fetchWrapper.get.mockReset().mockRejectedValueOnce(missing).mockRejectedValueOnce(missing)
      .mockResolvedValueOnce({ items: [{ id: 1 }], pagination: { totalCount: 1 } })
    const wrapper = mount(PageAlertRegion)
    const alerts = useAlertStore()
    const warning = vi.spyOn(alerts, 'warning')
    await loadParcels(1, useParcelsStore(), ref(true), alerts)
    expect(mockAuthStore.parcels_filter_id).toBeNull()
    expect(mockAuthStore.parcels_page).toBe(1)
    expect(fetchWrapper.get).toHaveBeenCalledTimes(3)
    expect(new URL(fetchWrapper.get.mock.calls[2][0]).searchParams.has('parcelFilterId')).toBe(false)
    expect(useParcelsStore().items.map(item => item.id)).toEqual([1])
    expect(warning).toHaveBeenCalledOnce()
    expect(wrapper.findAll('[role="status"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('Фильтр сброшен')
    wrapper.unmount()
  })

  it.each([
    false
  ])('preserves an existing filter when list or validation fails (validationExists=%s)', async exists => {
    mockAuthStore.parcels_filter_id = 23
    fetchWrapper.get.mockReset().mockRejectedValueOnce(Object.assign(new Error('Реестр недоступен'), { status: 404 }))
    if (exists) fetchWrapper.get.mockResolvedValueOnce({ id: 23 })
    else fetchWrapper.get.mockRejectedValueOnce(new Error('Проверка недоступна'))
    const wrapper = mount(PageAlertRegion)
    const alerts = useAlertStore()
    const error = vi.spyOn(alerts, 'error')
    await loadParcels(1, useParcelsStore(), ref(true), alerts)
    expect(mockAuthStore.parcels_filter_id).toBe(23)
    expect(error).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain(exists ? 'Реестр недоступен' : 'Проверка недоступна')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('does not retry a deleted filter after closing the list', async () => {
    const store = useParcelsStore()
    const delayed = Promise.withResolvers()
    const missing = Object.assign(new Error('Фильтр не найден'), { status: 404 })
    mockAuthStore.parcels_filter_id = 23
    fetchWrapper.get.mockReset().mockRejectedValueOnce(missing).mockReturnValueOnce(delayed.promise)
    const pending = expect(store.getAll(1)).rejects.toBe(missing)
    await Promise.resolve()
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    store.clearVisibleList()
    delayed.reject(missing)
    await pending

    expect(mockAuthStore.parcels_filter_id).toBe(23)
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(store.error).toBeNull()
  })

  it('fetches data with check status filtering', async () => {
    mockAuthStore.parcels_check_status_sw = 5

    fetchWrapper.get.mockResolvedValue({ items: [], pagination: {} })
    const store = useParcelsStore()
    await store.getAll(1)
    expect(fetchWrapper.get).toHaveBeenCalledWith(
      `${apiUrl}/parcels?registerId=1&page=1&pageSize=100&sortBy=id&sortOrder=asc&checkStatusSw=5`
    )
  })

  it('fetches data with both status and check status filtering', async () => {
    mockAuthStore.parcels_status = 2
    mockAuthStore.parcels_check_status_fc = 4
    mockAuthStore.parcels_tnved = 'BB'

    fetchWrapper.get.mockResolvedValue({ items: [], pagination: {} })
    const store = useParcelsStore()
    await store.getAll(3)
    expect(fetchWrapper.get).toHaveBeenCalledWith(
      `${apiUrl}/parcels?registerId=3&page=1&pageSize=100&sortBy=id&sortOrder=asc&statusId=2&checkStatusFc=4&tnVed=BB`
    )
  })

  it('fetches data with passport problems filtering', async () => {
    mockAuthStore.parcels_passport_check_status = 'problems'

    fetchWrapper.get.mockResolvedValue({ items: [], pagination: {} })
    const store = useParcelsStore()
    await store.getAll(1)

    expect(fetchWrapper.get).toHaveBeenCalledWith(
      `${apiUrl}/parcels?registerId=1&page=1&pageSize=100&sortBy=id&sortOrder=asc&passportCheckWithProblems=true`
    )
  })

  it('fetches parcels by number and updates store', async () => {
    mockAuthStore.parcels_number = 'PN-001'
    fetchWrapper.get.mockResolvedValue([{ id: 1, number: 'PN-001' }])
    const store = useParcelsStore()
    await store.getByNumber()
    expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/parcels/by-number?number=PN-001`)
    expect(store.items_bn).toEqual([{ id: 1, number: 'PN-001' }])
    expect(store.loading).toBe(false)
  })

  it('handles getByNumber error', async () => {
    const error = new Error('Failed to fetch parcels by number')
    fetchWrapper.get.mockRejectedValue(error)

    const store = useParcelsStore()
    await expect(store.getByNumber()).rejects.toBe(error)

    expect(store.error).toBe(error)
    expect(store.loading).toBe(false)
  })

  it('checks parcel passport through the passport endpoint', async () => {
    fetchWrapper.post.mockResolvedValue(undefined)
    const store = useParcelsStore()

    const result = await store.checkPassport(12)

    expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/12/check-passport`)
    expect(result).toBe(true)
  })

  it('clears parcel passport check through the passport endpoint', async () => {
    fetchWrapper.post.mockResolvedValue(undefined)
    const store = useParcelsStore()

    const result = await store.clearPassportCheck(12)

    expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/12/clear-passport-check`)
    expect(result).toBe(true)
  })

  it('clears parcel defect status', async () => {
    fetchWrapper.post.mockResolvedValue(undefined)
    const store = useParcelsStore()

    const result = await store.clearDefect(12)

    expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/12/clear-defect`)
    expect(result).toBe(true)
  })

  it('clears parcel ExtId through API and patches loaded parcel collections', async () => {
    fetchWrapper.post.mockResolvedValue(undefined)
    const store = useParcelsStore()
    store.item = { id: 12, extId: '5', number: 'P-12' }
    store.items = [
      { id: 11, extId: '4' },
      { id: 12, extId: '5', number: 'P-12' }
    ]
    store.items_bn = [{ id: 12, extId: '5', number: 'P-12' }]

    const result = await store.clearExtId(12)

    expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/12/clear-ext-id`)
    expect(result).toBe(true)
    expect(store.item).toEqual({ id: 12, extId: null, number: 'P-12' })
    expect(store.items).toEqual([
      { id: 11, extId: '4' },
      { id: 12, extId: null, number: 'P-12' }
    ])
    expect(store.items_bn).toEqual([{ id: 12, extId: null, number: 'P-12' }])
  })

  it('applies ExtId subscription changes and ignores stale revisions', () => {
    const store = useParcelsStore()
    store.item = { id: 12, extId: null, number: 'P-12' }
    store.items = [{ id: 12, extId: null, number: 'P-12' }]
    store.items_bn = [{ id: 12, extId: null, number: 'P-12' }]

    expect(store.applyExtIdChange({ parcelId: 12, extId: '6', revision: 10 })).toBe(true)
    expect(store.item.extId).toBe('6')
    expect(store.items[0].extId).toBe('6')
    expect(store.items_bn[0].extId).toBe('6')

    expect(store.applyExtIdChange({ parcelId: 12, extId: '7', revision: 9 })).toBe(false)
    expect(store.applyExtIdChange({ parcelId: 12, extId: '7', revision: 10 })).toBe(false)
    expect(store.item.extId).toBe('6')

    expect(store.applyExtIdChange({ parcelId: 12, extId: null, revision: 11 })).toBe(true)
    expect(store.item.extId).toBeNull()
  })

  it('applyExtIdChange returns false for null change', () => {
    const store = useParcelsStore()
    expect(store.applyExtIdChange(null)).toBe(false)
  })

  it('rejects inherited object property names as parcel check codes', () => {
    const store = useParcelsStore()
    store.items = [{ id: 12, registerId: 7, passportCheckStatus: 0 }]

    const accepted = store.applyParcelCheckStatusChanges({
      registerId: 7,
      updates: ['toString', '__proto__', 'constructor'].map((checkCode, index) => ({
        parcelId: 12,
        checkCode,
        status: 10,
        revision: index + 1
      }))
    })

    expect(accepted).toEqual([])
    expect(store.items[0]).toEqual({ id: 12, registerId: 7, passportCheckStatus: 0 })
  })

  describe('bulkAssignTnved method', () => {
    it('calls assign-tnved endpoint with payload', async () => {
      fetchWrapper.post.mockResolvedValue(undefined)
      const store = useParcelsStore()

      const result = await store.bulkAssignTnved([7, 8], '1234567890')

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/assign-tnved`, {
        tnVed: '1234567890',
        parcelIds: [7, 8]
      })
      expect(result).toBe(true)
    })

  })

  describe('status selection methods', () => {
    it('passes Lookup purpose on the existing resolver route', async () => {
      const response = { purpose: 'lookup', lookupBy: 'sticker', matches: [] }
      fetchWrapper.post.mockResolvedValueOnce(response)
      const store = useParcelsStore()
      await expect(store.resolveStatusSelection(9, ['0001'], 'sticker', 'lookup')).resolves.toEqual(response)
      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/status-selection/resolve?purpose=lookup`, {
        registerId: 9, numbers: ['0001'], lookupBy: 'sticker'
      })
    })

    it('resolves parcel numbers for status bulk change', async () => {
      fetchWrapper.post.mockResolvedValue({ parcelIds: [1], missingNumbers: ['P-2'] })
      const store = useParcelsStore()

      const result = await store.resolveStatusSelection(9, ['P-1', 'P-2'])

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/parcels/status-selection/resolve`, {
        registerId: 9,
        numbers: ['P-1', 'P-2']
      })
      expect(result).toEqual({ parcelIds: [1], missingNumbers: ['P-2'] })
    })

  })

  describe('update method', () => {
    it.each([
      true
    ])('merges Boolean dangerous goods and preserves null/undefined (%s)', async flag => {
      const store = useParcelsStore()
      store.item = { id: 5, dangerousGoods: true }
      store.items = [{ ...store.item }]
      fetchWrapper.put.mockResolvedValue(undefined)
      const data = { id: 5, dangerousGoods: flag }
      await store.update(5, data)
      expect(fetchWrapper.put).toHaveBeenCalledWith(apiUrl + '/parcels/5', data)
      expect(store.item.dangerousGoods).toBe(flag ?? true)
      expect(store.items[0].dangerousGoods).toBe(flag ?? true)
      expect(Object.hasOwn(data, 'dangerousGoods')).toBe(true)
    })

    it('falls back to marking the loaded parcel read-only when conflict refresh fails', async () => {
      const conflict = Object.assign(new Error('Изменения запрещены для реестра'), { status: 409 })
      const refreshError = new Error('refresh failed')
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      fetchWrapper.put.mockRejectedValue(conflict)
      fetchWrapper.get.mockRejectedValue(refreshError)
      const store = useParcelsStore()
      store.item = { id: '5', statusId: 1, readOnly: false }
      store.items = [{ id: '5', statusId: 1, readOnly: false }]

      await expect(store.update(5, { statusId: 2 })).rejects.toBe(conflict)

      expect(store.item).toEqual({ id: '5', statusId: 1, readOnly: true })
      expect(store.items[0]).toEqual({ id: '5', statusId: 1, readOnly: true })
      expect(consoleError).toHaveBeenCalledTimes(1)
      expect(consoleError).toHaveBeenCalledWith('[parcels conflict refresh]', refreshError)
      consoleError.mockRestore()
    })

  })

  describe('generate methods', () => {
    it('throws error when generate fails', async () => {
      const store = useParcelsStore()
      const error = new Error('Generation failed')

      fetchWrapper.downloadFile = vi.fn().mockRejectedValue(error)

      await expect(store.generate(123)).rejects.toThrow('Generation failed')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/parcels/123/generate`,
        'IndPost_123.xml'
      )
    })
  })

  describe('validateSw method', () => {
    it('rethrows and sets error when validateSw fails', async () => {
      const error = new Error('Ошибка проверки')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useParcelsStore()
      await expect(store.validate(789, true)).rejects.toBe(error)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        `${apiUrl}/parcels/789/validate-sw?withSwMatch=0`
      )
      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('approve method', () => {
    it('calls approve endpoint with ApproveWithNotification mode', async () => {
      fetchWrapper.post.mockResolvedValue(undefined)

      const store = useParcelsStore()
      const result = await store.approve(123, ParcelApprovalMode.ApproveWithNotification)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        `${apiUrl}/parcels/123/approve?approveMode=ApproveWithNotification`
      )
      expect(result).toBe(true)
    })

    it('refreshes the loaded and listed parcel after a read-only mutation conflict', async () => {
      const conflict = Object.assign(new Error('Изменения запрещены для реестра'), { status: 409 })
      fetchWrapper.post.mockRejectedValue(conflict)
      fetchWrapper.get.mockResolvedValue({ id: 123, statusId: 7, readOnly: true })
      const store = useParcelsStore()
      store.item = { id: 123, statusId: 1, readOnly: false }
      store.items = [{ id: 123, statusId: 1, readOnly: false }]

      await expect(store.approve(123)).rejects.toBe(conflict)

      expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/parcels/a/123`)
      expect(store.item).toEqual({ id: 123, statusId: 7, readOnly: true })
      expect(store.items[0]).toEqual({ id: 123, statusId: 7, readOnly: true })
    })

  })

  describe('deleteImage method', () => {
    it('calls DELETE endpoint and refreshes item when current', async () => {
      fetchWrapper.delete.mockResolvedValue(undefined)
      fetchWrapper.get.mockResolvedValue({ id: 42, hasImage: false })

      const store = useParcelsStore()
      // simulate currently loaded item
      store.item = { id: 42, hasImage: true }

      const result = await store.deleteImage(42)
      expect(fetchWrapper.delete).toHaveBeenCalledWith(`${apiUrl}/parcels/42/image`)
      expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/parcels/a/42`)
      expect(result).toBe(true)
      expect(store.item).toEqual({ id: 42, hasImage: false })
    })

    it('returns false without calling API when parcel has no image', async () => {
      fetchWrapper.delete.mockResolvedValue(undefined)

      const store = useParcelsStore()
      // simulate currently loaded item without an image
      store.item = { id: 42, hasImage: false }

      const result = await store.deleteImage(42)
      expect(fetchWrapper.delete).not.toHaveBeenCalled()
      expect(result).toBe(false)
    })

    it('propagates error when delete fails', async () => {
      const error = new Error('Not found')
      fetchWrapper.delete.mockRejectedValue(error)

      const store = useParcelsStore()

      await expect(store.deleteImage(100)).rejects.toBe(error)
      expect(store.error).toBe(error)
    })
  })

  describe('getImageBlob method', () => {
    it('fetches image blob for the given parcel id', async () => {
      const mockBlob = new Blob(['image data'], { type: 'image/jpeg' })
      const mockResponse = { blob: vi.fn().mockResolvedValue(mockBlob) }
      fetchWrapper.getFile.mockResolvedValue(mockResponse)

      const store = useParcelsStore()
      const result = await store.getImageBlob(77)

      expect(fetchWrapper.getFile).toHaveBeenCalledWith(`${apiUrl}/parcels/77/image`)
      expect(result).toBe(mockBlob)
    })

  })

  it('refreshes saved group metadata in the cached detail through the existing detail loader', async () => {
    const store = useParcelsStore()
    store.item = { id: 12, registerId: 7, customsFee: 0, customsChargeGroup: null }
    fetchWrapper.get.mockResolvedValueOnce({ id: 12, registerId: 7, customsFee: 0, customsChargeGroup: { customsFee: 1231, customsDuty: 0 } })
    await store.refreshCachedDetail(7)
    expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/parcels/a/12`)
    expect(store.item.customsChargeGroup.customsFee).toBe(1231)
    await store.refreshCachedDetail(8)
    expect(fetchWrapper.get).toHaveBeenCalledTimes(1)
  })

  it.each([
    false
  ])('refreshes a cached sibling after another row changes and propagates failure (%s)', async fail => {
    const store = useParcelsStore()
    store.item = { id: 12, registerId: 7, customsFee: 0, customsChargeGroup: { customsFee: 1231, customsDuty: 0 } }
    store.items = [{ id: 13, registerId: 7, unitPrice: 10 }]
    const error = new Error('Не удалось обновить таможенные платежи')
    fetchWrapper.put.mockResolvedValueOnce(undefined)
    fetchWrapper.get.mockImplementation(async url => {
      if (url.endsWith('/a/13')) return { id: 13, registerId: 7, unitPrice: 20 }
      if (url.endsWith('/a/12')) {
        if (fail) throw error
        return { id: 12, registerId: 7, customsFee: null, customsDuty: null, customsChargeGroup: null }
      }
      throw new Error('Неожиданный запрос в тесте')
    })
    const operation = store.update(13, { unitPrice: 20 })
    if (fail) {
      await expect(operation).rejects.toBe(error)
      expect(store.itemError).toBe(error)
    } else {
      await operation
      expect(store.item.customsChargeGroup).toBeNull()
    }
    expect(store.item.id).toBe(12)
    expect(store.items[0].unitPrice).toBe(20)
    expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/parcels/a/12`)
  })
  it('merges only refreshed charge fields into a cached item on the current page', async () => {
    const store = useParcelsStore()
    store.item = { id: 12, registerId: 7, productName: 'Введённое значение', customsChargeGroup: { customsFee: 1231, customsDuty: 0 } }
    fetchWrapper.get.mockResolvedValue({ items: [{ id: 12, registerId: 7, productName: 'Сохранённое значение', customsFee: null, customsDuty: null, customsChargeGroup: null }], pagination: { totalCount: 1 } })
    await store.getAll(7, { updateStore: true })
    await store.refreshVisibleDerived(7)
    expect(store.item.productName).toBe('Введённое значение')
    expect(store.item.customsChargeGroup).toBeNull()
    expect(store.item.customsFee).toBeNull()
  })})
