<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed } from 'vue'
import { isReexportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import { formatPreviousDo1Number } from '@/helpers/dTagFormatControl.js'
import CustomsChargeDisplay from '@/components/CustomsChargeDisplay.vue'
import { getCustomsChargeValue } from '@/helpers/customs.charges.helpers'

const props = defineProps({
  item: { type: Object, default: null },
  customsProcedureCode: { type: [Number, String], default: null }
})

const isReexport = computed(() => isReexportCustomsProcedure(props.customsProcedureCode))
const previousDo1 = computed(() => formatPreviousDo1Number(props.item?.previousDo1Number))

function formatCharge(value) {
  if (value === null || value === undefined || value === '') {
    return '-'
  }

  const numericValue = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : Number(value)
  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : '-'
}
</script>

<template>
  <div class="form-section">
    <div class="form-row">
      <div class="form-group">
        <span class="label">ДТЭГ/ПТДЭГ:</span>
        <div class="form-control input readonly-field dtag-ellipsis" id="dtag" name="dtag" :title="item?.dTag || '-'">
          {{ item?.dTag ? item.dTag : '-' }}
        </div>
      </div>
      <div class="form-group" v-if="item?.dTagComment != null">
        <div class="form-control input readonly-field dtag-ellipsis" id="dtagComment" name="dtagComment" :title="item?.dTagComment || ''">
          {{ item?.dTagComment ? item.dTagComment : '' }}
        </div>
      </div>
      <div class="form-group" v-if="isReexport && previousDo1">
        <div class="form-control input readonly-field previous-do1" id="previousDo1Number">
          {{ previousDo1 }}
        </div>
      </div>
      <div class="form-group" v-if="!isReexport && item?.previousDTagComment != null">
        <div class="form-control input readonly-field dtag-ellipsis" id="previousDTagComment" name="previousDTagComment" :title="item?.previousDTagComment || ''">
          {{ item?.previousDTagComment ? item.previousDTagComment : '' }}
        </div>
      </div>
    </div>
    <div
      v-if="getCustomsChargeValue(item, 'customsFee') != null || getCustomsChargeValue(item, 'customsDuty') != null"
      class="form-row customs-charges-row"
    >
      <div class="form-group customs-charge-group">
        <span class="label">Сбор:</span>
        <div class="form-control input readonly-field customs-charge-field" id="customsFee" name="customsFee">
          <CustomsChargeDisplay :item="item" field="customsFee" :formatter="formatCharge" />
        </div>
      </div>
      <div class="form-group customs-charge-group">
        <span class="label">Пошлина:</span>
        <div class="form-control input readonly-field customs-charge-field" id="customsDuty" name="customsDuty">
          <CustomsChargeDisplay :item="item" field="customsDuty" :formatter="formatCharge" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dtag-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.previous-do1 {
  height: auto;
  min-height: 2.25rem;
  overflow-wrap: anywhere;
}

.customs-charge-group {
  min-width: 0;
}

.customs-charge-field {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
