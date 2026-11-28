<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { computed } from 'vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { fa0, fa1, fa2, fa3, fa4, fa5, fa6, fa7, fa8, fa9, faSkullCrossbones } from '@fortawesome/free-solid-svg-icons'
import { isDangerousGoodsVisible } from '@/helpers/parcel.dangerous.goods.helpers.js'

const props = defineProps({
  dangerousGoods: { type: Boolean, default: false },
  theOtherCountryCode: { type: [Number, String], default: null },
  splitTargetPosition: { type: Number, default: null }
})

const splitIcons = [fa0, fa1, fa2, fa3, fa4, fa5, fa6, fa7, fa8, fa9]

const badge = computed(() => {
  if (props.dangerousGoods && isDangerousGoodsVisible(props.theOtherCountryCode)) {
    return { icon: faSkullCrossbones, label: 'Опасный груз' }
  }

  const position = props.splitTargetPosition
  if (position > 0) {
    return { icon: splitIcons[position] ?? fa0, label: `Реестр после разделения № ${position}` }
  }
  return null
})
</script>

<template>
  <span class="parcel-status-label">
    <v-tooltip v-if="badge" :text="badge.label" location="top">
      <template #activator="{ props: activatorProps }">
        <span v-bind="activatorProps" class="parcel-status-label__badge" role="img" :aria-label="badge.label">
          <FontAwesomeIcon :icon="badge.icon" aria-hidden="true" />
        </span>
      </template>
    </v-tooltip>
    <span class="parcel-status-label__value"><slot /></span>
  </span>
</template>

<style scoped>
.parcel-status-label {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  max-width: 100%;
  vertical-align: middle;
}

.parcel-status-label__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 1.5em;
  height: 1.5em;
  border: 2px solid currentColor;
  border-radius: 2px;
  color: #000;
  line-height: 1;
}

.parcel-status-label__value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
