// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { defineStore } from 'pinia'
import { ref } from 'vue'
import * as signalR from '@microsoft/signalr'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'
import { scanjobMonitorArea } from '@/helpers/scanjob.monitor.helpers.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { reportError } from '@/helpers/error.helpers.js'

const baseUrl = `${apiUrl}/scanjobs`
const scanJobMonitorHubUrl = `${apiUrl.replace(/\/api\/?$/i, '')}/hubs/scan-jobs`

export const useScanjobsStore = defineStore('scanjobs', () => {
  const items = ref([])
  const scanjob = ref(null)
  const loading = ref(false)
  const error = ref(null)
  const totalCount = ref(0)
  const ops = ref({
    types: [],
    operations: [],
    modes: [],
    statuses: [],
    constants: null
  })
  const opsLoading = ref(false)
  const opsError = ref(null)
  const monitorSnapshot = ref(null)
  const monitorLoading = ref(false)
  const monitorError = ref(null)
  const monitorClosed = ref(null)

  let opsInitialized = false
  let opsPromise = null
  let parcelExtIdConnection = null
  let parcelExtIdStartPromise = null
  let parcelExtIdRegisterId = null
  let parcelExtIdChangedHandler = null

  function getOpsLabel(list, value) {
    const num = Number(value)
    const match = list?.find((item) => Number(item.value) === num)
    return match ? match.name : String(value)
  }

  function getScanJobLabel(job) {
    const operation = getOpsLabel(ops.value.operations, job.operation)
    const type = getOpsLabel(ops.value.types, job.type)
    return `#${job.id} ${job.name || ''} — ${operation}, ${type}`
  }

  async function getAll() {
    const authStore = useAuthStore()

    loading.value = true
    error.value = null
    try {
      const queryParams = new URLSearchParams({
        page: authStore.scanjobs_page.toString(),
        pageSize: authStore.scanjobs_per_page.toString(),
        sortBy: authStore.scanjobs_sort_by?.[0]?.key || 'id',
        sortOrder: authStore.scanjobs_sort_by?.[0]?.order || 'desc'
      })

      if (authStore.scanjobs_search) {
        queryParams.append('search', authStore.scanjobs_search)
      }

      const response = await fetchWrapper.get(`${baseUrl}?${queryParams.toString()}`)

      // API format with pagination metadata
      items.value = response.items || []
      totalCount.value = response.pagination?.totalCount || 0
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function getMonitorAccessToken() {
    const authStore = useAuthStore()
    return authStore.user?.token ?? ''
  }

  function buildMonitorRequest(scanJobId, area, boxId, bucketIndex) {
    const request = {
      scanJobId: Number(scanJobId),
      area: Number(area)
    }

    if (request.area === scanjobMonitorArea.Box && boxId != null) {
      request.boxId = Number(boxId)
    }

    if (request.area === scanjobMonitorArea.Unassigned) {
      request.bucketIndex = Number(bucketIndex ?? 0)
    }

    return request
  }

  function createMonitorChannel({
    syncSnapshot = false,
    syncClosed = false,
    syncLoading = false,
    syncErrors = false,
    clearOnStop = true
  } = {}) {
    let connection = null
    let startPromise = null
    let lastObserveRequest = null
    let lastFollowRequest = null
    let snapshotHandler = null
    let closedHandler = null
    let followEventHandler = null
    let connectionErrorHandler = null
    let reconnectingHandler = null
    let followReconnect = null
    const reconnecting = ref(false)

    function finishFollowReconnect(connected) {
      const resume = followReconnect
      followReconnect = null
      resume?.(connected)
    }

    function clearFollowRequest() {
      followEventHandler = null
      lastFollowRequest = null
      finishFollowReconnect(false)
    }

    function ensureConnection() {
      if (connection) {
        return connection
      }

      connection = new signalR.HubConnectionBuilder()
        .withUrl(scanJobMonitorHubUrl, {
          accessTokenFactory: getMonitorAccessToken,
          withCredentials: false
        })
        .withAutomaticReconnect()
        .build()
      const currentConnection = connection

      currentConnection.on('ScanJobMonitorSnapshot', (snapshot) => {
        if (syncSnapshot) {
          monitorSnapshot.value = snapshot
        }
        if (snapshotHandler) {
          snapshotHandler(snapshot)
        }
      })

      currentConnection.on('ScanJobMonitorClosed', (scanJobId, status) => {
        if (syncClosed) {
          monitorClosed.value = { scanJobId, status }
        }
        if (closedHandler) {
          closedHandler(scanJobId, status)
        }
      })

      currentConnection.on('ScanJobMonitorFollowEvent', (followEvent) => {
        if (connection === currentConnection && followEventHandler) {
          followEventHandler(followEvent)
        }
      })

      currentConnection.onreconnecting?.(() => {
        if (connection === currentConnection) {
          reconnecting.value = true
          reconnectingHandler?.()
        }
      })

      currentConnection.onclose((err) => {
        if (connection !== currentConnection) return
        if (err && syncErrors) {
          monitorError.value = err
        }
        reconnecting.value = false
        clearFollowRequest()
        connectionErrorHandler?.(err ?? new Error('Соединение с монитором сканирования закрыто'))
      })

      currentConnection.onreconnected?.(() => {
        if (connection !== currentConnection) return
        reconnecting.value = false
        const observeRequest = lastObserveRequest
        if (observeRequest) {
          currentConnection.invoke('ObserveScanJob', observeRequest).catch((err) => {
            if (connection === currentConnection && lastObserveRequest === observeRequest &&
                currentConnection.state === signalR.HubConnectionState.Connected) {
              if (syncErrors) monitorError.value = err
              connectionErrorHandler?.(err)
            } else {
              // An interrupted rejoin will be replayed when the current connection is ready.
              reportError(err, { context: 'Восстановление прерванной подписки на монитор' })
            }
          })
        }

        if (followReconnect) {
          // The initiating action will subscribe and own any failure from that request.
          finishFollowReconnect(true)
          return
        }
        const followRequest = lastFollowRequest
        if (followRequest) {
          currentConnection.invoke('ObserveScanJobFollowUser', followRequest).catch((err) => {
            if (connection === currentConnection && lastFollowRequest === followRequest &&
                currentConnection.state === signalR.HubConnectionState.Connected) {
              if (syncErrors) monitorError.value = err
              connectionErrorHandler?.(err)
            } else {
              // The scanner subscription is obsolete or will be replayed after reconnecting.
              reportError(err, { context: 'Переподключение к предыдущему сканеру' })
            }
          })
        }
      })

      return currentConnection
    }

    async function ensureStarted() {
      const currentConnection = ensureConnection()

      if (currentConnection.state === signalR.HubConnectionState.Connected) {
        return currentConnection
      }

      if (!startPromise || startPromise.connection !== currentConnection) {
        const pendingStart = {
          connection: currentConnection,
          promise: null
        }
        pendingStart.promise = currentConnection.start().finally(() => {
          if (startPromise === pendingStart) {
            startPromise = null
          }
        })
        startPromise = pendingStart
      }

      const pendingStart = startPromise
      await pendingStart.promise
      return currentConnection
    }

    async function start(
      scanJobId,
      {
        area = scanjobMonitorArea.Boxes,
        boxId = null,
        bucketIndex = null,
        onSnapshot = null,
        onClosed = null,
        onReconnecting = null,
        onConnectionError = null
      } = {}
    ) {
      if (syncLoading) {
        monitorLoading.value = true
      }
      if (syncErrors) {
        monitorError.value = null
      }
      if (syncClosed) {
        monitorClosed.value = null
      }
      snapshotHandler = onSnapshot
      closedHandler = onClosed
      reconnectingHandler = onReconnecting
      connectionErrorHandler = onConnectionError

      try {
        const request = buildMonitorRequest(scanJobId, area, boxId, bucketIndex)
        lastObserveRequest = request
        const currentConnection = await ensureStarted()
        if (connection !== currentConnection || lastObserveRequest !== request) return true
        await currentConnection.invoke('ObserveScanJob', request)
        return true
      } catch (err) {
        if (syncErrors) {
          monitorError.value = err
        }
        throw err
      } finally {
        if (syncLoading) {
          monitorLoading.value = false
        }
      }
    }

    async function clear() {
      lastObserveRequest = null
      connectionErrorHandler = null
      reconnectingHandler = null

      if (!connection || connection.state !== signalR.HubConnectionState.Connected) {
        return false
      }

      try {
        await connection.invoke('ClearScanJobMonitor')
        return true
      } catch (err) {
        if (syncErrors) {
          monitorError.value = err
        }
        throw err
      }
    }

    async function followUser(scanJobId, userId, { onFollowEvent = null } = {}) {
      finishFollowReconnect(false)
      const request = {
        scanJobId: Number(scanJobId),
        userId: Number(userId)
      }
      followEventHandler = onFollowEvent
      lastFollowRequest = request

      try {
        const reconnectingState = signalR.HubConnectionState.Reconnecting
        const currentConnection = connection && connection.state === reconnectingState ? connection : await ensureStarted()
        const isCurrent = () => connection === currentConnection && lastFollowRequest === request
        while (isCurrent()) {
          if (currentConnection.state === reconnectingState) {
            if (!await new Promise(resolve => { followReconnect = resolve })) return false
            continue
          }
          if (currentConnection.state !== signalR.HubConnectionState.Connected) return false
          try {
            await currentConnection.invoke('ObserveScanJobFollowUser', request)
            return isCurrent()
          } catch (error) {
            if (!isCurrent() && currentConnection.state !== signalR.HubConnectionState.Connected) {
              // Connection closure or teardown already owns the transport failure.
              return false
            }
            if (!isCurrent() || currentConnection.state !== reconnectingState) throw error
            // SignalR canceled this invocation when the transport dropped. Retry after reconnecting.
          }
        }
        return false
      } catch (err) {
        if (lastFollowRequest === request) {
          clearFollowRequest()
          if (syncErrors) monitorError.value = err
        }
        throw err
      }
    }

    async function clearFollowUser() {
      clearFollowRequest()

      if (!connection || connection.state !== signalR.HubConnectionState.Connected) {
        return false
      }

      try {
        await connection.invoke('ClearScanJobFollowUser')
        return true
      } catch (err) {
        if (syncErrors) {
          monitorError.value = err
        }
        throw err
      }
    }

    async function stop() {
      snapshotHandler = null
      closedHandler = null
      connectionErrorHandler = null
      reconnectingHandler = null
      lastObserveRequest = null
      reconnecting.value = false
      clearFollowRequest()

      if (!connection) {
        return false
      }

      const currentConnection = connection
      connection = null
      if (startPromise?.connection === currentConnection) {
        startPromise = null
      }

      try {
        if (clearOnStop && currentConnection.state === signalR.HubConnectionState.Connected) {
          await currentConnection.invoke('ClearScanJobMonitor')
          await currentConnection.invoke('ClearScanJobFollowUser')
        }
        await currentConnection.stop()
        return true
      } catch (err) {
        if (!connection) {
          connection = currentConnection
        }
        if (syncErrors) {
          monitorError.value = err
        }
        throw err
      }
    }

    return {
      start,
      clear,
      reconnecting,
      followUser,
      clearFollowUser,
      stop
    }
  }

  const monitorChannel = createMonitorChannel({
    syncSnapshot: true,
    syncClosed: true,
    syncLoading: true,
    syncErrors: true
  })

  function createLookupMonitorChannel(onConnectionError) {
    const channel = createMonitorChannel({ clearOnStop: false })
    return {
      start: (scanJobId, handlers) => channel.start(scanJobId, { ...handlers, area: scanjobMonitorArea.Lookup, onConnectionError }),
      reconnecting: channel.reconnecting,
      followUser: channel.followUser,
      clearFollowUser: channel.clearFollowUser,
      stop: channel.stop
    }
  }

  async function loadLookupMonitorPage(scanJobId, query) {
    const params = new URLSearchParams(query)
    params.set('area', scanjobMonitorArea.Lookup)
    return fetchWrapper.get(`${baseUrl}/${scanJobId}/monitor?${params.toString()}`)
  }

  async function loadMonitorSnapshot(
    scanJobId,
    { area = scanjobMonitorArea.Boxes, boxId = null, bucketIndex = null } = {}
  ) {
    monitorLoading.value = true
    monitorError.value = null
    monitorClosed.value = null

    try {
      const params = new URLSearchParams({ area: String(area) })
      if (Number(area) === scanjobMonitorArea.Box && boxId != null) {
        params.append('boxId', String(boxId))
      }
      if (Number(area) === scanjobMonitorArea.Unassigned) {
        params.append('bucketIndex', String(bucketIndex ?? 0))
      }

      const snapshot = await fetchWrapper.get(
        `${baseUrl}/${scanJobId}/monitor?${params.toString()}`
      )
      monitorSnapshot.value = snapshot
      return snapshot
    } catch (err) {
      monitorError.value = err
      throw err
    } finally {
      monitorLoading.value = false
    }
  }

  async function resolveMonitorTarget(scanJobId, number) {
    monitorError.value = null

    try {
      const params = new URLSearchParams({ number: String(number ?? '') })
      return await fetchWrapper.get(`${baseUrl}/${scanJobId}/monitor/resolve?${params.toString()}`)
    } catch (err) {
      monitorError.value = err
      throw err
    }
  }

  async function loadMonitorFollowUsers(scanJobId) {
    monitorError.value = null

    try {
      return await fetchWrapper.get(`${baseUrl}/${scanJobId}/monitor/follow-users`)
    } catch (err) {
      monitorError.value = err
      throw err
    }
  }

  async function startMonitor(
    scanJobId,
    {
      area = scanjobMonitorArea.Boxes,
      boxId = null,
      bucketIndex = null,
      onSnapshot = null,
      onClosed = null,
      onConnectionError = null
    } = {}
  ) {
    return monitorChannel.start(scanJobId, {
      area,
      boxId,
      bucketIndex,
      onSnapshot,
      onClosed,
      onConnectionError
    })
  }

  async function clearMonitor() {
    return monitorChannel.clear()
  }

  async function stopMonitor() {
    return monitorChannel.stop()
  }

  async function startMonitorFollowUser(scanJobId, userId, { onFollowEvent = null } = {}) {
    return monitorChannel.followUser(scanJobId, userId, {
      onFollowEvent
    })
  }

  async function clearMonitorFollowUser() {
    return monitorChannel.clearFollowUser()
  }

  function createScanJobsListChannel() {
    let scanJobsListConnection = null
    let scanJobsListStartPromise = null
    let scanJobsListObserving = false
    let scanJobsListChangedHandler = null
    let scanJobsListClosedHandler = null

    function ensureScanJobsListConnection() {
      if (scanJobsListConnection) {
        return scanJobsListConnection
      }

      scanJobsListConnection = new signalR.HubConnectionBuilder()
        .withUrl(scanJobMonitorHubUrl, {
          accessTokenFactory: getMonitorAccessToken,
          withCredentials: false
        })
        .withAutomaticReconnect()
        .build()

      scanJobsListConnection.on('ScanJobsChanged', () => {
        if (scanJobsListChangedHandler) {
          scanJobsListChangedHandler()
        }
      })

      scanJobsListConnection.onclose((err) => {
        if (scanJobsListClosedHandler) {
          scanJobsListClosedHandler(err)
        }
      })

      scanJobsListConnection.onreconnected?.(() => {
        if (!scanJobsListObserving) {
          return
        }
        const connection = scanJobsListConnection
        return connection.invoke('ObserveScanJobs')
          .then(() => scanJobsListChangedHandler?.())
          .catch((err) => {
            // A new disconnect interrupts rejoining. The next reconnect will rejoin and refresh the list.
            if (connection.state === signalR.HubConnectionState.Reconnecting) return
            error.value = err
            scanJobsListClosedHandler?.(err)
          })
      })

      return scanJobsListConnection
    }

    async function ensureScanJobsListStarted() {
      const connection = ensureScanJobsListConnection()

      if (connection.state === signalR.HubConnectionState.Connected) {
        return connection
      }

      if (!scanJobsListStartPromise) {
        scanJobsListStartPromise = connection.start().finally(() => {
          scanJobsListStartPromise = null
        })
      }

      await scanJobsListStartPromise
      return connection
    }

    async function startScanJobsListMonitor({ onChanged = null, onClosed = null } = {}) {
      scanJobsListChangedHandler = onChanged
      scanJobsListClosedHandler = onClosed

      const connection = await ensureScanJobsListStarted()
      if (!scanJobsListObserving) {
        await connection.invoke('ObserveScanJobs')
        scanJobsListObserving = true
      }
      return true
    }

    async function stopScanJobsListMonitor() {
      scanJobsListChangedHandler = null
      scanJobsListClosedHandler = null

      if (!scanJobsListConnection) {
        return false
      }

      const connection = scanJobsListConnection

      try {
        if (connection.state === signalR.HubConnectionState.Connected && scanJobsListObserving) {
          await connection.invoke('ClearScanJobs')
        }
        await connection.stop()
        scanJobsListConnection = null
        scanJobsListObserving = false
        return true
      } catch (err) {
        error.value = err
        throw err
      }
    }

    return { start: startScanJobsListMonitor, stop: stopScanJobsListMonitor }
  }

  const scanJobsListChannel = createScanJobsListChannel()
  function startScanJobsListMonitor(options) { return scanJobsListChannel.start(options) }
  function stopScanJobsListMonitor() { return scanJobsListChannel.stop() }

  function ensureParcelExtIdConnection() {
    if (parcelExtIdConnection) {
      return parcelExtIdConnection
    }

    parcelExtIdConnection = new signalR.HubConnectionBuilder()
      .withUrl(scanJobMonitorHubUrl, {
        accessTokenFactory: getMonitorAccessToken,
        withCredentials: false
      })
      .withAutomaticReconnect()
      .build()

    parcelExtIdConnection.on('ParcelExtIdChanged', (change) => {
      if (parcelExtIdChangedHandler) {
        parcelExtIdChangedHandler(change)
      }
    })

    parcelExtIdConnection.onclose((err) => {
      if (err) {
        error.value = err
      }
    })

    parcelExtIdConnection.onreconnected?.(() => {
      if (parcelExtIdRegisterId != null) {
        parcelExtIdConnection
          .invoke('ObserveParcelExtIds', Number(parcelExtIdRegisterId))
          .catch((err) => {
            error.value = err
          })
      }
    })

    return parcelExtIdConnection
  }

  async function ensureParcelExtIdStarted() {
    const connection = ensureParcelExtIdConnection()

    if (connection.state === signalR.HubConnectionState.Connected) {
      return connection
    }

    if (!parcelExtIdStartPromise) {
      parcelExtIdStartPromise = connection.start().finally(() => {
        parcelExtIdStartPromise = null
      })
    }

    await parcelExtIdStartPromise
    return connection
  }

  async function startParcelExtIdMonitor(registerId, { onChanged = null } = {}) {
    const normalizedRegisterId = Number(registerId)
    if (!Number.isFinite(normalizedRegisterId) || normalizedRegisterId <= 0) {
      throw new Error('registerId must be a positive number')
    }

    parcelExtIdChangedHandler = onChanged
    parcelExtIdRegisterId = normalizedRegisterId

    const connection = await ensureParcelExtIdStarted()
    await connection.invoke('ObserveParcelExtIds', parcelExtIdRegisterId)
    return true
  }

  async function stopParcelExtIdMonitor() {
    parcelExtIdChangedHandler = null
    parcelExtIdRegisterId = null

    if (!parcelExtIdConnection) {
      return false
    }

    const connection = parcelExtIdConnection
    try {
      if (connection.state === signalR.HubConnectionState.Connected) {
        await connection.invoke('ClearParcelExtIds')
      }
      await connection.stop()
      parcelExtIdConnection = null
      return true
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function getInProgress() {
    try {
      return await fetchWrapper.get(`${baseUrl}/in-progress`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function postScan(path, body = {}) {
    try {
      return await fetchWrapper.post(`${baseUrl}/${path}`, body)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  function scanBox(id, boxId) {
    return postScan(`${id}/boxes/${boxId}/scan`)
  }

  function scanParcel(id, parcelId) {
    return postScan(`${id}/parcels/${parcelId}/scan`)
  }

  function scanBoxes(id, boxIds) {
    return postScan(`${id}/boxes/scan-batch`, { ids: boxIds })
  }

  function scanParcels(id, parcelIds) {
    return postScan(`${id}/parcels/scan-batch`, { ids: parcelIds })
  }

  async function getById(id) {
    loading.value = true
    error.value = null
    try {
      scanjob.value = await fetchWrapper.get(`${baseUrl}/${id}`)
      return scanjob.value
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function markScanJobReadOnly(id, err) {
    if (
      err?.status !== 409 ||
      !String(err?.message || err?.data?.msg || '').includes('Изменения запрещены')
    )
      return
    const numericId = Number(id)
    let refreshed = null
    if (Number(scanjob.value?.id) === numericId) {
      try {
        refreshed = await fetchWrapper.get(`${baseUrl}/${numericId}`)
        scanjob.value = refreshed
      } catch (refreshError) {
        scanjob.value = { ...scanjob.value, readOnly: true }
        reportError(refreshError, { context: 'scanjobs conflict refresh' })
      }
    }
    const index = items.value.findIndex((job) => Number(job.id) === numericId)
    if (index !== -1) {
      items.value[index] = refreshed
        ? { ...items.value[index], ...refreshed }
        : { ...items.value[index], readOnly: true }
    }
  }

  async function create(scanJobData) {
    loading.value = true
    error.value = null
    try {
      const result = await fetchWrapper.post(baseUrl, scanJobData)
      items.value.push(result)
      return result
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function update(id, scanJobData) {
    loading.value = true
    error.value = null
    try {
      await fetchWrapper.put(`${baseUrl}/${id}`, scanJobData)
      const index = items.value.findIndex((job) => job.id === id)
      if (index !== -1) {
        items.value[index] = { ...items.value[index], ...scanJobData }
      }
      if (scanjob.value?.id === id) {
        scanjob.value = { ...scanjob.value, ...scanJobData }
      }
      return true
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function remove(id) {
    loading.value = true
    error.value = null
    try {
      await fetchWrapper.delete(`${baseUrl}/${id}`)
      items.value = items.value.filter((job) => job.id !== id)
      return true
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function start(id) {
    loading.value = true
    error.value = null
    try {
      await fetchWrapper.post(`${baseUrl}/${id}/start`)
      return true
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function pause(id) {
    loading.value = true
    error.value = null
    try {
      await fetchWrapper.post(`${baseUrl}/${id}/pause`)
      return true
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }
  async function getFinishOptions(id, { operation } = {}) {
    loading.value = true
    error.value = null
    try {
      const query = operation == null ? '' : `?${new URLSearchParams({ operation })}`
      return await fetchWrapper.get(`${baseUrl}/${id}/finish-options${query}`)
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function finish(id, { markUnscannedAsNotFound = true, updateRegisterStatus = true } = {}) {
    loading.value = true
    error.value = null
    try {
      const query = new URLSearchParams({ markUnscannedAsNotFound, updateRegisterStatus })
      await fetchWrapper.post(`${baseUrl}/${id}/finish?${query}`)
      return true
    } catch (err) {
      error.value = err
      await markScanJobReadOnly(id, err)
      throw err
    } finally {
      loading.value = false
    }
  }

  async function getOps() {
    opsLoading.value = true
    opsError.value = null
    try {
      ops.value = await fetchWrapper.get(`${baseUrl}/ops`)
      opsInitialized = true
      return ops.value
    } catch (err) {
      opsError.value = err
      throw err
    } finally {
      opsLoading.value = false
    }
  }

  async function ensureOpsLoaded() {
    if (opsInitialized) {
      return ops.value
    }

    if (!opsPromise) {
      opsPromise = getOps().finally(() => {
        opsPromise = null
      })
    }
    return opsPromise
  }

  return {
    items,
    scanjob,
    loading,
    error,
    totalCount,
    ops,
    opsLoading,
    opsError,
    monitorSnapshot,
    monitorLoading,
    monitorError,
    monitorClosed,
    getAll,
    getById,
    getInProgress,
    scanParcel,
    scanBox,
    scanParcels,
    scanBoxes,
    create,
    update,
    remove,
    start,
    pause,
    finish,
    getFinishOptions,
    getOps,
    ensureOpsLoaded,
    getOpsLabel,
    getScanJobLabel,
    loadMonitorSnapshot,
    loadLookupMonitorPage,
    createLookupMonitorChannel,
    resolveMonitorTarget,
    loadMonitorFollowUsers,
    startMonitor,
    clearMonitor,
    stopMonitor,
    startMonitorFollowUser,
    clearMonitorFollowUser,
    startScanJobsListMonitor,
    stopScanJobsListMonitor,
    createScanJobsListChannel,
    startParcelExtIdMonitor,
    stopParcelExtIdMonitor,
    scanjobMonitorArea
  }
})
