// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

const mockCompanies = [
  {
    id: 1,
    inn: '1234567890',
    kpp: '123401001',
    name: 'ООО "Тест Компания"',
    shortName: 'Тест Компания',
    countryIsoNumeric: 643,
    postalCode: '123456',
    city: 'Москва',
    street: 'ул. Тестовая, д. 1',
    email: 'contact@example.com',
    phone: '+7 900 123-45-67',
    titleSignatureStamp: 'data:image/png;base64,EXISTING'
  },
  {
    id: 2,
    inn: '0987654321',
    kpp: '098701001',
    name: 'ЗАО "Другая Компания"',
    shortName: 'Другая Компания',
    countryIsoNumeric: 643,
    postalCode: '654321',
    city: 'Санкт-Петербург',
    street: 'пр. Тестовый, д. 2',
    email: 'other@example.com',
    phone: '+7 900 765-43-21',
    titleSignatureStamp: null
  }
]

const mockCompany = mockCompanies[0]

describe('companies store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('fetchList', () => {
    it('returns its own list without modifying existing store state', async () => {
      const store=useCompaniesStore()
      store.companies=[{id:99}]; store.company={id:99}; store.error='existing'
      fetchWrapper.get.mockResolvedValue(mockCompanies)
      expect(await store.fetchList()).toEqual(mockCompanies)
      expect(store.companies).toEqual([{id:99}]); expect(store.company).toEqual({id:99})
      expect(store.error).toBe('existing'); expect(store.loading).toBe(false)
    })
    it('propagates rejected reads without changing shared state', async () => {
      const store=useCompaniesStore(), error=new Error('read failed')
      store.error='existing'; fetchWrapper.get.mockRejectedValue(error)
      await expect(store.fetchList()).rejects.toBe(error)
      expect(store.error).toBe('existing'); expect(store.loading).toBe(false)
    })
  })

  describe('getAll', () => {
    it('handles fetch error', async () => {
      const error = new Error('Network error')
      fetchWrapper.get.mockRejectedValue(error)
      const store = useCompaniesStore()

      await expect(store.getAll()).rejects.toBe(error)

      expect(store.companies).toEqual([])
      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('getById', () => {
    it('fetches company by id successfully', async () => {
      fetchWrapper.get.mockResolvedValue(mockCompany)
      const store = useCompaniesStore()

      const result = await store.getById(1)

      expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/companies/1`)
      expect(store.company).toEqual(mockCompany)
      expect(result).toEqual(mockCompany)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('handles fetch error and returns null', async () => {
      const error = new Error('Not found')
      fetchWrapper.get.mockRejectedValue(error)
      const store = useCompaniesStore()

      await expect(store.getById(999)).rejects.toBe(error)
      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('create', () => {
    it('creates company successfully', async () => {
      const newCompany = { ...mockCompany, id: 3 }
      fetchWrapper.post.mockResolvedValue(newCompany)
      const store = useCompaniesStore()
      store.companies = [...mockCompanies]

      const result = await store.create(mockCompany)

      expect(fetchWrapper.post).toHaveBeenCalledWith(`${apiUrl}/companies`, mockCompany)
      expect(store.companies).toHaveLength(3)
      expect(store.companies[2]).toEqual(newCompany)
      expect(result).toEqual(newCompany)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('handles create error', async () => {
      const error = new Error('Conflict')
      fetchWrapper.post.mockRejectedValue(error)
      const store = useCompaniesStore()

      await expect(store.create(mockCompany)).rejects.toThrow('Conflict')

      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('update', () => {
    it('updates company successfully', async () => {
      fetchWrapper.put.mockResolvedValue({})
      const store = useCompaniesStore()
      store.companies = [...mockCompanies]
      store.company = { ...mockCompany }

      const updateData = { name: 'Updated Company', titleSignatureStamp: null }
      const result = await store.update(1, updateData)

      expect(fetchWrapper.put).toHaveBeenCalledWith(`${apiUrl}/companies/1`, updateData)
      expect(store.companies[0]).toEqual({ ...mockCompanies[0], ...updateData })
      expect(store.company).toEqual({ ...mockCompany, ...updateData })
      expect(result).toBe(true)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('handles update error', async () => {
      const error = new Error('Not found')
      fetchWrapper.put.mockRejectedValue(error)
      const store = useCompaniesStore()

      await expect(store.update(999, {})).rejects.toThrow('Not found')

      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('remove', () => {
    it('removes company successfully', async () => {
      fetchWrapper.delete.mockResolvedValue({})
      const store = useCompaniesStore()
      store.companies = [...mockCompanies]

      const result = await store.remove(1)

      expect(fetchWrapper.delete).toHaveBeenCalledWith(`${apiUrl}/companies/1`)
      expect(store.companies).not.toContain(mockCompanies[0])
      expect(store.companies.length).toBe(1)
      expect(result).toBe(true)
      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('handles remove error', async () => {
      const error = new Error('Conflict')
      fetchWrapper.delete.mockRejectedValue(error)
      const store = useCompaniesStore()

      await expect(store.remove(1)).rejects.toThrow('Conflict')

      expect(store.loading).toBe(false)
      expect(store.error).toBe(error)
    })
  })

  describe('register output formats', () => {
    it('saves and removes only the selected type', async () => {
      const store = useCompaniesStore()
      fetchWrapper.put.mockResolvedValueOnce({})
      fetchWrapper.delete.mockResolvedValueOnce({})
      const layout = { schemaVersion: 1, registerType: 8, entries: [{ kind: 'optional', title: 'Extra' }] }
      expect(await store.saveRegisterOutputFormat(42, 8, layout)).toBe(true)
      expect(await store.deleteRegisterOutputFormat(42, 8)).toBe(true)
      expect(fetchWrapper.put).toHaveBeenCalledWith(`${apiUrl}/companies/42/register-output-format?registerType=8`, layout)
      expect(fetchWrapper.delete).toHaveBeenCalledWith(`${apiUrl}/companies/42/register-output-format?registerType=8`)
    })

    it.each(['getRegisterOutputColumns', 'getRegisterOutputFormat', 'saveRegisterOutputFormat', 'deleteRegisterOutputFormat'])(
      'propagates %s errors without showing an alert', async (method) => {
        const store = useCompaniesStore()
        const failure = new Error('offline')
        const transport = method === 'saveRegisterOutputFormat' ? 'put'
          : method === 'deleteRegisterOutputFormat' ? 'delete' : 'get'
        fetchWrapper[transport].mockRejectedValueOnce(failure)
        await expect(store[method](42, 1, {})).rejects.toBe(failure)
        expect(store.error).toBe(failure)
      }
    )
  })

})
