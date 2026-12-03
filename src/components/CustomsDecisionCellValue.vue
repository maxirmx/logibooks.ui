<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

defineProps({
  item: { type: Object, required: true },
  columnKey: { type: String, required: true }
})

function joinDisplayParts(...parts) {
  return parts
    .filter(part => part !== null && part !== undefined && String(part).trim() !== '')
    .join(' ')
}
</script>

<template>
  <div v-if="columnKey === 'tnVed'" class="two-line-cell">
    <div class="primary-line">{{ item.tnVed }}</div>
    <div class="secondary-line tnved-previous-line">{{ item.prevTnVed }}</div>
  </div>
  <span v-else-if="columnKey === 'totalWeight'" class="nowrap-cell">
    {{ joinDisplayParts(item.totalWeight, item.weightUnit) }}
  </span>
  <span v-else-if="columnKey === 'totalCost'" class="nowrap-cell">
    {{ joinDisplayParts(item.totalCost, item.currency) }}
  </span>
  <template v-else>{{ item[columnKey] }}</template>
</template>

<style scoped>
.two-line-cell {
  display: flex;
  flex-direction: column;
}
.primary-line {
  font-weight: 400;
}
.tnved-previous-line {
  color: #2a2c2d;
  font-size: 0.85em;
  min-height: 1em;
}
.nowrap-cell {
  white-space: nowrap;
}
</style>
