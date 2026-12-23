// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useRegistersStore } from '@/stores/registers.store.js'
import { FeacnMatchMode } from '@/models/feacn.match.mode.js'
import { InvoiceOptionalColumns } from '@/models/invoice.optional.columns.js'
import { InvoiceParcelSelection } from '@/models/invoice.parcel.selection.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'

describe('WB operation routes', () => {
  beforeEach(() => { setActivePinia(createPinia()); vi.clearAllMocks() })
  it('returns start/read/cancel results and propagates failure without an automatic retry', async () => {
    const store = useRegistersStore(), progress = { simulation: true }
    fetchWrapper.post.mockResolvedValue(progress); fetchWrapper.get.mockResolvedValue(progress)
    expect(await store.startWbSync(7, 'a/b')).toBe(progress)
    expect(fetchWrapper.post).toHaveBeenCalledWith(apiUrl + '/registers/7/wb-sync?operationId=a%2Fb', {})
    expect(await store.getWbSync(7, 'a/b')).toBe(progress)
    expect(fetchWrapper.get).toHaveBeenCalledWith(apiUrl + '/registers/7/wb-sync/a%2Fb')
    expect(await store.cancelWbSync(7, 'a/b')).toBe(progress)
    expect(fetchWrapper.post).toHaveBeenLastCalledWith(apiUrl + '/registers/7/wb-sync/a%2Fb/cancel', {})
    fetchWrapper.post.mockRejectedValueOnce(new Error('offline'))
    await expect(store.startWbSync(7, 'op')).rejects.toThrow('offline')
    expect(fetchWrapper.post).toHaveBeenCalledTimes(3)
  })
})
vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn(),
    postFile: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    downloadFile: vi.fn()
  }
}))

const refreshCachedDetail = vi.fn().mockResolvedValue(undefined)

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({ invalidateDerived: vi.fn(), refreshDerived: vi.fn().mockResolvedValue(undefined), refreshVisibleDerived: vi.fn().mockResolvedValue(undefined), refreshCachedDetail }),
  buildParcelsFilterParams: vi.fn((authStore, additionalParams = {}) => {
    const params = new URLSearchParams(additionalParams)

    // Add sorting parameters
    params.append('sortBy', authStore.parcels_sort_by?.[0]?.key || 'id')
    params.append('sortOrder', authStore.parcels_sort_by?.[0]?.order || 'asc')

    if (authStore.parcels_status !== null && authStore.parcels_status !== undefined) {
      params.append('statusId', authStore.parcels_status.toString())
    }

    if (
      authStore.parcels_check_status_sw !== null &&
      authStore.parcels_check_status_sw !== undefined
    ) {
      params.append('checkStatusSw', authStore.parcels_check_status_sw.toString())
    }

    if (
      authStore.parcels_check_status_fc !== null &&
      authStore.parcels_check_status_fc !== undefined
    ) {
      params.append('checkStatusFc', authStore.parcels_check_status_fc.toString())
    }

    if (
      authStore.parcels_passport_check_status !== null &&
      authStore.parcels_passport_check_status !== undefined
    ) {
      if (authStore.parcels_passport_check_status === 'problems') {
        params.append('passportCheckWithProblems', 'true')
      } else {
        params.append('passportCheckStatus', authStore.parcels_passport_check_status.toString())
      }
    }

    if (authStore.parcels_tnved) {
      params.append('tnVed', authStore.parcels_tnved)
    }

    return params
  })
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

// Mock auth store
vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: vi.fn()
}))

// Mock console methods to reduce test output clutter
const originalConsoleLog = console.log
const originalConsoleError = console.error

