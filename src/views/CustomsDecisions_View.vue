<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import CustomsDecisionsList from '@/lists/CustomsDecisions_List.vue'

const props = defineProps({
  reportId: {
    type: Number,
    required: true
  },
  masterInvoice: {
    type: String,
    default: ''
  },
  decisionId: { type: Number, default: null },
  returnUrl: { type: String, default: null }
})
</script>

<template>
  <CustomsDecisionsList :report-id="props.reportId" :master-invoice="props.masterInvoice"
    :decision-id="props.decisionId" :return-url="props.returnUrl" />
</template>
