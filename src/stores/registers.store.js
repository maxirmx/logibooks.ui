// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { reportError } from '@/helpers/error.helpers.js'
import { isReimportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import { rawWeightPayload } from '@/helpers/derived.weights.helpers.js'
import { useBoxesStore } from '@/stores/boxes.store.js'
import { buildParcelsFilterParams, buildParcelsWhFilterParams, useParcelsStore } from '@/stores/parcels.store.js'
import { FeacnMatchMode } from '@/models/feacn.match.mode.js'
import { SwValidationMatchMode } from '@/models/sw.validation.match.mode.js'
import { InvoiceOptionalColumns } from '@/models/invoice.optional.columns.js'
import { InvoiceParcelSelection } from '@/models/invoice.parcel.selection.js'

import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import {
  REGISTER_STATUS_FILTER_ALL,
  REGISTER_STATUS_FILTER_IN_PROGRESS
} from '@/helpers/register.status.filter.helpers.js'

const baseUrl = `${apiUrl}/registers`

export const useRegistersStore = defineStore('registers', () => {
  const items = ref([])
  const item = ref({})
  let itemRequestSequence = 0
  let itemRequestRegisterId = null
  let listRequestSequence = 0
  let pendingListRefreshes = null
  const projectionRevisions = new Map()
  const chargeSnapshots = new Map()
  const readOnlyConflicts = new Map()
  let registerSnapshotArrival = 0
  const derivedRefreshes = new Map()
  const uploadFile = ref(null)
  const loading = ref(false)
  const error = ref(null)
  const totalCount = ref(0)
  const hasNextPage = ref(false)
  const hasPreviousPage = ref(false)
  const ops = ref({
    customsProcedures: [],
    transportationTypes: [],
    incoterms: [],
    passportCheckStatuses: [],
    altaDatabaseNames: []
  })
  const opsLoading = ref(false)
  const opsError = ref(null)
  const livePassportCheckStateByRegisterId = new Map()
  let livePassportCheckStateArrival = 0

  let opsInitialized = false
  let opsPromise = null

  function getRegisterSnapshotWatermark() {
    return registerSnapshotArrival
  }

  function mergeRegisterSnapshot(register, watermark) {
    const id = Number(register?.id)
    const accountId = useAuthStore().user?.id
    const charges = chargeSnapshots.get(id)
    const conflict = readOnlyConflicts.get(id)
    if (charges && charges.arrival > watermark && charges.accountId === accountId) {
      register = { ...register, ...charges.charges }
    }
    const totals = charges?.totals
    if (totals && totals.arrival > watermark && charges.accountId === accountId) {
      register = { ...register, customsTotals: totals.value }
    }
    if (conflict && conflict.arrival > watermark && conflict.accountId === accountId) {
      register = { ...register, readOnly: true }
    }
    return register
  }

  function mergeLivePassportCheckState(register, requestWatermark) {
    const registerId = Number(register?.id)
    const state = livePassportCheckStateByRegisterId.get(registerId)
    if (!state || state.arrival <= requestWatermark) return register

    return {
      ...register,
      hasPendingPassportChecks: state.hasPendingPassportChecks
    }
  }

  function resetLivePassportCheckStates() {
    livePassportCheckStateByRegisterId.clear()
  }

  function applyPassportCheckState(registerId, state) {
    const normalizedRegisterId = Number(registerId)
    const revision = Number(state?.revision)
    if (
      !Number.isInteger(normalizedRegisterId) ||
      normalizedRegisterId <= 0 ||
      typeof state?.hasPendingPassportChecks !== 'boolean' ||
      !Number.isSafeInteger(revision) ||
      revision <= 0
    ) {
      return false
    }

    const previous = livePassportCheckStateByRegisterId.get(normalizedRegisterId)
    if (previous && previous.revision >= revision) return false

    const normalized = {
      hasPendingPassportChecks: state.hasPendingPassportChecks,
      revision,
      arrival: ++livePassportCheckStateArrival
    }
    livePassportCheckStateByRegisterId.set(normalizedRegisterId, normalized)

    if (Number(item.value?.id) === normalizedRegisterId) {
      item.value = {
        ...item.value,
        hasPendingPassportChecks: normalized.hasPendingPassportChecks
      }
    }

    const itemIndex = items.value.findIndex(
      (register) => Number(register?.id) === normalizedRegisterId
    )
    if (itemIndex !== -1) {
      items.value[itemIndex] = {
        ...items.value[itemIndex],
        hasPendingPassportChecks: normalized.hasPendingPassportChecks
      }
    }

    return true
  }

  function getOpsLabel(list, value) {
    const num = Number(value)
    const match = list?.find((item) => Number(item.value) === num)
    return match ? match.name : String(value)
  }

  function getTransportationDocument(value) {
    const num = Number(value)
    const type = ops.value?.transportationTypes?.find((t) => Number(t.value) === num)
    return type ? type.document : `[Тип ${value}]`
  }

  function isExportProcedure(customsProcedureValue) {
    const num = Number(customsProcedureValue)
    const proc = ops.value?.customsProcedures?.find((p) => Number(p.value) === num)
    return proc ? proc.isExport : false
  }

  function setDestinationField(register) {
    if (!register) {
      return
    }
    if (!register.customsProcedureCode) {
      register.destination = 'in'
      return
    }
    if (isExportProcedure(register.customsProcedureCode)) {
      register.destination = 'out'
      register.destCountryCode = register.theOtherCountryCode
      register.origCountryCode = 643 // Russia
      register.recipientId = register.theOtherCompanyId
      register.senderId = register.companyId
    } else {
      register.destination = 'in'
      register.destCountryCode = 643 // Russia
      register.origCountryCode = register.theOtherCountryCode
      register.recipientId = register.companyId
      register.senderId = register.theOtherCompanyId
    }
  }

  async function getOps() {
    opsLoading.value = true
    opsError.value = null
    try {
      const response = await fetchWrapper.get(`${baseUrl}/ops`)
      if (
        response &&
        Array.isArray(response.customsProcedures) &&
        Array.isArray(response.transportationTypes)
      ) {
        if (!Array.isArray(response.incoterms) || response.incoterms.length === 0) {
          throw new Error('Справочник условий поставки не загружен')
        }
        ops.value = {
          ...response,
          altaDatabaseNames: response.altaDatabaseNames ?? [],
          passportCheckStatuses: Array.isArray(response.passportCheckStatuses)
            ? response.passportCheckStatuses
            : []
        }
        opsInitialized = true
      }
      return ops.value
    } catch (err) {
      opsError.value = err
      throw err
    } finally {
      opsLoading.value = false
    }
  }

  async function ensureOpsLoaded({ refresh = false } = {}) {
    if (opsInitialized && !refresh && !opsPromise) {
      return ops.value
    }

    if (!opsPromise) {
      opsPromise = getOps().finally(() => {
        opsPromise = null
      })
    }
    return opsPromise
  }

  function appendDefinedParam(params, name, value) {
    if (value !== undefined && value !== null && value !== '') {
      params.append(name, String(value))
    }
  }

  function getRegisterStatusFilterParams(filterValue) {
    if (filterValue === REGISTER_STATUS_FILTER_IN_PROGRESS) {
      return { inProgressOnly: true }
    }

    if (
      filterValue === REGISTER_STATUS_FILTER_ALL ||
      filterValue === undefined ||
      filterValue === null ||
      filterValue === ''
    ) {
      return {}
    }

    const registerStatusId = Number(filterValue)
    return Number.isInteger(registerStatusId) && registerStatusId > 0 ? { registerStatusId } : {}
  }

  /**
   * Appends the shared return-register criteria used by pair lookup, source rows, and creation.
   * Omitted values preserve the backend defaults: Return + RedZone.
   */
  function appendReturnRegisterCriteriaParams(params, criteria = {}) {
    appendDefinedParam(params, 'customsProcedureCode', criteria.customsProcedureCode)
    appendDefinedParam(params, 'parcelSelectionMode', criteria.parcelSelectionMode)
    appendDefinedParam(params, 'parcelStatusId', criteria.parcelStatusId)
  }

  async function getRegisters({
    page = 1,
    pageSize = 25,
    sortBy = 'id',
    sortOrder = 'desc',
    whOnly = false,
    returnSourceOnly = false,
    warehouseId,
    senderCompanyId,
    receiverCompanyId,
    search = '',
    customsProcedureCode,
    parcelSelectionMode,
    parcelStatusId,
    registerStatusId,
    inProgressOnly = false
  } = {}) {
    const registerWatermark = getRegisterSnapshotWatermark()
    const passportCheckStateWatermark = livePassportCheckStateArrival
    const revisions = new Map(projectionRevisions)
    const preserveCurrentProjection = register => {
      const id = Number(register?.id)
      if ((revisions.get(id) ?? 0) === (projectionRevisions.get(id) ?? 0)) return register
      return [item.value, ...items.value].find(current => Number(current?.id) === id) ?? { ...register, derivedTotalsPending: true }
    }
    loading.value = true
    error.value = null
    try {
      await ensureOpsLoaded()

      const queryParams = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sortBy: String(sortBy || 'id'),
        sortOrder: String(sortOrder || 'desc'),
        whOnly: whOnly ? 'true' : 'false'
      })

      if (returnSourceOnly) {
        queryParams.append('returnSourceOnly', 'true')
        appendReturnRegisterCriteriaParams(queryParams, {
          customsProcedureCode,
          parcelSelectionMode,
          parcelStatusId
        })
      } else {
        appendDefinedParam(queryParams, 'customsProcedureCode', customsProcedureCode)
      }
      appendDefinedParam(queryParams, 'warehouseId', warehouseId)
      appendDefinedParam(queryParams, 'senderCompanyId', senderCompanyId)
      appendDefinedParam(queryParams, 'receiverCompanyId', receiverCompanyId)
      appendDefinedParam(queryParams, 'registerStatusId', registerStatusId)
      if (inProgressOnly) {
        queryParams.append('inProgressOnly', 'true')
      }
      if (search) {
        queryParams.append('search', search)
      }

      const response = await fetchWrapper.get(`${baseUrl}?${queryParams.toString()}`)
      if (Array.isArray(response)) {
        response.forEach((register, index) => {
          const merged = mergeRegisterSnapshot(
            preserveCurrentProjection(mergeLivePassportCheckState(register, passportCheckStateWatermark)), registerWatermark)
          setDestinationField(merged)
          response[index] = merged
        })
      } else if (Array.isArray(response?.items)) {
        response.items = response.items.map((register) => {
          const merged = mergeRegisterSnapshot(
            preserveCurrentProjection(mergeLivePassportCheckState(register, passportCheckStateWatermark)), registerWatermark)
          setDestinationField(merged)
          return merged
        })
      }
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function getAll({ mode = OP_MODE_PAPERWORK } = {}) {
    const requestSequence = ++listRequestSequence
    const refreshedRows = new Map()
    pendingListRefreshes = refreshedRows
    const registerWatermark = getRegisterSnapshotWatermark()
    const authStore = useAuthStore()
    const warehouseMode = mode === OP_MODE_WAREHOUSE
    const page = warehouseMode ? authStore.registers_wh_page : authStore.registers_page
    const pageSize = warehouseMode ? authStore.registers_wh_per_page : authStore.registers_per_page
    const sortBy = warehouseMode ? authStore.registers_wh_sort_by : authStore.registers_sort_by
    const search = warehouseMode ? authStore.registers_wh_search : authStore.registers_search
    const procedure = warehouseMode
      ? authStore.registers_wh_procedure
      : authStore.registers_procedure
    const statusFilter = warehouseMode ? authStore.registers_wh_status : authStore.registers_status
    const customsProcedureCode = procedure !== 'all' ? procedure : undefined
    const registerStatusFilterParams = getRegisterStatusFilterParams(statusFilter)

    try {
      const response = await getRegisters({
        page,
        pageSize,
        sortBy: sortBy?.[0]?.key || 'id',
        sortOrder: sortBy?.[0]?.order || 'desc',
        whOnly: warehouseMode,
        search,
        customsProcedureCode,
        ...registerStatusFilterParams
      })

      if (requestSequence !== listRequestSequence) return
      // The list supplies the page and order. A completed refresh can supply an individual row.
      const cachedRows = new Map(items.value
        .filter(row => refreshedRows.get(Number(row?.id))?.appliedToList)
        .map(row => [Number(row.id), row]))
      items.value = (response.items || []).map(register => {
        const id = Number(register?.id)
        const refresh = refreshedRows.get(id)
        if (refresh?.appliedToList && cachedRows.has(id)) return cachedRows.get(id)
        if (refresh && refresh.revision === (projectionRevisions.get(id) ?? 0)) {
          return mergeRegisterSnapshot(
            mergeLivePassportCheckState(refresh.register, refresh.passportCheckStateWatermark),
            refresh.registerWatermark)
        }
        return mergeRegisterSnapshot(register, registerWatermark)
      })
      totalCount.value = response.pagination?.totalCount || 0
      hasNextPage.value = response.pagination?.hasNextPage || false
      hasPreviousPage.value = response.pagination?.hasPreviousPage || false
    } catch (err) {
      error.value = err
      throw err
    } finally {
      if (pendingListRefreshes === refreshedRows) pendingListRefreshes = null
    }
  }

  async function upload(
    source,
    registerType,
    customsProcedure,
    checkForDuplicates,
    transfer2Re = false,
    selectedCurrency = null,
    incotermsCode = 2,
    autoSplit = true
  ) {
    loading.value = true
    error.value = null
    try {
      if (typeof checkForDuplicates !== 'boolean') {
        throw new Error('checkForDuplicates parameter is required and must be boolean')
      }
      const formData = new FormData()
      const { file = source, dealNumber, theOtherCompanyId } = source
      formData.append('file', file)
      if (dealNumber != null) formData.append('dealNumber', dealNumber)
      if (theOtherCompanyId != null) formData.append('theOtherCompanyId', String(theOtherCompanyId))

      // Build query parameters - always send all parameters
      const params = new URLSearchParams()
      params.append('registerType', registerType)
      params.append('customsProcedure', customsProcedure)
      params.append('checkForDuplicates', checkForDuplicates ? 'true' : 'false')
      params.append('transfer2Re', transfer2Re ? 'true' : 'false')
      params.append('autoSplit', isReimportCustomsProcedure(customsProcedure) && autoSplit ? 'true' : 'false')
      params.append('incotermsCode', String(incotermsCode ?? 2))
      if (selectedCurrency) {
        params.append('selectedCurrency', selectedCurrency)
      }

      const url = `${baseUrl}/upload?${params.toString()}`

      return await fetchWrapper.postFile(url, formData)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function startWbSync(registerId, operationId) {
    return await fetchWrapper.post(`${baseUrl}/${registerId}/wb-sync?operationId=${encodeURIComponent(operationId)}`, {})
  }

  async function getWbSync(registerId, operationId) {
    return await fetchWrapper.get(`${baseUrl}/${registerId}/wb-sync/${encodeURIComponent(operationId)}`)
  }

  async function cancelWbSync(registerId, operationId) {
    return await fetchWrapper.post(`${baseUrl}/${registerId}/wb-sync/${encodeURIComponent(operationId)}/cancel`, {})
  }

  async function startSplit(registerId, operationId) {
    error.value = null
    try {
      return await fetchWrapper.post(`${baseUrl}/${registerId}/split?operationId=${encodeURIComponent(operationId)}`, {})
    } catch (err) { error.value = err; throw err }
  }

  async function cancelSplit(registerId, operationId) {
    try {
      return await fetchWrapper.post(`${baseUrl}/${registerId}/split/${encodeURIComponent(operationId)}/cancel`, {})
    } catch (err) { error.value = err; throw err }
  }

  async function cancelReconciliation(registerId, operationId) {
    try {
      return await fetchWrapper.post(`${baseUrl}/${registerId}/reconciliation/${encodeURIComponent(operationId)}/cancel`, {})
    } catch (err) { error.value = err; throw err }
  }

  async function getSplit(registerId, operationId) {
    try {
      return await fetchWrapper.get(`${baseUrl}/${registerId}/split/${encodeURIComponent(operationId)}`)
    } catch (err) { error.value = err; throw err }
  }
  async function startReconciliation(registerId, files, operationId) {
    error.value = null
    try {
      const formData = new FormData()
      for (const file of files) formData.append('files', file)
      return await fetchWrapper.postFile(`${baseUrl}/${registerId}/reconciliation?operationId=${encodeURIComponent(operationId)}`, formData)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function getReconciliation(registerId, operationId) {
    try {
      return await fetchWrapper.get(`${baseUrl}/${registerId}/reconciliation/${encodeURIComponent(operationId)}`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  function updateWeightsFromFile(registerId, file) {
    // The upload dialog owns progress and errors. A later page may already be using the list state.
    const formData = new FormData()
    formData.append('file', file)
    return fetchWrapper.postFile(`${baseUrl}/${registerId}/weights/updates`, formData)
  }

  function getWeightUpdateProgress(id, handle) {
    return fetchWrapper.get(`${baseUrl}/${id}/weights/updates/${encodeURIComponent(handle)}`)
  }

  function cancelWeightUpdate(id, handle) {
    return fetchWrapper.post(`${baseUrl}/${id}/weights/updates/${encodeURIComponent(handle)}/cancel`, {})
  }

  function invalidateDerived(id) {
    projectionRevisions.set(Number(id), (projectionRevisions.get(Number(id)) ?? 0) + 1)
    if (Number(item.value?.id) === Number(id)) item.value = { ...item.value, derivedTotalsPending: true }
    items.value = items.value.map(r => Number(r.id) === Number(id) ? { ...r, derivedTotalsPending: true } : r)
    useBoxesStore().invalidateDerived(id)
  }

  function refreshDerived(id, { afterMutation = false, preserveEdits = false } = {}) {
    const key = Number(id)
    if (!Number.isInteger(key) || key <= 0) return Promise.resolve()
    const auth = useAuthStore()
    const accountId = auth.user?.id
    if (afterMutation) useParcelsStore().invalidateDerived(key)
    const existing = derivedRefreshes.get(key)
    if (existing && existing.accountId === accountId) {
      existing.preserveEdits ||= preserveEdits
      existing.dirty ||= existing.revision !== (projectionRevisions.get(key) ?? 0)
      return existing.promise
    }
    const state = { accountId, preserveEdits, dirty: false, promise: null, revision: projectionRevisions.get(key) ?? 0 }
    const ownsRefresh = () => auth.user?.id === accountId && derivedRefreshes.get(key) === state
    state.promise = Promise.resolve().then(async () => {
      do {
        if (!ownsRefresh()) return
        state.dirty = false
        try {
          const sequence = itemRequestSequence
          const listSequence = listRequestSequence
          const revision = projectionRevisions.get(Number(id)) ?? 0
          state.revision = revision
          const isCurrent = () => Number(item.value?.id) === key ||
            (item.value?.id == null && itemRequestRegisterId === key && (item.value?.loading || item.value?.error))
          if (!isCurrent() && !items.value.some(r => Number(r.id) === key)) {
            await useParcelsStore().refreshVisibleDerived(id)
            continue
          }
          const registerWatermark = getRegisterSnapshotWatermark()
          const passportCheckStateWatermark = livePassportCheckStateArrival
          const response = await fetchWrapper.get(`${baseUrl}/${id}`)
          if (!ownsRefresh() || !response || revision !== (projectionRevisions.get(Number(id)) ?? 0)) continue
          const register = mergeRegisterSnapshot(mergeLivePassportCheckState(response, passportCheckStateWatermark), registerWatermark)
          setDestinationField(register)
          // A successful terminal snapshot supersedes older reads, including loading/error
          // detail placeholders. A newer list/filter change or detail navigation keeps ownership.
          if (sequence === itemRequestSequence && isCurrent()) {
            ++itemRequestSequence
            // The register editor binds its draft to item. Only replace its read-only weight fields.
            if (state.preserveEdits && item.value.id != null) {
              item.value.totalWeightKg = register.totalWeightKg
              item.value.totalWeightKgToRelease = register.totalWeightKgToRelease
              item.value.derivedTotalsPending = register.derivedTotalsPending
            } else {
              item.value = register
            }
          }
          const appliedToList = listSequence === listRequestSequence &&
            items.value.some(row => Number(row?.id) === key)
          pendingListRefreshes?.set(key, {
            register, revision, registerWatermark, passportCheckStateWatermark, appliedToList
          })
          if (appliedToList) {
            items.value = items.value.map(row => Number(row?.id) === key ? register : row)
          }
          await useBoxesStore().refreshDerived(id, ownsRefresh)
          // The visible parcel page must follow the authoritative register/box refresh.
          if (ownsRefresh()) await useParcelsStore().refreshVisibleDerived(id)
        } catch (error) {
          if (!state.dirty) throw error
          reportError(error, { context: `Superseded snapshot refresh for register ${id}` })
        }
      } while (state.dirty)
    }).finally(() => {
      if (derivedRefreshes.get(key) === state) derivedRefreshes.delete(key)
    })
    derivedRefreshes.set(key, state)
    return state.promise
  }

  async function getById(id, { refreshOps = false } = {}) {
    const requestSequence = ++itemRequestSequence
    itemRequestRegisterId = Number(id)
    const revision = projectionRevisions.get(Number(id)) ?? 0
    const registerWatermark = getRegisterSnapshotWatermark()
    const passportCheckStateWatermark = livePassportCheckStateArrival
    item.value = { loading: true }
    try {
      const [, response] = await Promise.all([
        ensureOpsLoaded({ refresh: refreshOps }),
        fetchWrapper.get(`${baseUrl}/${id}`)
      ])
      const register = mergeRegisterSnapshot(mergeLivePassportCheckState(response, passportCheckStateWatermark), registerWatermark)
      setDestinationField(register)
      if (revision !== (projectionRevisions.get(Number(id)) ?? 0)) register.derivedTotalsPending = true
      if (requestSequence === itemRequestSequence) item.value = register
      return register
    } catch (err) {
      if (requestSequence === itemRequestSequence) item.value = { error: err }
      throw err
    }
  }

  function markRegisterReadOnly(registerId) {
    const accountId = useAuthStore().user?.id
    readOnlyConflicts.set(registerId, { arrival: ++registerSnapshotArrival, accountId })
    const lock = register => Number(register?.id) === registerId ? { ...register, readOnly: true } : register
    item.value = lock(item.value)
    items.value = items.value.map(lock)
  }

  async function refreshReadOnlyRegister(id) {
    const itemSequence = itemRequestSequence
    const listSequence = listRequestSequence
    const revision = projectionRevisions.get(id)
    const registerWatermark = getRegisterSnapshotWatermark()
    const passportCheckStateWatermark = livePassportCheckStateArrival
    let refreshed
    try {
      const response = await fetchWrapper.get(`${baseUrl}/${id}`)
      refreshed = mergeRegisterSnapshot(mergeLivePassportCheckState(response, passportCheckStateWatermark), registerWatermark)
      setDestinationField(refreshed)
    } finally {
      // Refresh the lock independently of derived values. On failure the
      // conflict itself proves the lock.
      const readOnly = refreshed?.readOnly ?? true
      const snapshot = revision === projectionRevisions.get(id) ? refreshed : null
      if (itemSequence === itemRequestSequence && item.value?.id === id) {
        item.value = { ...(snapshot ?? item.value), readOnly }
      }

      if (listSequence === listRequestSequence) {
        const index = items.value.findIndex((register) => register.id === id)
        if (index !== -1) {
          items.value[index] = { ...items.value[index], ...snapshot, readOnly }
        }
      }
    }
  }

  async function update(id, data) {
    let res
    try {
      res = await fetchWrapper.put(`${baseUrl}/${id}`, rawWeightPayload(data))
    } catch (err) {
      if (
        err?.status === 409 &&
        String(err?.message || err?.data?.msg || '').includes('Изменения запрещены')
      ) {
        try {
          await refreshReadOnlyRegister(id)
        } catch (refreshError) {
          reportError(refreshError, { context: 'registers.update conflict refresh' })
        }
      }
      throw err
    }
    const registerData = rawWeightPayload(data)
    delete registerData.restrictionChangeConfirmationToken
    if (Number(item.value?.id) === Number(id)) item.value = { ...item.value, ...registerData }
    items.value = items.value.map(r => Number(r.id) === Number(id) ? { ...r, ...registerData } : r)
    useParcelsStore().invalidateDerived(id)
    await useParcelsStore().refreshDerived(id)
    return res
  }

  async function getReturnRegisterPairs(warehouseId, criteria = {}) {
    loading.value = true
    error.value = null
    try {
      const params = new URLSearchParams({ warehouseId: String(warehouseId) })
      appendReturnRegisterCriteriaParams(params, criteria)
      return await fetchWrapper.get(`${baseUrl}/return-register/pairs?${params.toString()}`)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function createReturnRegister(payload) {
    loading.value = true
    error.value = null
    try {
      const response = await fetchWrapper.post(`${baseUrl}/return-register`, payload)
      setDestinationField(response)
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function setParcelStatuses(registerId, statusId) {
    loading.value = true
    error.value = null
    try {
      const response = await fetchWrapper.put(
        `${baseUrl}/${registerId}/setparcelstatuses/${statusId}`
      )
      return response
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function setRegisterStatus(registerId, statusId) {
    loading.value = true
    error.value = null
    try {
      return await update(registerId, { statusId })
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function validate(registerId, sw, swMatchMode = SwValidationMatchMode.NoSwMatch) {
    loading.value = true
    error.value = null
    try {
      const url = sw
        ? `${baseUrl}/${registerId}/validate-sw?withSwMatch=${swMatchMode}`
        : `${baseUrl}/${registerId}/validate-fc`
      const result = await fetchWrapper.post(url)
      return result
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function getValidationProgress(handleId) {
    try {
      return await fetchWrapper.get(`${baseUrl}/validate/${handleId}`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function cancelValidation(handleId) {
    try {
      await fetchWrapper.delete(`${baseUrl}/validate/${handleId}`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function lookupFeacnCodes(registerId, withFCMatch = FeacnMatchMode.FCMatch) {
    try {
      const url = `${baseUrl}/${registerId}/lookup-feacn-codes?withFCMatch=${withFCMatch}`
      const result = await fetchWrapper.post(url)
      return result
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function checkPassports(registerId, validateWithAgredator = true) {
    try {
      const query = validateWithAgredator ? '' : '?validateWithAgredator=false'
      await fetchWrapper.post(`${baseUrl}/${registerId}/check-passports${query}`)
      return true
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function finishPassportCheck(registerId) {
    try {
      await fetchWrapper.post(`${baseUrl}/${registerId}/finish-passport-check`)
      return true
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function getLookupFeacnCodesProgress(handleId) {
    try {
      return await fetchWrapper.get(`${baseUrl}/lookup-feacn-codes/${handleId}`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function cancelLookupFeacnCodes(handleId) {
    try {
      await fetchWrapper.delete(`${baseUrl}/lookup-feacn-codes/${handleId}`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  function buildXmlRequestUrl(id, endpoint) {
    return `${baseUrl}/${id}/${endpoint}`
  }

  async function generate(id, invoiceNumber) {
    loading.value = true
    error.value = null
    try {
      let filename
      if (invoiceNumber !== null && invoiceNumber !== undefined) {
        filename = `IndPost_${invoiceNumber}.zip`
      } else {
        filename = `IndPost_${id}.zip`
      }
      return await fetchWrapper.downloadFile(
        buildXmlRequestUrl(id, 'generate'),
        filename,
        { pollAccepted: true }
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function xmlArchiveDownloadOptions({ onProgress, isCancelling } = {}) {
    return {
      pollAccepted: true,
      ...(onProgress ? { onProgress } : {}),
      ...(isCancelling ? {
        retryPoll: error => isCancelling() && (
          !error.status || [408, 429, 502, 503, 504].includes(error.status) ||
          (error.status === 202 && error.cause instanceof TypeError)
        )
      } : {})
    }
  }

  async function downloadXmlArchive(id, endpoint, filename, tracking) {
    const started = await fetchWrapper.post(buildXmlRequestUrl(id, endpoint), {})
    if (!started?.handleId) throw new Error('Сервер не вернул идентификатор формирования XML архива')
    if (await tracking?.onProgress?.(started) === false) return false
    return fetchWrapper.downloadFile(
      baseUrl + '/' + id + '/xml-archives/' + encodeURIComponent(started.handleId),
      filename, xmlArchiveDownloadOptions(tracking))
  }

  function continueXmlArchive(id, handleId) {
    return fetchWrapper.post(baseUrl + '/' + id + '/xml-archives/' + encodeURIComponent(handleId) + '/continue', {})
  }

  function cancelXmlArchive(handleId) {
    return fetchWrapper.delete(`${baseUrl}/xml-archives/${encodeURIComponent(handleId)}`)
  }

  async function generateExcise(id, invoiceNumber, tracking) {
    loading.value = true
    error.value = null
    try {
      let filename
      if (invoiceNumber !== null && invoiceNumber !== undefined) {
        filename = `IndPost_${invoiceNumber}-акциз.zip`
      } else {
        filename = `IndPost_${id}-акциз.zip`
      }
      return await downloadXmlArchive(id, 'generate-excise', filename, tracking)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function generateNotifications(id, invoiceNumber, tracking) {
    loading.value = true
    error.value = null
    try {
      let filename
      if (invoiceNumber !== null && invoiceNumber !== undefined) {
        filename = `IndPost_${invoiceNumber}-нотификации.zip`
      } else {
        filename = `IndPost_${id}-нотификации.zip`
      }
      return await downloadXmlArchive(id, 'generate-notifications', filename, tracking)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function generateOrdinary(id, invoiceNumber, tracking) {
    loading.value = true
    error.value = null
    try {
      let filename
      if (invoiceNumber !== null && invoiceNumber !== undefined) {
        filename = `IndPost_${invoiceNumber}-без-акциза-и-нотификаций.zip`
      } else {
        filename = `IndPost_${id}-без-акциза-и-нотификаций.zip`
      }
      return await downloadXmlArchive(id, 'generate-ordinary', filename, tracking)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function buildInvoiceFilename(id, invoiceNumber, suffix = '') {
    const hasInvoiceNumber = invoiceNumber !== null && invoiceNumber !== undefined
    const baseName = hasInvoiceNumber ? invoiceNumber : id
    const suffixPart = suffix || ''
    return `Invoice_${baseName}${suffixPart}.xlsx`
  }

  /**
   * Builds the request URL for invoice operations.
   * @param {string|number} id
   * @param {string} endpoint
   * @param {number} optionalColumns
   * @returns {string}
   */
  function buildInvoiceRequestUrl(id, endpoint, optionalColumns, confirmationToken) {
    const params = new URLSearchParams()

    if (optionalColumns !== InvoiceOptionalColumns.None) {
      params.set('optionalColumns', optionalColumns.toString())
    }

    if (confirmationToken) params.set('confirmationToken', confirmationToken)
    const query = params.toString()
    return query ? `${baseUrl}/${id}/${endpoint}?${query}` : `${baseUrl}/${id}/${endpoint}`
  }

  const invoiceSelectionConfig = {
    [InvoiceParcelSelection.All]: {
      endpoint: 'download-invoice',
      suffix: ''
    },
    [InvoiceParcelSelection.WithExcise]: {
      endpoint: 'download-invoice-excise',
      suffix: '-акциз'
    },
    [InvoiceParcelSelection.WithNotifications]: {
      endpoint: 'download-invoice-notifications',
      suffix: '-нотификации'
    },
    [InvoiceParcelSelection.Ordinal]: {
      endpoint: 'download-invoice-ordinary',
      suffix: '-без-акциза-и-нотификаций'
    }
  }

  async function downloadInvoiceFile(
    id,
    invoiceNumber,
    selection = InvoiceParcelSelection.All,
    optionalColumns = InvoiceOptionalColumns.None
  ) {
    const config = invoiceSelectionConfig[selection]
    if (!config) {
      throw new Error('Неизвестный фильтр посылок для инвойса')
    }

    loading.value = true
    error.value = null
    try {
      const filename = buildInvoiceFilename(id, invoiceNumber, config.suffix)
      return await fetchWrapper.downloadFile(
        buildInvoiceRequestUrl(id, config.endpoint, optionalColumns),
        filename
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadTajikistanManifestFile(
    id,
    invoiceNumber
  ) {
    loading.value = true
    error.value = null
    try {
      const trimmedInvoiceNumber =
        typeof invoiceNumber === 'string' ? invoiceNumber.trim() : invoiceNumber
      const hasInvoiceNumber =
        trimmedInvoiceNumber !== null &&
        trimmedInvoiceNumber !== undefined &&
        String(trimmedInvoiceNumber).length > 0
      const fileBase = hasInvoiceNumber ? trimmedInvoiceNumber : id
      const filename = `Манифест_${fileBase}.xlsx`
      return await fetchWrapper.downloadFile(
        buildInvoiceRequestUrl(
          id,
          'download-tajikistan-manifest',
          InvoiceOptionalColumns.None
        ),
        filename
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadDo1File(
    id,
    invoiceNumber,
    optionalColumns = InvoiceOptionalColumns.None,
    confirmationToken
  ) {
    const allowedOptionalColumns =
      InvoiceOptionalColumns.BagNumber | InvoiceOptionalColumns.Uin | InvoiceOptionalColumns.Url
    const sanitizedOptionalColumns = optionalColumns & allowedOptionalColumns

    loading.value = true
    error.value = null
    try {
      const trimmedInvoiceNumber =
        typeof invoiceNumber === 'string' ? invoiceNumber.trim() : invoiceNumber
      const hasInvoiceNumber =
        trimmedInvoiceNumber !== null &&
        trimmedInvoiceNumber !== undefined &&
        String(trimmedInvoiceNumber).length > 0
      const filename = `ДО1_${hasInvoiceNumber ? trimmedInvoiceNumber : id}.xlsx`
      return await fetchWrapper.downloadFile(
        buildInvoiceRequestUrl(id, 'download-do1', sanitizedOptionalColumns, confirmationToken),
        filename
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadCmrFile(id, invoiceNumber, payload) {
    loading.value = true
    error.value = null
    try {
      const trimmedInvoiceNumber =
        typeof invoiceNumber === 'string' ? invoiceNumber.trim() : invoiceNumber
      const hasInvoiceNumber =
        trimmedInvoiceNumber !== null &&
        trimmedInvoiceNumber !== undefined &&
        String(trimmedInvoiceNumber).length > 0
      const filename = `CMR_${hasInvoiceNumber ? trimmedInvoiceNumber : id}.docx`
      const result = await fetchWrapper.downloadFile(`${baseUrl}/${id}/download-cmr`, filename, {
        method: 'POST',
        body: payload
      })

      if (item.value?.id === id) {
        item.value = { ...item.value, invoiceDate: payload.documentDate }
      }
      const index = items.value.findIndex((register) => register.id === id)
      if (index !== -1) {
        items.value[index] = { ...items.value[index], invoiceDate: payload.documentDate }
      }
      return result
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadTechdoc(id, invoiceNumber) {
    loading.value = true
    error.value = null
    try {
      const filename = `тех-документация_${invoiceNumber || id}-акциз.docx`
      return await fetchWrapper.downloadFile(`${baseUrl}/${id}/download-techdoc`, filename)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadPackingList(id, invoiceNumber) {
    loading.value = true
    error.value = null
    try {
      const trimmedInvoiceNumber =
        typeof invoiceNumber === 'string' ? invoiceNumber.trim() : invoiceNumber
      const hasInvoiceNumber =
        trimmedInvoiceNumber !== null &&
        trimmedInvoiceNumber !== undefined &&
        String(trimmedInvoiceNumber).length > 0
      const filename = `Packing_List_${hasInvoiceNumber ? trimmedInvoiceNumber : id}.xlsx`
      return await fetchWrapper.downloadFile(`${baseUrl}/${id}/download-packing-list`, filename)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function downloadAdditionalRestrictions(id, invoiceNumber) {
    loading.value = true
    error.value = null
    try {
      const filename = `Дополнительные_изъятия_${invoiceNumber || id}.xlsx`
      return await fetchWrapper.downloadFile(
        `${baseUrl}/${id}/download-additional-restrictions`,
        filename
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function freezeTnVedOrder(id) {
    loading.value = true
    error.value = null
    try {
      return await fetchWrapper.post(`${baseUrl}/${id}/freeze-tnved-order`)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function freezeCheckStatus(id) {
    loading.value = true
    error.value = null
    try {
      return await fetchWrapper.post(`${baseUrl}/${id}/freeze-check-status`)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function patchRegisterCharges(result, watermark = getRegisterSnapshotWatermark()) {
    if (!result || result.registerId === undefined || result.registerId === null) {
      return
    }

    const registerId = Number(result.registerId)
    const accountId = useAuthStore().user?.id
    const cached = chargeSnapshots.get(registerId)
    const previous = cached?.accountId === accountId ? cached : undefined
    if (previous?.arrival > watermark) return
    const charges = {
      customsFee: result.customsFee ?? null,
      customsDuty: result.customsDuty ?? null
    }
    const arrival = ++registerSnapshotArrival
    const customsTotals = result.customsTotals
    // Fee-only responses do not advance the freshness of the last supplied counters.
    const totals = customsTotals ? { arrival, value: customsTotals } : previous?.totals
    chargeSnapshots.set(registerId, { arrival, accountId, charges, totals })
    const patch = customsTotals ? { ...charges, customsTotals } : charges

    if (item.value && Number(item.value.id) === registerId) {
      item.value = { ...item.value, ...patch }
    }

    const idx = items.value.findIndex((register) => Number(register.id) === registerId)
    if (idx !== -1) {
      items.value[idx] = { ...items.value[idx], ...patch }
    }
  }

  async function refreshCustomsChargeDetails(id) {
    await useParcelsStore().refreshCachedDetail(id)
  }

  async function calculateCustomsCharges(id) {
    loading.value = true
    error.value = null
    try {
      const result = await fetchWrapper.post(`${baseUrl}/${id}/calculate-customs-charges`)
      patchRegisterCharges(result)
      return result
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function normalizeDownloadSuffix(forZone, zoneLabel) {
    if (forZone === null || forZone === undefined || forZone === 0) {
      return ''
    }

    const normalizedLabel = (zoneLabel || '').trim().replaceAll(' ', '_')
    return normalizedLabel ? `_${normalizedLabel}` : ''
  }

  function withZoneSuffix(filename, suffix) {
    if (!suffix) return filename

    const dotIndex = filename.lastIndexOf('.')
    if (dotIndex <= 0) {
      return `${filename}${suffix}`
    }

    return `${filename.slice(0, dotIndex)}${suffix}${filename.slice(dotIndex)}`
  }

  async function download(
    id,
    filename,
    forZone = null,
    zoneLabel = null,
    format = 'generic'
  ) {
    const baseFilename = filename || `register_${id}.xlsx`
    const suffix = normalizeDownloadSuffix(forZone, zoneLabel)
    const formatFilename = format === 'company' ? withZoneSuffix(baseFilename, '_company') : baseFilename
    const targetFilename = withZoneSuffix(formatFilename, suffix)
    const params = new URLSearchParams()

    if (forZone !== null && forZone !== undefined && forZone !== 0) {
      params.set('forZone', forZone)
    }

    if (format === 'company') {
      params.set('format', 'company')
    }

    const query = params.toString() ? `?${params.toString()}` : ''

    loading.value = true
    error.value = null
    try {
      // Use downloadFile helper to trigger browser download
      const url = `${baseUrl}/${id}/download${query}`
      return format === 'company'
        ? await fetchWrapper.downloadFile(url, targetFilename, { preferDefaultFilename: true })
        : await fetchWrapper.downloadFile(url, targetFilename)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function getDownloadFormats(id) {
    error.value = null
    try {
      return await fetchWrapper.get(`${baseUrl}/${id}/download-formats`)
    } catch (err) {
      error.value = err
      throw err
    }
  }

  async function nextParcels(parcelId, { boxId = null, mode = OP_MODE_PAPERWORK } = {}) {
    const authStore = useAuthStore()

    loading.value = true
    error.value = null
    try {
      const normalizedBoxId = Number(boxId)
      const additionalParams =
        Number.isInteger(normalizedBoxId) && normalizedBoxId > 0
          ? { boxId: normalizedBoxId.toString() }
          : {}
      const warehouse = mode === OP_MODE_WAREHOUSE
      if (warehouse) additionalParams.includeAll = 'true'
      const params = (warehouse ? buildParcelsWhFilterParams : buildParcelsFilterParams)(authStore, additionalParams)

      const result = await fetchWrapper.get(
        `${baseUrl}/nextparcels/${parcelId}?${params.toString()}`
      )
      if (!result) {
        return { withoutIssues: null, withIssues: null }
      }
      return {
        withoutIssues: result?.withoutIssues ?? result?.WithoutIssues ?? null,
        withIssues: result?.withIssues ?? result?.WithIssues ?? null
      }
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  function deletionUrl(id, handleId) {
    return `${baseUrl}/${id}/deletion/${encodeURIComponent(handleId)}`
  }

  function getDeletionProgress(id, handleId) {
    return fetchWrapper.get(deletionUrl(id, handleId))
  }

  function cancelDeletion(id, handleId) {
    return fetchWrapper.post(`${deletionUrl(id, handleId)}/cancel`, {})
  }

  async function remove(id) {
    loading.value = true
    error.value = null
    try {
      return await fetchWrapper.delete(`${baseUrl}/${id}`)
    } catch (err) {
      error.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    items,
    item,
    loading,
    error,
    totalCount,
    hasNextPage,
    hasPreviousPage,
    ops,
    opsLoading,
    opsError,
    getAll,
    getRegisters,
    upload,
    cancelSplit,
    cancelReconciliation,
    startWbSync,
    getWbSync,
    cancelWbSync,
    startSplit,
    getSplit,
    startReconciliation,
    getReconciliation,
    updateWeightsFromFile,
    getWeightUpdateProgress,
    cancelWeightUpdate,
    getById,
    refreshReadOnlyRegister,
    markRegisterReadOnly,
    invalidateDerived,
    patchRegisterCharges,
    getRegisterSnapshotWatermark,
    refreshDerived,
    update,
    getReturnRegisterPairs,
    createReturnRegister,
    setParcelStatuses,
    setRegisterStatus,
    validate,
    getValidationProgress,
    cancelValidation,
    lookupFeacnCodes,
    getLookupFeacnCodesProgress,
    cancelLookupFeacnCodes,
    checkPassports,
    finishPassportCheck,
    generate,
    generateExcise,
    generateNotifications,
    generateOrdinary,
    cancelXmlArchive,
    continueXmlArchive,
    downloadInvoiceFile,
    downloadTajikistanManifestFile,
    downloadDo1File,
    downloadCmrFile,
    download,
    getDownloadFormats,
    downloadPackingList,
    downloadTechdoc,
    downloadAdditionalRestrictions,
    freezeCheckStatus,
    freezeTnVedOrder,
    calculateCustomsCharges,
    refreshCustomsChargeDetails,
    nextParcels,
    remove,
    getDeletionProgress,
    cancelDeletion,
    uploadFile,
    getOps,
    ensureOpsLoaded,
    getOpsLabel,
    getTransportationDocument,
    isExportProcedure,
    applyPassportCheckState,
    resetLivePassportCheckStates
  }
})
