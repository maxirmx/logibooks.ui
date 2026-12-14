// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application 

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'
import { createDictionaryLoader } from '@/helpers/dictionary.loader.js'

const baseUrl = `${apiUrl}/stopwords`
export const useStopWordsStore = defineStore('stopWords', () => {
  const stopWords = ref([])
  const stopWord = ref({ loading: true })
  const loading = ref(false)
  const error = ref(null)
  const { getAll, ensureLoaded, isInitialized } = createDictionaryLoader({
    loading,
    error,
    fetchRows: async () => fetchWrapper.get(baseUrl),
    applyRows: rows => {
      stopWords.value = rows
    }
  })


  async function getById(id, refresh = false) {
    if (refresh) {
      stopWord.value = { loading: true }
    }
    loading.value = true
    try {
      const response = await fetchWrapper.get(`${baseUrl}/${id}`)
      stopWord.value = response
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function create(data) {
    loading.value = true
    try {
      const response = await fetchWrapper.post(baseUrl, data)
      // Refresh the list after creation
      await getAll()
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function update(id, data) {
    loading.value = true
    try {
      const response = await fetchWrapper.put(`${baseUrl}/${id}`, data)
      // Refresh the list after update
      await getAll()
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function remove(id) {
    loading.value = true
    try {
      await fetchWrapper.delete(`${baseUrl}/${id}`)
      // Refresh the list after deletion
      await getAll()
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }


  return {
    stopWords,
    stopWord,
    loading,
    error,
    isInitialized,
    getAll,
    getById,
    create,
    update,
    remove,
    ensureLoaded
  }
})
