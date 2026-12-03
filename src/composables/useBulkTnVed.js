// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { reportError } from '@/helpers/error.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'

export function useBulkTnVed({ scope, isComponentMounted, runningAction, loadParcels, onSaved, refreshDetail }) {
  const alerts = useAlertStore()
  const parcels = useParcelsStore()
  const registers = useRegistersStore()

  return async function assignTnVed(ids, tnVed, submission) {
    if (registers.item?.readOnly === true || runningAction.value) return
    const origin = scope()
    const [accountId, registerId] = origin
    const ownsRegister = () => {
      const [currentAccount, currentRegister] = scope()
      return isComponentMounted.value && accountId === currentAccount && registerId === currentRegister
    }
    const isCurrent = () => {
      const current = scope()
      return isComponentMounted.value && origin.every((value, index) => value === current[index])
    }

    runningAction.value = true
    let saved = false
    try {
      let result
      try {
        result = await parcels.bulkAssignTnved(ids, tnVed)
      } catch (error) {
        if (ownsRegister()) {
          const status = error?.status ?? error?.response?.status
          try {
            if (status === 409) await registers.getById(registerId)
            // A failed response can follow an already committed batch.
            if (!status || status >= 500) await registers.refreshDerived(registerId, { afterMutation: true })
          } catch (refreshError) {
            reportError(refreshError, { context: 'Refresh register after bulk TN VED assignment failed' })
          }
        }
        throw error
      }

      if (!ownsRegister()) return
      saved = true
      if (isCurrent() && (!submission || submission.isCurrent())) {
        if (result?.skippedReadOnlyCount > 0) {
          alerts.success(
            `ТН ВЭД обновлен для ${result.updatedCount || 0} посылок. ` +
              `Пропущено из-за запрета изменений: ${result.skippedReadOnlyCount}`
          )
        }
        onSaved()
      }
      await registers.getById(registerId)
      if (ownsRegister() && await loadParcels() && ownsRegister()) await refreshDetail?.(registerId)
    } catch (error) {
      if (isCurrent() && (saved || !submission || submission.isCurrent())) {
        const notify = !saved && submission ? submission.showError : alerts.error
        notify(error, {
          fallback: saved ? 'Не удалось обновить реестр после назначения кода ТН ВЭД' : 'Не удалось назначить код ТН ВЭД'
        })
      } else {
        // The current page belongs to a different register, account or list context.
        reportError(error, { context: 'Bulk TN VED assignment after scope change' })
      }
    } finally {
      runningAction.value = false
    }
  }
}
