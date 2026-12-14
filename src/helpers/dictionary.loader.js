// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { ref } from 'vue'

export function createDictionaryLoader({ fetchRows, applyRows, loading, error }) {
  const isInitialized = ref(false)
  let pending = null
  let waiters = []

  // Explicit refreshes after edits must start a fresh read. Only the newest may update the cache.
  async function load(explicit) {
    const request = Symbol()
    pending = request
    loading.value = true
    try {
      const rows = await fetchRows()
      if (pending !== request) return
      applyRows(rows || [])
      isInitialized.value = true
      for (const waiter of waiters) waiter.resolve()
    } catch (err) {
      if (pending === request) {
        if (error) error.value = err
        for (const waiter of waiters) waiter.reject(err)
      }
      // Explicit callers own their request. Other readers receive only the current failure.
      if (explicit) throw err
      return false
    } finally {
      if (pending === request) {
        waiters = []
        pending = null
        loading.value = false
      }
    }
  }

  function getAll() {
    return load(true)
  }

  async function ensureLoaded() {
    if (!pending && isInitialized.value) return
    // Readers follow the latest refresh even if it supersedes their original request.
    return new Promise((resolve, reject) => {
      waiters.push({ resolve, reject })
      if (!pending) load(false).catch(reject)
    })
  }

  return { getAll, ensureLoaded, isInitialized }
}
