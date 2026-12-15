<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { computed, getCurrentScope, ref } from 'vue'
import ActionButton from '@/components/ActionButton.vue'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import { reportError } from '@/helpers/error.helpers.js'
import router from '@/router'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useScanjobsStore } from '@/stores/scanjobs.store.js'

const props = defineProps({
  jobId: { type: Number, required: true },
  job: Object,
  remaining: Number,
  disabled: Boolean,
  beforeRestart: Function,
  destination: { type: Function, required: true }
})
const emit = defineEmits(['busy', 'exhausted', 'completed', 'read-only'])
const auth = useAuthStore()
const store = useScanjobsStore()
const alerts = useAlertStore()
const confirm = useAppConfirm()
const scope = getCurrentScope()
const busy = ref(false)
const visible = computed(() => auth.isWhManagerPlus && props.job?.operation === 30)
const eligible = computed(() => visible.value && [15, 18].includes(props.job.status) &&
  [10, 30].includes(props.job.type) && !props.job.readOnly && props.remaining > 0)

async function restart() {
  if (busy.value || props.disabled || !eligible.value) return
  const id = props.jobId
  const current = () => scope.active && id === props.jobId
  busy.value = true
  emit('busy', true)
  let newId
  try {
    const accepted = await confirm({
      title: 'Перезапуск задания на сканирование',
      content: 'Текущее задание будет завершено без изменения статуса реестра. Для ненайденных посылок будет создано и запущено новое задание. Продолжить?',
      confirmationText: 'Перезапустить',
      cancellationText: 'Отмена'
    })
    if (!accepted || !current() || !eligible.value) return
    if (props.beforeRestart && !await props.beforeRestart()) return
    if (!current()) return
    newId = await store.restart(id)
    if (!current()) return
    emit('completed')
    const failure = await router.replace(props.destination(newId))
    if (failure) throw failure
  } catch (error) {
    if (!current()) {
      reportError(error, { context: 'Restart on a previous scan job page' })
    } else if (newId) {
      reportError(error, { context: 'Opening replacement scan job' })
      alerts.error(`Задание №${newId} запущено, но открыть его не удалось`)
    } else {
      if (error?.data?.code === 'ScanJobNoRemainingTargets') emit('exhausted')
      else if (error?.data?.code === 'RegisterReadOnly') emit('read-only')
      else reportError(error, { context: 'Restarting scan job' })
      alerts.error(error, { fallback: 'Не удалось перезапустить задание на сканирование' })
    }
  } finally {
    busy.value = false
    if (scope.active) emit('busy', false)
  }
}
</script>

<template>
  <ActionButton
    v-if="visible"
    :item="jobId"
    icon="fa-solid fa-arrow-rotate-left"
    icon-size="2x"
    tooltip-text="Перезапуск"
    aria-label="Перезапуск"
    data-testid="scanjob-restart-action"
    :disabled="disabled || busy || !eligible"
    @click="restart"
  />
</template>
