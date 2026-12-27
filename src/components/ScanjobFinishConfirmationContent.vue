<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed } from 'vue'

const props = defineProps({
  options: { type: Object, required: true },
  choices: { type: Object, required: true }
})
defineEmits(['change'])

const groups = computed(() => {
  const { canMarkUnscannedAsNotFound, targetRegisterStatus, canVerifyRedZone } = props.options
  return [
    canMarkUnscannedAsNotFound && {
      field: 'markUnscannedAsNotFound', name: 'finishUnscannedParcels',
      labelId: 'finish-parcels-label', title: 'Неотсканированные посылки:',
      yes: 'Отметить как ненайденные', no: 'Не отмечать'
    },
    targetRegisterStatus && {
      field: 'updateRegisterStatus', name: 'finishRegisterStatus',
      labelId: 'finish-register-label', title: 'Статус реестра:',
      yes: `Изменить на «${targetRegisterStatus.title}»`, no: 'Не изменять'
    },
    canVerifyRedZone && {
      field: 'verifyRedZone', name: 'finishVerifyRedZone',
      labelId: 'finish-verification-label', title: 'Изъятия:',
      yes: 'Проверить', no: 'Не проверять'
    }
  ].filter(Boolean)
})
</script>

<template>
  <div v-for="group in groups" :key="group.field" class="form-group-0" role="group" :aria-labelledby="group.labelId">
    <div :id="group.labelId" class="label-0">{{ group.title }}</div>
    <div class="radio-group">
      <label v-for="value in [true, false]" :key="String(value)" class="radio-styled">
        <input type="radio" :name="group.name" :value="String(value)"
          :checked="choices[group.field] === value"
          @change="$emit('change', group.field, value)" />
        <span class="radio-mark"></span>
        {{ value ? group.yes : group.no }}
      </label>
    </div>
  </div>
</template>
