// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { onScopeDispose, watch } from 'vue'
import { calculateValidationProgress, createProgressTimer } from '@/helpers/register.actions.js'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import { reportError } from '@/helpers/error.helpers.js'
import { getRegisterNouns } from '@/helpers/op.mode.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'

export function useRegisterDeletion({ mode, runningAction, reloadRegisters }) {
  const alertStore = useAlertStore()
  const authStore = useAuthStore()
  const registersStore = useRegistersStore()
  const confirm = useAppConfirm()
  const nouns = getRegisterNouns(mode)
  const { actionDialogState: deleteDialog, showActionDialog, hideActionDialog } = useActionDialog()

  let current = null
  let reloading = null

  function releaseAction() {
    reloading = null
    runningAction.value = false
  }

  function finish(run, completed) {
    current = null
    if (completed) reloading = run
    run.timer.stop()
    hideActionDialog()
    if (!completed) releaseAction()
    if (run.alertId != null) alertStore.dismiss(run.alertId)
    run.resolve(completed)
  }

  function detach() {
    if (current) finish(current, false)
    else if (reloading) releaseAction()
  }
  onScopeDispose(detach)
  watch(() => authStore.user?.id, detach, { flush: 'sync' })

  function accept(run, progress) {
    if (
      progress?.handleId !== run.handleId ||
      !Number.isInteger(progress.total) || progress.total < 0 ||
      !Number.isInteger(progress.processed) || progress.processed < 0
    ) {
      throw new Error('Не удалось определить результат удаления. Проверьте список реестров.')
    }
    const { phase, finished, error } = progress
    if (finished || error) {
      const completed = !error && phase === 'completed'
      if (completed) deleteDialog.percent = 100
      finish(run, completed)
      if (!completed && phase !== 'cancelled') {
        alertStore.error(error, { fallback: 'Не удалось определить результат удаления. Проверьте список реестров.' })
      }
      return
    }
    deleteDialog.percent = Math.min(99, calculateValidationProgress(progress))
    deleteDialog.cancelling = run.pendingCancel || phase === 'cancelling'
    deleteDialog.cancellable = !run.pendingCancel && (phase === 'queued' || phase === 'deleting')
  }

  async function poll(run) {
    const version = run.version
    try {
      const progress = await registersStore.getDeletionProgress(run.id, run.handleId)
      if (current === run && version === run.version) accept(run, progress)
    } catch (error) {
      if (current === run && version === run.version) {
        reportError(error, { context: 'register deletion progress' })
        finish(run, false)
        alertStore.error(error, { fallback: 'Не удалось получить результат удаления. Проверьте список реестров.' })
      } else {
        reportError(error, { context: 'superseded deletion progress' })
      }
    }
  }

  async function cancelDeletion() {
    const run = current
    if (!run || !deleteDialog.cancellable) return
    run.version++
    run.pendingCancel = true
    deleteDialog.cancelling = true
    deleteDialog.cancellable = false
    try {
      const progress = await registersStore.cancelDeletion(run.id, run.handleId)
      if (current === run && progress.finished) accept(run, progress)
    } catch (error) {
      if (current === run) {
        reportError(error, { context: 'register deletion cancellation' })
        run.alertId = alertStore.error(error, { fallback: 'Не удалось отменить удаление' })
      } else {
        reportError(error, { context: 'late deletion cancellation' })
      }
    } finally {
      // Only a new progress read can re-enable Cancel after a lost response.
      run.pendingCancel = false
      run.version++
    }
  }

  async function start(run, register) {
    const confirmed = await confirm({
      title: 'Подтверждение',
      confirmationText: 'Удалить',
      cancellationText: 'Не удалять',
      content: `Удалить ${nouns.accusative} «${register.fileName}»?`
    })
    if (current !== run) return
    if (!confirmed) return finish(run, false)

    showActionDialog('delete-register', `Удаление ${nouns.genitiveSingular}`)
    deleteDialog.cancellable = false
    deleteDialog.cancelling = false
    const result = await registersStore.remove(run.id)
    if (current !== run) return
    if (!result?.id) throw new Error('Не удалось определить результат удаления. Проверьте список реестров.')
    run.handleId = result.id
    await poll(run)
    if (current === run) run.timer.start()
  }

  async function deleteRegister(register) {
    if (runningAction.value) return false
    runningAction.value = true
    const run = { id: register.id, version: 0, pendingCancel: false }
    current = run
    run.timer = createProgressTimer(() => poll(run))
    // Detaching must release the dialog even if admission or the first progress read is still pending.
    const completion = new Promise(resolve => { run.resolve = resolve })
    start(run, register).catch(error => {
      if (current === run) {
        // A read-only register or a deletion already in progress is an expected conflict.
        if (error?.status !== 409) reportError(error, { context: 'register deletion start' })
        finish(run, false)
        alertStore.error(error, { fallback: `Ошибка при удалении ${nouns.genitiveSingular}` })
      } else {
        reportError(error, { context: 'register deletion after its scope changed' })
      }
    })
    if (!await completion || reloading !== run) return false
    try {
      const loaded = await reloadRegisters()
      return reloading === run && loaded
    } finally {
      if (reloading === run) releaseAction()
    }
  }

  return { deleteDialog, deleteRegister, cancelDeletion }
}