describe('registers store', () => {
  const validIncoterms = [
    { value: 2, name: 'Перевозка оплачена до', charCode: 'CPT' }
  ]

  // Default mock auth store values
  const defaultAuthStore = {
    registers_page: 1,
    registers_per_page: 10,
    registers_sort_by: [{ key: 'id', order: 'asc' }],
    registers_search: '',
    registers_procedure: 'all',
    registers_wh_page: 1,
    registers_wh_per_page: 10,
    registers_wh_sort_by: [{ key: 'id', order: 'asc' }],
    registers_wh_search: '',
    registers_wh_procedure: 'all',
    parcels_sort_by: [{ key: 'id', order: 'asc' }],
    parcels_status: null,
    parcels_check_status_sw: null,
    parcels_check_status_fc: null,
    parcels_passport_check_status: null,
    parcels_tnved: ''
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    // Set default mock for auth store
    useAuthStore.mockReturnValue(defaultAuthStore)
    // Suppress console output during tests
    console.log = vi.fn()
    console.error = vi.fn()
  })

  afterEach(() => {
    // Restore original console methods
    console.log = originalConsoleLog
    console.error = originalConsoleError
  })

  describe('getAll method', () => {
    describe('API format with pagination metadata', () => {
      it('handles new format with missing items property', async () => {
        const mockResponse = {
          pagination: {
            totalCount: 0,
            hasNextPage: false,
            hasPreviousPage: false
          }
          // No items property
        }
        fetchWrapper.get.mockResolvedValue(mockResponse)

        const store = useRegistersStore()
        await store.getAll()

        expect(store.items).toEqual([]) // Default to empty array
        expect(store.totalCount).toBe(0)
        expect(store.hasNextPage).toBe(false)
        expect(store.hasPreviousPage).toBe(false)
      })
    })

  })

  describe('setDestinationField function', () => {
    beforeEach(() => {
      vi.clearAllMocks()
    })

    it('sets destination to "in" when register is null', () => {
      const register = null
      const store = useRegistersStore()
      // Access the internal setDestinationField function by triggering getAll
      fetchWrapper.get.mockResolvedValue({
        items: [register],
        pagination: { totalCount: 0, hasNextPage: false, hasPreviousPage: false }
      })

      // Test with null register - should handle gracefully
      expect(() => store.getAll()).not.toThrow()
    })

  })

  describe('return register methods', () => {
    it('creates a return register and applies destination fields to the response', async () => {
      const response = {
        id: 99,
        customsProcedureCode: 1,
        companyId: 2,
        theOtherCompanyId: 3,
        theOtherCountryCode: 860
      }
      const payload = {
        warehouseId: 12,
        senderCompanyId: 2,
        receiverCompanyId: 3,
        customsProcedureCode: 60,
        parcelSelectionMode: 2,
        parcelStatusId: 5,
        registerIds: [7, 8]
      }
      fetchWrapper.post.mockResolvedValue(response)

      const store = useRegistersStore()
      store.ops.customsProcedures = [{ value: 1, name: 'Возврат', isExport: false, charCode: '01' }]
      const result = await store.createReturnRegister(payload)

      expect(result).toBe(response)
      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/return-register`, payload)
      expect(result.destination).toBe('in')
      expect(result.senderId).toBe(3)
      expect(result.recipientId).toBe(2)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('stores and rethrows return-register request errors', async () => {
      const error = new Error('return register failed')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useRegistersStore()
      await expect(
        store.createReturnRegister({
          warehouseId: 12,
          senderCompanyId: 2,
          receiverCompanyId: 3,
          registerIds: [7]
        })
      ).rejects.toThrow('return register failed')

      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })
  })

  describe('upload method', () => {
    it('uploads file with transfer2Re flag', async () => {
      const file = new File(['data'], 'test.xlsx')
      const customerId = 123
      const customsProcedure = 1
      fetchWrapper.postFile.mockResolvedValue({ id: 3 })

      const store = useRegistersStore()
      await store.upload(file, customerId, customsProcedure, false, true)

      expect(fetchWrapper.postFile).toHaveBeenCalled()
      expect(fetchWrapper.postFile.mock.calls[0][0]).toBe(
        `${apiUrl}/registers/upload?registerType=123&customsProcedure=1&checkForDuplicates=false&transfer2Re=true&autoSplit=false&incotermsCode=2`
      )
      const formData = fetchWrapper.postFile.mock.calls[0][1]
      expect(formData instanceof FormData).toBe(true)
      expect(formData.get('file')).toBe(file)
    })

    it('adds selectedCurrency only when retrying a mixed-currency upload', async () => {
      const file = new File(['data'], 'mixed.xlsx')
      fetchWrapper.postFile.mockResolvedValue({ success: true, registerId: 5 })

      const store = useRegistersStore()
      await store.upload(file, 123, 1, true, false, 'UZS')

      expect(fetchWrapper.postFile.mock.calls[0][0]).toBe(
        `${apiUrl}/registers/upload?registerType=123&customsProcedure=1&checkForDuplicates=true&transfer2Re=false&autoSplit=false&incotermsCode=2&selectedCurrency=UZS`
      )
      expect(fetchWrapper.postFile.mock.calls[0][1].get('file')).toBe(file)
    })

    it.each([
      null
    ])('defaults a missing Incoterms code to CPT (%s)', async (value) => {
      const file = new File(['data'], 'default-incoterms.xlsx')
      fetchWrapper.postFile.mockResolvedValue({ success: true, registerId: 7 })

      const store = useRegistersStore()
      await store.upload(file, 123, 10, true, false, null, value)

      expect(fetchWrapper.postFile.mock.calls[0][0]).toBe(
        `${apiUrl}/registers/upload?registerType=123&customsProcedure=10&checkForDuplicates=true&transfer2Re=false&autoSplit=false&incotermsCode=2`
      )
    })

    it.each([[undefined, true], [false, false]])('sends autoSplit=%s on reimport and propagates upload failures', async (value, expected) => {
      const file = new File(['data'], 'reimport.xlsx')
      const error = new Error('upload failed')
      fetchWrapper.postFile.mockRejectedValueOnce(error)
      const store = useRegistersStore()

      await expect(store.upload(file, 123, 60, true, false, null, 2, value)).rejects.toBe(error)
      expect(fetchWrapper.postFile.mock.calls[0][0]).toContain(`&autoSplit=${expected}&`)
      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })

    it('throws when checkForDuplicates is missing', async () => {
      const file = new File(['data'], 'test.xlsx')
      const store = useRegistersStore()

      await expect(store.upload(file, 123, 1)).rejects.toThrow(
        'checkForDuplicates parameter is required and must be boolean'
      )
      expect(fetchWrapper.postFile).not.toHaveBeenCalled()
    })

  })

  describe('updateWeightsFromFile method', () => {
    it('stores and rethrows weight upload errors', async () => {
      const error = new Error('weight upload failed')
      fetchWrapper.postFile.mockRejectedValue(error)

      const store = useRegistersStore()
      await expect(
        store.updateWeightsFromFile(42, new File(['data'], 'ozon.xlsx'))
      ).rejects.toThrow('weight upload failed')

      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })
  })

  describe('setParcelStatuses method', () => {
    beforeEach(() => {
      // Mock fetchWrapper.put for setParcelStatuses tests
      fetchWrapper.put = vi.fn()
    })

    it('clears previous error on successful setParcelStatuses request', async () => {
      const store = useRegistersStore()

      // First request fails
      fetchWrapper.put.mockRejectedValueOnce(new Error('First error'))
      await expect(store.setParcelStatuses(123, 456)).rejects.toThrow('First error')
      expect(store.error).toBeTruthy()

      // Second request succeeds
      fetchWrapper.put.mockResolvedValue({ success: true })
      await store.setParcelStatuses(123, 456)
      expect(store.error).toBeNull()
    })
  })

  describe('setRegisterStatus method', () => {
    it('stores and rethrows setRegisterStatus errors', async () => {
      const error = new Error('Failed to update register status')
      fetchWrapper.put.mockRejectedValue(error)

      const store = useRegistersStore()
      await expect(store.setRegisterStatus(123, 456)).rejects.toThrow(error.message)

      expect(fetchWrapper.put).toHaveBeenCalledWith(`${apiUrl}/registers/123`, { statusId: 456 })
      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })

    it('sets loading while setRegisterStatus is pending', async () => {
      let resolvePromise
      const promise = new Promise((resolve) => {
        resolvePromise = resolve
      })
      fetchWrapper.put.mockReturnValue(promise)

      const store = useRegistersStore()
      const setStatusPromise = store.setRegisterStatus(123, 456)

      expect(store.loading).toBe(true)

      resolvePromise({})
      await setStatusPromise

      expect(store.loading).toBe(false)
    })
  })

  describe('validation API', () => {
    it('starts validation for stop-words and returns handle', async () => {
      const handle = { id: '1234' }
      fetchWrapper.post.mockResolvedValue(handle)

      const store = useRegistersStore()
      const result = await store.validate(1, true)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        `${apiUrl}/registers/1/validate-sw?withSwMatch=0`
      )
      expect(result).toEqual(handle)
    })

    it('starts validation for FEACN and handles error', async () => {
      const error = new Error('Validation failed')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.validate(1, false)).rejects.toThrow('Validation failed')
      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/1/validate-fc`)
      expect(store.error).toBe(error)
    })

    it('handles validation progress error', async () => {
      const error = new Error('Progress check failed')
      fetchWrapper.get.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.getValidationProgress('abcd')).rejects.toThrow('Progress check failed')
      expect(store.error).toBe(error)
    })

  })

  describe('FEACN lookup API', () => {
    it('starts FEACN lookup with withFCMatch=2', async () => {
      const handle = { id: '5555' }
      fetchWrapper.post.mockResolvedValue(handle)

      const store = useRegistersStore()
      const result = await store.lookupFeacnCodes(42, FeacnMatchMode.FCMatchAndAssign)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        `${apiUrl}/registers/42/lookup-feacn-codes?withFCMatch=2`
      )
      expect(result).toEqual(handle)
    })

    it('handles FEACN lookup error', async () => {
      const error = new Error('Lookup failed')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.lookupFeacnCodes(1)).rejects.toThrow('Lookup failed')
      expect(store.error).toBe(error)
    })

    it('handles FEACN lookup progress error', async () => {
      const error = new Error('Progress check failed')
      fetchWrapper.get.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.getLookupFeacnCodesProgress('abcd')).rejects.toThrow(
        'Progress check failed'
      )
      expect(store.error).toBe(error)
    })

  })

  describe('passport check API', () => {
    it('rejects invalid passport state and accepts it after live state is reset', () => {
      const store = useRegistersStore()

      expect(
        store.applyPassportCheckState(0, {
          hasPendingPassportChecks: true,
          revision: 1
        })
      ).toBe(false)
      expect(
        store.applyPassportCheckState(42, {
          hasPendingPassportChecks: true,
          revision: 10
        })
      ).toBe(true)

      store.resetLivePassportCheckStates()

      expect(
        store.applyPassportCheckState(42, {
          hasPendingPassportChecks: false,
          revision: 9
        })
      ).toBe(true)
    })

    it('preserves hub passport state in a legacy array register response', async () => {
      fetchWrapper.get.mockResolvedValueOnce({
        customsProcedures: [],
        transportationTypes: [],
        incoterms: validIncoterms
      })
      const store = useRegistersStore()
      await store.getOps()

      let resolveRequest
      fetchWrapper.get.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRequest = resolve
        })
      )

      const request = store.getRegisters()
      store.applyPassportCheckState(42, {
        hasPendingPassportChecks: true,
        revision: 12
      })
      resolveRequest([
        {
          id: 42,
          hasPendingPassportChecks: false
        }
      ])

      await expect(request).resolves.toMatchObject([
        {
          id: 42,
          hasPendingPassportChecks: true
        }
      ])
    })

    it('posts register passport check request to the dedicated endpoint', async () => {
      fetchWrapper.post.mockResolvedValue(undefined)

      const store = useRegistersStore()
      const result = await store.checkPassports(42)

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/42/check-passports`)
      expect(result).toBe(true)
    })

    it('posts the presence-only register passport check with the explicit query flag', async () => {
      fetchWrapper.post.mockResolvedValue(undefined)

      const store = useRegistersStore()

      await expect(store.checkPassports(42, false)).resolves.toBe(true)
      expect(fetchWrapper.post).toHaveBeenCalledExactlyOnceWith(
        `${apiUrl}/registers/42/check-passports?validateWithAgredator=false`
      )
    })

    it.each([true, false])('sets error when register passport check fails (Agredator: %s)', async (mode) => {
      const error = new Error('Passport check failed')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.checkPassports(42, mode)).rejects.toBe(error)
      expect(store.error).toBe(error)
    })

    it('posts passport check finish request to the dedicated endpoint', async () => {
      fetchWrapper.post.mockResolvedValue(undefined)

      const store = useRegistersStore()
      const result = await store.finishPassportCheck(42)

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/42/finish-passport-check`)
      expect(result).toBe(true)
    })

    it('sets error when finishing passport checks fails', async () => {
      const error = new Error('Passport check finish failed')
      fetchWrapper.post.mockRejectedValue(error)

      const store = useRegistersStore()

      await expect(store.finishPassportCheck(42)).rejects.toThrow('Passport check finish failed')
      expect(store.error).toBe(error)
    })
  })

  describe('remove', () => {

    it('returns deletion handles, reads progress and propagates progress and cancel errors', async () => {
      const store = useRegistersStore()
      const url = apiUrl + '/registers/1/deletion/a%2Fb'
      fetchWrapper.delete.mockResolvedValueOnce({ id: 'a/b' })
      expect(await store.remove(1)).toEqual({ id: 'a/b' })
      expect(fetchWrapper.delete).toHaveBeenCalledWith(apiUrl + '/registers/1')
      const failure = new Error('offline')
      fetchWrapper.get.mockRejectedValueOnce(failure)
      fetchWrapper.post.mockRejectedValueOnce(failure)
      await expect(store.getDeletionProgress(1, 'a/b')).rejects.toBe(failure)
      await expect(store.cancelDeletion(1, 'a/b')).rejects.toBe(failure)
      expect(fetchWrapper.get).toHaveBeenCalledWith(url)
      expect(fetchWrapper.post).toHaveBeenCalledWith(url + '/cancel', {})
    })

    it('handles remove error', async () => {
      const error = new Error('Delete failed')
      fetchWrapper.delete.mockRejectedValue(error)

      const store = useRegistersStore()
      await expect(store.remove(1)).rejects.toBe(error)

      // Verify the original error is retained for reactive consumers.
      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })
  })

  describe('getById and update', () => {
    it.each(['resolve', 'reject'])('does not replace another register when an older request finishes with %s', async (outcome) => {
      const store = useRegistersStore()
      fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [], transportationTypes: [], incoterms: validIncoterms })
      await store.ensureOpsLoaded()
      let resolveOlder, rejectOlder
      fetchWrapper.get
        .mockImplementationOnce(() => new Promise((resolve, reject) => { resolveOlder = resolve; rejectOlder = reject }))
        .mockResolvedValueOnce({ id: 6 })
      const old = store.getById(5)
      const observed = outcome === 'reject' ? expect(old).rejects.toThrow('Old register failed') : expect(old).resolves.toMatchObject({ id: 5 })
      await store.getById(6)
      if (outcome === 'resolve') resolveOlder({ id: 5 })
      else rejectOlder(new Error('Old register failed'))
      await observed
      expect(store.item.id).toBe(6)
    })

    it('does not overwrite a newer detail or list read of the same register', async () => {
      const pending = Promise.withResolvers()
      const store = useRegistersStore()
      fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [], transportationTypes: [], incoterms: validIncoterms })
      await store.ensureOpsLoaded()
      store.item = { id: 5, invoiceNumber: 'initial' }
      store.items = [store.item]
      fetchWrapper.get.mockReturnValueOnce(pending.promise)
      const refresh = store.refreshReadOnlyRegister(5)

      fetchWrapper.get
        .mockResolvedValueOnce({ id: 5, invoiceNumber: 'new detail' })
        .mockResolvedValueOnce({ items: [{ id: 5, invoiceNumber: 'new list' }] })
      await store.getById(5)
      await store.getAll()
      pending.resolve({ id: 5, invoiceNumber: 'old lock snapshot', readOnly: true })
      await refresh

      expect(store.item.invoiceNumber).toBe('new detail')
      expect(store.items[0].invoiceNumber).toBe('new list')
    })

    it.each([
      undefined
    ])(
      'merges the lock (%s) without overwriting a newer derived invalidation',
      async (readOnly) => {
        const pending = Promise.withResolvers()
        const failure = new Error('Сервер недоступен')
        const store = useRegistersStore()
        store.item = { id: 5, readOnly: readOnly === false }
        store.items = [store.item]
        fetchWrapper.get.mockReturnValueOnce(pending.promise)
        const refresh = store.refreshReadOnlyRegister(5)

        store.invalidateDerived(5)
        if (readOnly === undefined) {
          const rejected = expect(refresh).rejects.toBe(failure)
          pending.reject(failure)
          await rejected
        } else {
          pending.resolve({ id: 5, derivedTotalsPending: false, readOnly })
          await refresh
        }

        const expected = { derivedTotalsPending: true, readOnly: readOnly ?? true }
        expect(store.item).toMatchObject(expected)
        expect(store.items[0]).toMatchObject(expected)
      }
    )

    it('refreshes the register and enters read-only mode after a stale conflict', async () => {
      const conflict = Object.assign(new Error('Изменения запрещены для реестра'), { status: 409 })
      fetchWrapper.put.mockRejectedValue(conflict)
      fetchWrapper.get.mockResolvedValue({
        id: 5,
        invoiceNumber: 'server-value',
        readOnly: true,
        customsProcedureCode: 10
      })
      const store = useRegistersStore()
      store.items = [{ id: 5, invoiceNumber: 'old', readOnly: false }]
      store.item = { id: 5, invoiceNumber: 'old', readOnly: false }

      await expect(store.update(5, { invoiceNumber: 'local-value' })).rejects.toBe(conflict)

      expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/registers/5`)
      expect(store.item.readOnly).toBe(true)
      expect(store.item.invoiceNumber).toBe('server-value')
      expect(store.items[0].readOnly).toBe(true)
    })
  })

  describe('download method', () => {
    it('requests a company layout with a distinct filename and retains the zone selection', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)
      await store.download(10, 'register_10.xlsx', 15, 'Зона 1', 'company')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/10/download?forZone=15&format=company`,
        'register_10_company_Зона_1.xlsx',
        { preferDefaultFilename: true }
      )
    })

    it('fetches availability and propagates a discovery error', async () => {
      const store = useRegistersStore()
      fetchWrapper.get.mockResolvedValueOnce({ company: { available: true } })
      expect(await store.getDownloadFormats(10)).toEqual({ company: { available: true } })
      expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/registers/10/download-formats`)
      const failure = new Error('offline')
      fetchWrapper.get.mockRejectedValueOnce(failure)
      await expect(store.getDownloadFormats(10)).rejects.toBe(failure)
      expect(store.error).toBe(failure)
    })
    it('rethrows when download fails', async () => {
      const store = useRegistersStore()
      const error = new Error('Download failed')
      fetchWrapper.downloadFile.mockRejectedValue(error)
      await expect(store.download(10)).rejects.toBe(error)
      expect(store.error).toEqual(error)
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/10/download`,
        'register_10.xlsx'
      )
    })

  })

  describe('downloadTechdoc method', () => {
    it('uses invoice number in filename and calls techdoc endpoint', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      const result = await store.downloadTechdoc(20, 'INV-20')

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/20/download-techdoc`,
        'тех-документация_INV-20-акциз.docx'
      )
      expect(result).toBe(true)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })
  })

  describe('downloadPackingList method', () => {
    it('uses a trimmed invoice number and calls packing list endpoint', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      const result = await store.downloadPackingList(24, ' INV-24 ')

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/24/download-packing-list`,
        'Packing_List_INV-24.xlsx'
      )
      expect(result).toBe(true)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('falls back to register id and stores then rethrows download errors', async () => {
      const store = useRegistersStore()
      const error = new Error('packing list failed')
      fetchWrapper.downloadFile.mockRejectedValue(error)

      await expect(store.downloadPackingList(25, '   ')).rejects.toThrow(error)

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/25/download-packing-list`,
        'Packing_List_25.xlsx'
      )
      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })
  })

  describe('downloadAdditionalRestrictions method', () => {
    it('downloads additional restrictions without a weight option', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      await store.downloadAdditionalRestrictions(22, null)

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/22/download-additional-restrictions`,
        'Дополнительные_изъятия_22.xlsx'
      )
    })

    it('stores and rethrows errors from fetch wrapper', async () => {
      const store = useRegistersStore()
      const error = new Error('Download failed')
      fetchWrapper.downloadFile.mockRejectedValue(error)

      await expect(store.downloadAdditionalRestrictions(23, 'INV-23')).rejects.toThrow(error)

      expect(store.error).toBe(error)
    })
  })

  describe('generate method', () => {
    beforeEach(() => fetchWrapper.post.mockResolvedValue({ handleId: 'archive' }))
    it('propagates error when download fails', async () => {
      const store = useRegistersStore()
      const error = new Error('fail')
      fetchWrapper.downloadFile.mockRejectedValue(error)
      await expect(store.generate(5)).rejects.toThrow('fail')
      expect(store.error).toBe(error)
    })

    it('starts once with POST, handles missing handles, and binds continuation to the register', async () => {
      const store = useRegistersStore()
      fetchWrapper.post.mockResolvedValueOnce({})
      await expect(store.generateOrdinary(11)).rejects.toThrow('Сервер не вернул идентификатор')
      const stop = vi.fn().mockResolvedValue(false)
      fetchWrapper.post.mockResolvedValueOnce({ handleId: 'job' })
      await expect(store.generateOrdinary(11, null, { onProgress: stop })).resolves.toBe(false)
      expect(fetchWrapper.post).toHaveBeenLastCalledWith(apiUrl + '/registers/11/generate-ordinary', {})
      fetchWrapper.post.mockResolvedValueOnce({ stage: 'preparing' })
      await expect(store.continueXmlArchive(11, 'a/b')).resolves.toEqual({ stage: 'preparing' })
      expect(fetchWrapper.post).toHaveBeenLastCalledWith(apiUrl + '/registers/11/xml-archives/a%2Fb/continue', {})
      fetchWrapper.post.mockRejectedValueOnce(new Error('Ошибка подтверждения'))
      await expect(store.continueXmlArchive(11, 'a/b')).rejects.toThrow('Ошибка подтверждения')
    })

    it('generateExcise uses invoiceNumber when provided and default otherwise', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)
      await store.generateExcise(6, 'INV-E')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/6/xml-archives/archive`,
        'IndPost_INV-E-акциз.zip',
        { pollAccepted: true }
      )

      await store.generateExcise(7, null)
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/7/xml-archives/archive`,
        'IndPost_7-акциз.zip',
        { pollAccepted: true }
      )
    })

    it('generateNotifications uses invoiceNumber when provided and default otherwise', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)
      await store.generateNotifications(8, 'INV-N')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/8/xml-archives/archive`,
        'IndPost_INV-N-нотификации.zip',
        { pollAccepted: true }
      )

      await store.generateNotifications(9, undefined)
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/9/xml-archives/archive`,
        'IndPost_9-нотификации.zip',
        { pollAccepted: true }
      )
    })

    it('generateOrdinary uses invoiceNumber when provided and default otherwise', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)
      await store.generateOrdinary(11, 'INV-O')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/11/xml-archives/archive`,
        'IndPost_INV-O-без-акциза-и-нотификаций.zip',
        { pollAccepted: true }
      )

      await store.generateOrdinary(12)
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/12/xml-archives/archive`,
        'IndPost_12-без-акциза-и-нотификаций.zip',
        { pollAccepted: true }
      )
    })

    it('binds archive status and cancellation to the handle and propagates DELETE failure', async () => {
      const store = useRegistersStore()
      const onProgress = vi.fn()
      const error = new Error('Не удалось отменить формирование XML архива')
      fetchWrapper.downloadFile.mockResolvedValue(false)
      fetchWrapper.delete.mockRejectedValueOnce(error)
      let cancelling = false
      await expect(store.generateOrdinary(11, 'INV-O', {
        onProgress, isCancelling: () => cancelling
      })).resolves.toBe(false)
      const options = fetchWrapper.downloadFile.mock.lastCall[2]
      expect(options.onProgress).toBe(onProgress)
      expect(options.retryPoll(error)).toBe(false)
      cancelling = true
      expect(options.retryPoll(error)).toBe(true)
      expect(options.retryPoll({ status: 503 })).toBe(true)
      expect(options.retryPoll({ status: 202, cause: new TypeError() })).toBe(true)
      expect(options.retryPoll({ status: 202, cause: new SyntaxError() })).toBe(false)
      expect(options.retryPoll({ status: 409 })).toBe(false)
      expect(fetchWrapper.downloadFile.mock.lastCall[0]).toBe(apiUrl + '/registers/11/xml-archives/archive')
      await expect(store.cancelXmlArchive('archive/1')).rejects.toBe(error)
      expect(fetchWrapper.delete).toHaveBeenCalledWith(apiUrl + '/registers/xml-archives/archive%2F1')
    })

    it('generates XML without a weight correction option', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      await store.generate(5, 'INV')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/5/generate`,
        'IndPost_INV.zip',
        { pollAccepted: true }
      )

      await store.generateExcise(6, 'INV-E')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/6/xml-archives/archive`,
        'IndPost_INV-E-акциз.zip',
        { pollAccepted: true }
      )

      await store.generateNotifications(8, 'INV-N')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/8/xml-archives/archive`,
        'IndPost_INV-N-нотификации.zip',
        { pollAccepted: true }
      )

      await store.generateOrdinary(11, 'INV-O')
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/11/xml-archives/archive`,
        'IndPost_INV-O-без-акциза-и-нотификаций.zip',
        { pollAccepted: true }
      )
    })
  })

  describe('downloadInvoiceFile method', () => {
    it('supports optional columns flag and without excise selection', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)
      const optionalColumns = InvoiceOptionalColumns.Url
      await store.downloadInvoiceFile(9, undefined, InvoiceParcelSelection.Ordinal, optionalColumns)
      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/9/download-invoice-ordinary?optionalColumns=${optionalColumns}`,
        'Invoice_9-без-акциза-и-нотификаций.xlsx'
      )
    })

    it('throws when selection type is unknown', async () => {
      const store = useRegistersStore()
      await expect(store.downloadInvoiceFile(11, 'INV-11', 'invalid-selection')).rejects.toThrow(
        'Неизвестный фильтр посылок для инвойса'
      )
      expect(fetchWrapper.downloadFile).not.toHaveBeenCalled()
    })
  })

  describe('downloadTajikistanManifestFile method', () => {
    it('uses the id fallback and trims the invoice number', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      await store.downloadTajikistanManifestFile(
        16,
        '   '
      )

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/16/download-tajikistan-manifest`,
        'Манифест_16.xlsx'
      )
    })

  })

  describe('downloadDo1File method', () => {
    it('uses the ДО1 endpoint and register id fallback filename', async () => {
      const store = useRegistersStore()
      fetchWrapper.downloadFile.mockResolvedValue(true)

      const result = await store.downloadDo1File(17)

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/17/download-do1`,
        'ДО1_17.xlsx'
      )
      expect(result).toBe(true)
    })

  })

  describe('downloadCmrFile method', () => {
    const payload = {
      senderCompanyId: 1,
      recipientCompanyId: 2,
      documentDate: '2026-07-19'
    }

    it('uses an authenticated JSON POST download and updates local invoice dates', async () => {
      const store = useRegistersStore()
      store.item = { id: 21, invoiceNumber: ' INV-21 ', invoiceDate: null }
      store.items = [
        { id: 20, invoiceDate: null },
        { id: 21, invoiceDate: null }
      ]
      fetchWrapper.downloadFile.mockResolvedValue(true)

      const result = await store.downloadCmrFile(21, ' INV-21 ', payload)

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/21/download-cmr`,
        'CMR_INV-21.docx',
        { method: 'POST', body: payload }
      )
      expect(store.item.invoiceDate).toBe('2026-07-19')
      expect(store.items[1].invoiceDate).toBe('2026-07-19')
      expect(store.items[0].invoiceDate).toBeNull()
      expect(result).toBe(true)
      expect(store.loading).toBe(false)
    })

    it('uses the register id fallback and preserves local dates on failure', async () => {
      const store = useRegistersStore()
      store.item = { id: 22, invoiceDate: '2026-01-01' }
      store.items = [{ id: 22, invoiceDate: '2026-01-01' }]
      const error = new Error('CMR failed')
      fetchWrapper.downloadFile.mockRejectedValue(error)

      await expect(store.downloadCmrFile(22, '  ', payload)).rejects.toThrow(error)

      expect(fetchWrapper.downloadFile).toHaveBeenCalledWith(
        `${apiUrl}/registers/22/download-cmr`,
        'CMR_22.docx',
        { method: 'POST', body: payload }
      )
      expect(store.item.invoiceDate).toBe('2026-01-01')
      expect(store.items[0].invoiceDate).toBe('2026-01-01')
      expect(store.error).toBe(error)
      expect(store.loading).toBe(false)
    })
  })

  describe('nextParcels method', () => {
    it('handles the case when there are no next parcels available', async () => {
      fetchWrapper.get.mockResolvedValue(null)
      const store = useRegistersStore()
      const result = await store.nextParcels(99)

      expect(result).toEqual({ withoutIssues: null, withIssues: null })
      expect(store.error).toBeNull()
    })

  })

  describe('ops functionality', () => {
    it.each([
      undefined
    ])(
      'getOps rejects missing or empty Incoterms metadata (%s)',
      async (incoterms) => {
        const response = {
          customsProcedures: [],
          transportationTypes: []
        }
        if (incoterms !== undefined) response.incoterms = incoterms
        fetchWrapper.get.mockResolvedValue(response)

        const store = useRegistersStore()
        await expect(store.getOps()).rejects.toThrow('Справочник условий поставки не загружен')
        expect(store.opsError).toBeInstanceOf(Error)
      }
    )

    it('getOpsLabel returns name for matching value', () => {
      const store = useRegistersStore()
      const list = [
        { value: 1, name: 'Экспорт' },
        { value: 2, name: 'Импорт' }
      ]
      expect(store.getOpsLabel(list, 1)).toBe('Экспорт')
      expect(store.getOpsLabel(list, 2)).toBe('Импорт')
    })

    it('getOpsLabel handles null list', () => {
      const store = useRegistersStore()
      expect(store.getOpsLabel(null, 1)).toBe('1')
    })

    it('getTransportationDocument returns document for matching value', () => {
      const store = useRegistersStore()
      store.ops.transportationTypes = [
        { value: 0, name: 'Авиационный', document: 'AWB', isAvia: true },
        { value: 1, name: 'Автодорожный', document: 'CMR', isAvia: false }
      ]
      expect(store.getTransportationDocument(1)).toBe('CMR')
    })

    it('getTransportationDocument returns fallback when type not found', () => {
      const store = useRegistersStore()
      store.ops.transportationTypes = []
      expect(store.getTransportationDocument(5)).toBe('[Тип 5]')
    })

  })

  describe('freezeTnVedOrder', () => {
    it('stores and rethrows error from freeze endpoint', async () => {
      const err = new Error('Forbidden')
      fetchWrapper.post.mockRejectedValueOnce(err)

      const store = useRegistersStore()
      await expect(store.freezeTnVedOrder(55)).rejects.toThrow('Forbidden')

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/55/freeze-tnved-order`)
      expect(store.error).toBe(err)
      expect(store.loading).toBe(false)
    })
  })

  describe('freezeCheckStatus', () => {
    it('stores and rethrows error from freeze check status endpoint', async () => {
      const err = new Error('Forbidden')
      fetchWrapper.post.mockRejectedValueOnce(err)

      const store = useRegistersStore()
      await expect(store.freezeCheckStatus(55)).rejects.toThrow('Forbidden')

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/registers/55/freeze-check-status`)
      expect(store.error).toBe(err)
      expect(store.loading).toBe(false)
    })
  })

  describe('refreshCustomsChargeDetails', () => {
    it('propagates a cached-detail failure to the initiating action', async () => {
      const error = new Error('Не удалось обновить посылку')
      refreshCachedDetail.mockRejectedValueOnce(error)
      await expect(useRegistersStore().refreshCustomsChargeDetails(77)).rejects.toBe(error)
    })
  })
  describe('calculateCustomsCharges', () => {
    const customsTotals = paid => ({
      shipments: { withNonzeroCustomsPayments: paid },
      parcels: { withNonzeroCustomsPayments: paid }
    })

    it('keeps the newer customs totals on a late detail read after a fee-only calculation', async () => {
      const store = useRegistersStore()
      const pending = Promise.withResolvers()
      fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [], transportationTypes: [], incoterms: validIncoterms })
      await store.ensureOpsLoaded()
      fetchWrapper.get.mockReturnValueOnce(pending.promise)
      const reading = store.getById(77)

      store.patchRegisterCharges({
        registerId: 77, customsFee: null, customsDuty: null, customsTotals: customsTotals(0)
      })
      fetchWrapper.post.mockResolvedValueOnce({ registerId: 77, customsFee: 200, customsDuty: 50 })
      await store.calculateCustomsCharges(77)
      pending.resolve({ id: 77, customsFee: 100, customsDuty: 20, customsTotals: customsTotals(4) })
      await reading

      expect(store.item).toMatchObject({
        customsFee: 200, customsDuty: 50, customsTotals: customsTotals(0)
      })
    })

    it('stores and rethrows calculate endpoint errors', async () => {
      const err = new Error('Calculation failed')
      fetchWrapper.post.mockRejectedValueOnce(err)

      const store = useRegistersStore()
      await expect(store.calculateCustomsCharges(55)).rejects.toThrow('Calculation failed')

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        `${apiUrl}/registers/55/calculate-customs-charges`
      )
      expect(store.error).toBe(err)
      expect(store.loading).toBe(false)
    })
  })
  describe('register split transport', () => {
    it.each(['startSplit', 'getSplit'])('propagates %s errors without swallowing them', async method => {
      const store = useRegistersStore()
      const error = new Error('Разделение недоступно')
      fetchWrapper.post.mockRejectedValue(error)
      fetchWrapper.get.mockRejectedValue(error)
      await expect(store[method](7, 'op')).rejects.toBe(error)
      expect(store.error).toBe(error)
    })
  })})
