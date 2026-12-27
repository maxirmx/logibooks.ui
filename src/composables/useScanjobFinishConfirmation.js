// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { getCurrentScope, markRaw, reactive } from 'vue'
import router from '@/router'
import { useAlertStore } from '@/stores/alert.store.js'
import { reportError } from '@/helpers/error.helpers.js'
import { scanjobMonitorLocation, scanjobMonitorMode } from '@/helpers/scanjob.monitor.helpers.js'
import ScanjobFinishConfirmationContent from '@/components/ScanjobFinishConfirmationContent.vue'

export function useScanjobFinishConfirmation(store, confirm) {
  const scope = getCurrentScope()
  const alerts = useAlertStore()
  let pending = null

  function reset() {
    pending = null
  }

  async function request({ id, name, operation }, current) {
    const options = await store.getFinishOptions(id, { operation })
    if (!current()) return null
    if (!pending || pending.id !== id || pending.operation !== operation) {
      pending = { id, operation, choices: reactive({
        markUnscannedAsNotFound: true,
        updateRegisterStatus: true
      }) }
    }
    const choices = pending.choices
    choices.markUnscannedAsNotFound = choices.markUnscannedAsNotFound && options.canMarkUnscannedAsNotFound
    choices.updateRegisterStatus = choices.updateRegisterStatus && options.targetRegisterStatus !== null

    if (options.canVerifyRedZone) choices.verifyRedZone ??= false
    else delete choices.verifyRedZone
    const hasChoices = options.canMarkUnscannedAsNotFound || options.targetRegisterStatus !== null || options.canVerifyRedZone
    const accepted = await confirm({
      title: String(name),
      size: hasChoices ? 'medium' : 'small',
      confirmationText: 'Завершить задание',
      cancellationText: 'Отмена',
      ...(hasChoices ? {
        contentComponent: markRaw(ScanjobFinishConfirmationContent),
        contentComponentProps: {
          options,
          choices,
          onChange: (field, value) => { choices[field] = value }
        }
      } : { content: 'Завершить задание?' })
    })
    if (!accepted) {
      reset()
      return null
    }
    return { ...choices }
  }

  async function finish(job, { beforeFinish, markCompleted, refresh, isCurrent, handleReadOnlyConflict }) {
    const { id } = job
    const current = () => scope.active && (!isCurrent || isCurrent(id))
    let choices
    let result
    try {
      choices = await request(job, current)
      if (!choices || !current()) return
      if (beforeFinish && (!await beforeFinish(current) || !current())) return
      result = await store.finish(id, choices)
    } catch (error) {
      if (!current()) {
        reportError(error, { context: 'Finishing a previous scan job' })
      } else if (handleReadOnlyConflict?.(error)) {
        return
      } else if (error.status === 403 || error.message?.includes('403')) {
        alerts.error('Нет прав для завершения сканирования')
      } else if (error.status === 404 || error.message?.includes('404')) {
        alerts.error('Задание на сканирование не найдено')
      } else if (choices?.verifyRedZone && (!error.status || error.status >= 500)) {
        reportError(error, { context: 'Unknown sort completion result' })
        alerts.warning('Не удалось подтвердить завершение сортировки. Проверьте список заданий.')
      } else {
        alerts.error(error, { fallback: 'Ошибка при завершении сканирования' })
      }
      return
    }

    if (!current()) return
    reset()
    markCompleted()
    if (choices.verifyRedZone && result?.outcome === 'started' &&
        Number.isInteger(result.lookupJobId) && result.lookupJobId > 0) {
      try {
        const failure = await router.push(scanjobMonitorLocation(result.lookupJobId, scanjobMonitorMode.Lookup))
        if (failure) throw failure
      } catch (error) {
        reportError(error, { context: 'Opening red zone lookup' })
        if (current()) alerts.error(`Задание №${result.lookupJobId} запущено, но открыть его не удалось`)
      }
      return
    }

    let message = ''
    if (choices.verifyRedZone) {
      if (result?.outcome === 'empty') message = 'Сортировка завершена. Нет изъятий для проверки.'
      else if (result?.outcome === 'unavailable') message = 'Сортировка завершена. Не удалось запустить проверку изъятий.'
      else message = 'Сортировка завершена. Запуск проверки изъятий не подтверждён. Проверьте список заданий.'
    }
    try {
      await refresh(current)
    } catch (error) {
      if (message || !current()) reportError(error, { context: 'Refreshing completed scan job' })
      if (current()) alerts.error(message ? `${message} Не удалось обновить данные.` :
        'Задание завершено, но не удалось обновить данные. Обновите страницу.')
      return
    }
    if (!current() || !message) return
    if (result?.outcome === 'empty') alerts.info(message)
    else alerts.warning(message)
  }

  return { finish }
}
