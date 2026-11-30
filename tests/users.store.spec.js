// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useUsersStore } from '@/stores/users.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { createLocalStorageMock } from './helpers/test-utils.js'
import {
  roleAdapterSher,
  roleAdmin,
  roleLogist,
  roleSrLogist,
  roleWhManager,
  keyAdmin,
  keyLogist,
  keySrLogist,
  keyWhManager
} from '@/helpers/user.roles.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: vi.fn()
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

describe('users store', () => {
  const mockAuthStore = {
    user: { id: 1, name: 'Test Admin', roles: [roleAdmin] },
    isAdmin: true,
    logout: vi.fn()
  }

  // Store original localStorage
  const originalLocalStorage = global.localStorage

  beforeEach(() => {
    // Set up localStorage mock before each test
    global.localStorage = createLocalStorageMock()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    localStorage.clear()
    useAuthStore.mockReturnValue(mockAuthStore)
  })

  afterEach(() => {
    // Restore original localStorage after each test
    global.localStorage = originalLocalStorage
  })

  describe('getters', () => {
    it('getUserById returns the correct user', () => {
      const store = useUsersStore()
      store.users = [
        { id: 1, firstName: 'John', lastName: 'Doe' },
        { id: 2, firstName: 'Jane', lastName: 'Smith' }
      ]

      const user = store.getUserById(2)
      expect(user).toEqual({ id: 2, firstName: 'Jane', lastName: 'Smith' })
    })

  })

  describe('actions', () => {
    it('loads the role names from Core and shares the cached catalog across callers', async () => {
      const ops = { roles: [{ value: 1027, code: roleAdapterSher, name: 'Адаптер грузового терминала' }] }
      fetchWrapper.get.mockResolvedValue(ops)
      const store = useUsersStore()

      expect(store.getRoleName(roleAdapterSher)).toBe(roleAdapterSher)
      const results = await Promise.all([store.ensureOpsLoaded(), store.ensureOpsLoaded()])
      expect(results).toEqual([ops, ops])
      expect(await store.ensureOpsLoaded()).toEqual(ops)
      expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('http://localhost:8080/api/users/ops')
      expect(store.getRoleName(roleAdapterSher)).toBe(ops.roles[0].name)
      expect(store.getRoleName('unknown-role')).toBe('unknown-role')
    })

    it('propagates an ops load failure and allows a later caller to load the catalog', async () => {
      const error = new Error('Request failed')
      const ops = { roles: [] }
      fetchWrapper.get.mockRejectedValueOnce(error).mockResolvedValueOnce(ops)
      const store = useUsersStore()

      await expect(store.ensureOpsLoaded()).rejects.toBe(error)
      await expect(store.ensureOpsLoaded()).resolves.toEqual(ops)
      expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    })

    it('add calls API with translated user when trnslt=true', async () => {
      fetchWrapper.post.mockResolvedValue({})
      fetchWrapper.get.mockResolvedValue([])

      const store = useUsersStore()
      const newUser = {
        firstName: 'John',
        lastName: 'Doe',
        isAdmin: keyAdmin,
        isLogist: keyLogist,
        isSrLogist: keySrLogist
      }

      await store.add(newUser, true)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        'http://localhost:8080/api/users',
        expect.objectContaining({
          firstName: 'John',
          lastName: 'Doe',
          roles: expect.arrayContaining([roleLogist, roleSrLogist, roleAdmin])
        })
      )
      expect(fetchWrapper.get).toHaveBeenCalledWith('http://localhost:8080/api/users')
    })

    it('add translates warehouse manager role when trnslt=true', async () => {
      fetchWrapper.post.mockResolvedValue({})
      fetchWrapper.get.mockResolvedValue([])

      const store = useUsersStore()
      const newUser = {
        firstName: 'John',
        lastName: 'Doe',
        isWhManager: keyWhManager
      }

      await store.add(newUser, true)

      expect(fetchWrapper.post).toHaveBeenCalledWith(
        'http://localhost:8080/api/users',
        expect.objectContaining({
          roles: [roleWhManager]
        })
      )
    })

    it('getAll handles errors correctly', async () => {
      const error = new Error('Failed to fetch users')
      fetchWrapper.get.mockRejectedValue(error)

      const store = useUsersStore()

      await expect(store.getAll()).rejects.toThrow('Failed to fetch users')
      expect(store.error).toEqual(error)
      expect(store.loading).toBe(false)
    })

    it('getById sets loading state and retrieves single user', async () => {
      const testUser = { id: 5, firstName: 'Jane', lastName: 'Smith' }
      fetchWrapper.get.mockResolvedValue(testUser)

      const store = useUsersStore()
      const result = await store.getById(5)

      expect(fetchWrapper.get).toHaveBeenCalledWith('http://localhost:8080/api/users/5')
      expect(store.user).toEqual(testUser)
      expect(result).toEqual(testUser)
      expect(store.loading).toBe(false)
    })

    it('getById translates roles to isAdmin/isLogist when trnslt=true', async () => {
      const testUser = {
        id: 5,
        firstName: 'Jane',
        roles: [roleAdmin, roleLogist, roleSrLogist, roleWhManager]
      }
      fetchWrapper.get.mockResolvedValue(testUser)

      const store = useUsersStore()
      await store.getById(5, true)

      expect(store.user.isAdmin).toBe(keyAdmin)
      expect(store.user.isLogist).toBe(keyLogist)
      expect(store.user.isSrLogist).toBe(keySrLogist)
      expect(store.user.isWhManager).toBe(keyWhManager)
    })

    it('update updates auth store when updating current user', async () => {
      fetchWrapper.put.mockResolvedValue({})
      fetchWrapper.get.mockResolvedValue([])

      const store = useUsersStore()

      const updateData = { firstName: 'Updated' }

      // Use the mocked auth store's user ID (1)
      await store.update(1, updateData)

      // Check that localStorage was updated with merged user data
      expect(localStorage.setItem).toHaveBeenCalledWith(
        'user',
        JSON.stringify({ ...mockAuthStore.user, ...updateData })
      )

      // Check that authStore.user was updated
      expect(mockAuthStore.user).toEqual({ ...mockAuthStore.user, ...updateData })
      expect(fetchWrapper.get).toHaveBeenCalledWith('http://localhost:8080/api/users')
    })

    it('update does not call getAll when user is not admin', async () => {
      // Set up non-admin auth store
      const nonAdminAuthStore = {
        user: { id: 2, name: 'Test User', roles: [roleLogist] },
        logout: vi.fn(),
        isAdmin: false
      }
      useAuthStore.mockReturnValue(nonAdminAuthStore)

      fetchWrapper.put.mockResolvedValue({})
      fetchWrapper.get.mockResolvedValue([])

      const store = useUsersStore()
      const updateData = { firstName: 'Updated' }

      // Update a user as non-admin
      await store.update(3, updateData)

      expect(fetchWrapper.put).toHaveBeenCalledWith('http://localhost:8080/api/users/3', updateData)
      // Verify that getAll (fetchWrapper.get for users list) was NOT called
      expect(fetchWrapper.get).not.toHaveBeenCalled()
    })

    it('delete calls API and logs out current user when deleting self', async () => {
      fetchWrapper.delete.mockResolvedValue({})
      fetchWrapper.get.mockResolvedValue([])

      const store = useUsersStore()

      // Delete the current user (ID 1 from mock auth store)
      await store.delete(1)

      expect(fetchWrapper.delete).toHaveBeenCalledWith('http://localhost:8080/api/users/1', {})
      expect(mockAuthStore.logout).toHaveBeenCalled()
      expect(fetchWrapper.get).toHaveBeenCalledWith('http://localhost:8080/api/users')
    })

    // Error handling tests
    it('add propagates errors when API call fails', async () => {
      const errorMessage = 'Failed to add user'
      fetchWrapper.post.mockRejectedValue(new Error(errorMessage))

      const store = useUsersStore()
      const newUser = { firstName: 'John', lastName: 'Doe', email: 'john@example.com' }

      await expect(store.add(newUser)).rejects.toThrow(errorMessage)
      expect(fetchWrapper.post).toHaveBeenCalledWith('http://localhost:8080/api/users', newUser)
    })

    it('update propagates errors when API call fails', async () => {
      const errorMessage = 'Failed to update user'
      fetchWrapper.put.mockRejectedValue(new Error(errorMessage))

      const store = useUsersStore()
      const updateData = { firstName: 'Updated' }

      await expect(store.update(5, updateData)).rejects.toThrow(errorMessage)
      expect(fetchWrapper.put).toHaveBeenCalledWith('http://localhost:8080/api/users/5', updateData)
      // Verify that localStorage and authStore were not updated
      expect(localStorage.setItem).not.toHaveBeenCalled()
      expect(store.loading).toBe(false)
      expect(store.error).toBeDefined()
    })

    it('delete propagates errors when API call fails', async () => {
      const errorMessage = 'Failed to delete user'
      fetchWrapper.delete.mockRejectedValue(new Error(errorMessage))

      const store = useUsersStore()

      await expect(store.delete(3)).rejects.toThrow(errorMessage)
      expect(fetchWrapper.delete).toHaveBeenCalledWith('http://localhost:8080/api/users/3', {})
      expect(mockAuthStore.logout).not.toHaveBeenCalled()
      expect(store.loading).toBe(false)
      expect(store.error).toBeDefined()
    })

    it('ensureLoaded loads data only once', async () => {
      const users = [{ id: 1, name: 'User 1' }]
      fetchWrapper.get.mockResolvedValue(users)

      const store = useUsersStore()

      // First call should load
      await store.ensureLoaded()
      expect(fetchWrapper.get).toHaveBeenCalledTimes(1)

      // Second call should not load again
      await store.ensureLoaded()
      expect(fetchWrapper.get).toHaveBeenCalledTimes(1)
    })

  })
})
