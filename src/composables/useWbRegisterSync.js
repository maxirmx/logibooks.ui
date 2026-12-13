// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, onMounted, reactive, watch } from 'vue'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import { getErrorMessage, reportError } from '@/helpers/error.helpers.js'
import { LOGIN_REQUIRED_MESSAGE, recoverPageLoad } from '@/helpers/login.navigation.js'
import { wbSyncSummary, isWbSyncServerError } from '@/helpers/wb.sync.helpers.js'

export function useWbRegisterSync({ store, authStore, alertStore, router, register, registerId, eligible, busy,
  runningAction, mounted, storage = globalThis.sessionStorage, makeId = () => globalThis.crypto.randomUUID(), confirm = useAppConfirm() }) {
  const state = reactive({ phase: 'idle', progress: { show: false, title: 'Синхронизация РВБ', percent: null },
    issues: [], detailsVisible: false, canCancel: false, cancelling: false })
  const locked = computed(() => ['working', 'recovery', 'unknown'].includes(state.phase))
  let operation = null, timer = null, version = 0, stopped = false, notificationId = null
  function dismissResult() {
    if (notificationId != null) alertStore.dismiss(notificationId)
    notificationId = null; state.issues = []; state.detailsVisible = false
  }
  const title = simulation => simulation === true ? 'Имитация передачи статусов' : simulation === false ? 'Передача статусов в ООО "РВБ"' : 'Синхронизация РВБ'
  const userId = () => Number(authStore.user?.id)
  const key = candidate => `wb-sync:${candidate.userId}:${candidate.registerId}`
  const alive = candidate => !stopped && mounted.value && authStore.isAdmin && operation === candidate &&
    candidate?.registerId === Number(registerId()) && candidate?.userId === userId()
  function phase(value) {
    const owned = locked.value
    state.phase = value
    if (owned || locked.value) runningAction.value = locked.value
    if (value !== 'working') state.canCancel = false
  }
  function stopTimer() { clearTimeout(timer); timer = null; version++ }
  function clear() {
    try { if (operation) storage?.removeItem(key(operation)) }
    catch (error) { reportError(error, { context: 'WB operation receipt cleanup' }) }
    operation = null; state.cancelling = false; phase('idle')
  }
  async function accept(value, candidate) {
    if (!alive(candidate)) return true
    if (typeof value.simulation === 'boolean') {
      candidate.simulation = value.simulation
      try { storage?.setItem(key(candidate), JSON.stringify(candidate)) }
      catch (error) { reportError(error, { context: 'WB operation mode persistence' }) }
    }
    state.progress.title = title(candidate.simulation)
    state.progress.percent = Number.isFinite(value.percent) ? Math.max(0, Math.min(value.finished ? 100 : 99, value.percent)) : null
    state.canCancel = !value.finished
    state.cancelling ||= Boolean(value.cancellationRequested)
    if (!value.finished) return false
    stopTimer(); state.progress.show = false
    state.issues = value.result?.issues || []; state.detailsVisible = state.issues.length > 0
    if (value.result) {
      const summary = wbSyncSummary(value.result)
      if (value.error) {
        reportError(value.error, { context: 'WB register synchronization terminal result' })
        const message = getErrorMessage(value.error, 'Не удалось завершить синхронизацию РВБ')
        notificationId = alertStore.error(`${message}. ${summary}`)
      }
      else notificationId = alertStore.info((value.phase === 'cancelled' ? 'Операция отменена. ' : '') + summary, { timeout: state.detailsVisible ? null : undefined })
    } else { phase('unknown'); notificationId = alertStore.error('Результат синхронизации РВБ неизвестен. Проверьте историю посылок'); return true }
    clear()
    return true
  }
  async function failed(error, candidate, starting = false) {
    if (!alive(candidate)) {
      if (starting && error?.status === 401) {
        try {
          const saved = JSON.parse(storage?.getItem(key(candidate)) ?? 'null')
          if (saved?.id === candidate.id) storage.removeItem(key(candidate))
        } catch (cleanupError) { reportError(cleanupError, { context: 'rejected WB operation receipt cleanup' }) }
      }
      // A late failure belongs to the old route; retain diagnostics without replacing its successor's alert.
      reportError(error, { context: 'WB operation after navigation' }); return
    }
    stopTimer(); state.progress.show = false
    if (error?.status === 401) {
      if (starting) clear()
      else phase('recovery') // Preserve the receipt: a running operation may still finish after sign-in expires.
      await recoverPageLoad(router, error, LOGIN_REQUIRED_MESSAGE, {
        diagnosticContext: 'WB register synchronization session recovery', message: LOGIN_REQUIRED_MESSAGE
      })
      return
    }
    reportError(error, { context: 'WB register synchronization' })
    const rejection = ['InvalidOperation', 'NotConfigured', 'Forbidden', 'RegisterUnavailable', 'Ineligible', 'ReadOnly', 'AlreadyRunning']
      .some(code => error?.data?.code === 'WbSync' + code) ||
      error?.status === 403 && isWbSyncServerError(error)
    if (starting && rejection) clear()
    else phase(error?.data?.code === 'WbSyncOperationUnavailable' ? 'unknown' : 'recovery')
    notificationId = isWbSyncServerError(error) ? alertStore.error(error)
      : alertStore.error('Результат синхронизации РВБ неизвестен. Проверьте результат операции')
  }
  async function poll(candidate = operation) {
    if (!alive(candidate)) return
    const currentVersion = version
    phase('working'); state.progress.show = true
    try {
      const result = await store.getWbSync(candidate.registerId, candidate.id)
      if (currentVersion !== version) return
      if (!await accept(result, candidate) && alive(candidate)) timer = setTimeout(() => {
        poll(candidate).catch(error => reportError(error, { context: 'WB progress polling' }))
      }, 1000)
    } catch (error) {
      if (currentVersion !== version) reportError(error, { context: 'superseded WB progress read' })
      else await failed(error, candidate)
    }
  }
  async function start() {
    if (locked.value || busy() || !authStore.isAdmin || !eligible() || register()?.readOnly ||
      Number(register()?.id) !== Number(registerId()) || !Number.isInteger(userId()) || userId() <= 0) return false
    operation = { id: makeId(), registerId: Number(registerId()), userId: userId() }
    const candidate = operation
    try {
      if (!storage) throw new Error('WB operation receipt storage is unavailable')
      storage.setItem(key(candidate), JSON.stringify(candidate))
    } catch (error) {
      operation = null
      reportError(error, { context: 'WB operation receipt persistence' })
      notificationId = alertStore.error(error, { fallback: 'Не удалось сохранить идентификатор синхронизации РВБ. Операция не запущена' })
      return false
    }
    state.issues = []; state.detailsVisible = false; state.progress.percent = null; state.progress.title = title()
    state.progress.show = true; phase('working')
    try {
      const progress = await store.startWbSync(candidate.registerId, candidate.id)
      if (alive(candidate) && !await accept(progress, candidate)) await poll(candidate)
    } catch (error) {
      await failed(error, candidate, true)
      if (alive(candidate) && state.phase === 'recovery') await poll(candidate)
    }
    return true
  }
  async function cancel() {
    const candidate = operation
    if (!alive(candidate) || !state.canCancel || state.cancelling) return false
    state.cancelling = true; stopTimer()
    try {
      const progress = await store.cancelWbSync(candidate.registerId, candidate.id)
      if (!await accept(progress, candidate) && alive(candidate)) await poll(candidate)
    } catch (error) { if (alive(candidate)) state.cancelling = false; await failed(error, candidate) }
    return true
  }
  async function retry() { if (state.phase === 'recovery') await poll(operation) }
  async function acknowledgeUnknown() {
    const candidate = operation
    try {
      if (state.phase !== 'unknown' || !await confirm({ title: 'Результат синхронизации РВБ неизвестен',
        text: 'Проверьте историю посылок и результат передачи перед повторным запуском.',
        confirmationText: 'Разрешить новый запуск', cancellationText: 'Отмена' })) return
      if (alive(candidate)) { dismissResult(); clear() }
    } catch (error) {
      reportError(error, { context: 'WB synchronization restart confirmation' })
      if (alive(candidate)) notificationId = alertStore.error(error, { fallback: 'Не удалось подтвердить новый запуск синхронизации РВБ' })
    }
  }
  function resume() {
    if (stopped || !mounted.value || !authStore.isAdmin || operation) return
    try {
      const candidate = { registerId: Number(registerId()), userId: userId() }
      const saved = JSON.parse(storage?.getItem(key(candidate)) ?? 'null')
      if (!saved || typeof saved.id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(saved.id) ||
        saved.registerId !== candidate.registerId || saved.userId !== candidate.userId) return
      operation = saved; state.progress.title = title(saved.simulation); poll(saved).catch(error => reportError(error, { context: 'WB operation recovery' }))
    } catch (error) { reportError(error, { context: 'WB operation receipt restore' }) }
  }
  watch([registerId, userId, () => authStore.isAdmin], () => {
    stopTimer(); dismissResult(); state.cancelling = false; state.progress.show = false;
    state.progress.percent = null; state.progress.title = title(); operation = null; phase('idle'); resume()
  }, { flush: 'sync' })
  onMounted(resume)
  function stop() { stopped = true; stopTimer(); dismissResult(); state.progress.show = false; phase('idle') }
  return { state, locked, start, cancel, retry, acknowledgeUnknown, stop }
}
