<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import ActionDialog from '@/l2/ActionDialog.vue'
import AppDialogFrame from '@/components/AppDialogFrame.vue'
import { APP_DIALOG_BUTTON_PROPS, APP_DIALOG_MAX_WIDTH, APP_DIALOG_SIZES } from '@/helpers/dialog.helpers.js'
import { wbSyncIssueText } from '@/helpers/wb.sync.helpers.js'

defineProps({ state: { type: Object, required: true } })
const emit = defineEmits(['cancel', 'retry', 'acknowledge', 'close'])
</script>

<template>
  <ActionDialog v-if="state.progress" :action-dialog="state.progress" cancellable :cancel-disabled="!state.canCancel"
    :cancelling="state.cancelling" @cancel="emit('cancel')" />
  <div v-if="['recovery', 'unknown'].includes(state.phase)" class="header-actions-bar">
    <v-btn v-if="state.phase === 'recovery'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="wb-sync-retry" @click="emit('retry')">Проверить результат синхронизации РВБ</v-btn>
    <v-btn v-else v-bind="APP_DIALOG_BUTTON_PROPS.destructive" data-testid="wb-sync-acknowledge" @click="emit('acknowledge')">Разрешить новый запуск</v-btn>
  </div>
  <v-dialog :model-value="state.detailsVisible" :width="APP_DIALOG_SIZES.workflow" :max-width="APP_DIALOG_MAX_WIDTH"
    @update:model-value="value => { if (!value) emit('close') }">
    <AppDialogFrame title="Результаты синхронизации РВБ">
      <div class="table-card app-table-card"><div class="app-table-scroll">
        <table class="app-table interlaced-table" data-testid="wb-sync-issues">
          <thead><tr><th>Посылка</th><th>Трек-номер</th><th>Результат</th></tr></thead>
          <tbody><tr v-for="(issue, index) in state.issues" :key="index">
            <td>{{ issue.parcelNumber || issue.parcelId }}</td><td>{{ issue.trackingNumber || '-' }}</td><td>{{ wbSyncIssueText(issue) }}</td>
          </tr></tbody>
        </table>
      </div></div>
      <template #actions><v-btn v-bind="APP_DIALOG_BUTTON_PROPS.primary" @click="emit('close')">Закрыть</v-btn></template>
    </AppDialogFrame>
  </v-dialog>
</template>
