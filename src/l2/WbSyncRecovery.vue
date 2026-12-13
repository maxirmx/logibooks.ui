<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { onUnmounted, ref } from 'vue'
import router from '@/router'
import { useWbRegisterSync } from '@/composables/useWbRegisterSync.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import WbSyncDialogs from '@/l2/WbSyncDialogs.vue'

const props = defineProps({ registerId: { type: Number, required: true } })
const mounted = ref(true)
const sync = useWbRegisterSync({ router, store: useRegistersStore(), authStore: useAuthStore(), alertStore: useAlertStore(),
  register: () => null, registerId: () => props.registerId, eligible: () => false, busy: () => true,
  runningAction: ref(false), mounted })
const { state } = sync
onUnmounted(() => { mounted.value = false; sync.stop() })
</script>

<template>
  <WbSyncDialogs :state="state" @cancel="sync.cancel" @retry="sync.retry" @acknowledge="sync.acknowledgeUnknown" @close="state.detailsVisible = false" />
</template>
