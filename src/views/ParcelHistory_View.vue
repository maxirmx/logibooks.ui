<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import ParcelHistoryList from '@/lists/ParcelHistory_List.vue'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

defineProps({
  parcelId: { type: Number, required: true },
  parcelNumber: { type: String, default: null },
  registerId: { type: Number, required: true },
  mode: { type: String, default: OP_MODE_PAPERWORK },
  returnUrl: { type: String, default: null },
  boxId: { type: Number, default: null }
})
</script>

<template>
  <ParcelHistoryList
    :parcel-id="parcelId"
    :parcel-number="parcelNumber"
    :register-id="registerId"
    :mode="mode"
    :return-url="returnUrl"
    :box-id="boxId"
  />
</template>
