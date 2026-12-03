// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, shallowRef, watch } from 'vue'
import { getCustomsChargeHeaders, isCustomsChargeSort } from '@/helpers/customs.charges.helpers.js'

const DEFAULT_SORT = [{ key: 'id', order: 'asc' }]

export function useParcelCustomsChargeSort({ registerId, register, preference, pageAvailability, warehouse = false }) {
  const confirmedRegister = shallowRef(null)
  watch([registerId, register], ([id, current], [previousId]) => {
    if (id !== previousId) confirmedRegister.value = null
    // The register store temporarily publishes a loading placeholder during live refreshes.
    if (current?.id === id) confirmedRegister.value = current
  }, { immediate: true, flush: 'sync' })

  const availableSorts = computed(() => {
    const page = pageAvailability()
    // The accepted page supplies availability from the same saved snapshot as its rows.
    return page?.registerId === registerId() && page.warehouse === warehouse ? page.sorts : null
  })
  const chargeHeaders = computed(() => getCustomsChargeHeaders(confirmedRegister.value, availableSorts.value))
  const sortBy = computed({
    get() {
      const selected = preference.value?.[0]
      if (!isCustomsChargeSort(selected?.key)) return preference.value

      if ((availableSorts.value || confirmedRegister.value) &&
          !chargeHeaders.value.some((header) => header.key === selected.key)) {
        return DEFAULT_SORT
      }

      return preference.value
    },
    set(value) {
      preference.value = value
    }
  })

  return { chargeHeaders, sortBy }
}
