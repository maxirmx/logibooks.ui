<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import DataTablePaginationFooter from '@/components/DataTablePaginationFooter.vue'
import UserDisplay from '@/components/UserDisplay.vue'
import { buildCustomsReportDecisionsLocation } from '@/helpers/customs.navigation.helpers.js'
import { formatDateTime } from '@/helpers/date.formatters.js'
import { reportError } from '@/helpers/error.helpers.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { computed, getCurrentScope, onUnmounted, ref, toRef, watch } from 'vue'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import TruncateTooltipCell from '@/components/TruncateTooltipCell.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import { storeToRefs } from 'pinia'
import { SupersededReportsRequestError, useCustomsReportsStore } from '@/stores/customs.reports.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import ActionDialog from '@/l2/ActionDialog.vue'
import ActionButton from '@/components/ActionButton.vue'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { dispatchDecReportUploadedEvent } from '@/helpers/dec.report.events.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { mdiMagnify } from '@mdi/js'
import router from '@/router'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'

const customsReportsStore = useCustomsReportsStore()
const alertStore = useAlertStore()
const componentScope = getCurrentScope()
const authStore = useAuthStore()

const { accountVersion, reports, loading, reportsTotalCount } = storeToRefs(customsReportsStore)
const fileInput = ref(null)
const activeAction = ref(null)
const runningAction = computed(() => activeAction.value !== null)
const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()
const confirm = useAppConfirm()
const uploadcustomsreports_page = toRef(authStore, 'uploadcustomsreports_page')
const uploadcustomsreports_per_page = toRef(authStore, 'uploadcustomsreports_per_page')
const uploadcustomsreports_sort_by = toRef(authStore, 'uploadcustomsreports_sort_by')
const uploadcustomsreports_search = toRef(authStore, 'uploadcustomsreports_search')
const localSearch = ref(uploadcustomsreports_search.value || '')
const isComponentMounted = ref(true)

async function loadReports() {
  const version = accountVersion.value
  try {
    await customsReportsStore.getReports()
    return true
  } catch (error) {
    if (isComponentMounted.value && version === accountVersion.value && !(error instanceof SupersededReportsRequestError)) {
      alertStore.error(error, { fallback: 'Не удалось загрузить отчёты' })
    } else {
      reportError(error instanceof SupersededReportsRequestError ? error.cause : error, {
        context: 'customs report list after its scope changed'
      })
    }
    return false
  }
}

let refreshPending = false
const { triggerLoad, cancelPendingLoad, stop: stopFilterSync } = useDebouncedFilterSync({
  filters: [{ local: localSearch, store: uploadcustomsreports_search }],
  loadFn: () => {
    if (runningAction.value) {
      refreshPending = true
      return
    }
    return loadReports()
  },
  isComponentMounted,
  debounceMs: 300
})

const watcherStop = watch(
  [accountVersion, uploadcustomsreports_page, uploadcustomsreports_per_page, uploadcustomsreports_sort_by],
  () => {
    triggerLoad()
  },
  { immediate: false }
)

function resetAction() {
  activeAction.value = null
  refreshPending = false
  cancelPendingLoad()
  hideActionDialog()
}

watch(accountVersion, resetAction, { flush: 'sync' })

onUnmounted(() => {
  isComponentMounted.value = false
  resetAction()
  stopFilterSync()
  if (watcherStop) {
    watcherStop()
  }
})

function startAction() {
  const version = accountVersion.value
  const token = Symbol()
  activeAction.value = token
  return () => isComponentMounted.value && activeAction.value === token && accountVersion.value === version
}

async function refreshAfterAction() {
  cancelPendingLoad()
  refreshPending = false
  return loadReports()
}

function finishAction(ownsAction) {
  if (!ownsAction()) return
  activeAction.value = null
  hideActionDialog()
  if (refreshPending) {
    refreshPending = false
    triggerLoad()
  }
}

function openReportUploadDialog() {
  if (!runningAction.value) fileInput.value?.click()
}

async function onReportFileSelected(event) {
  const input = event?.target
  const file = input?.files?.[0]

  if (!file) return
  input.value = ''
  if (runningAction.value) return

  const ownsAction = startAction()
  let warnings = 0
  try {
    showActionDialog('upload-report')
    const report = await customsReportsStore.upload(file)
    if (!ownsAction()) return
    dispatchDecReportUploadedEvent({ fileName: file.name })
    if (await refreshAfterAction()) warnings = reportWarningCount(report)
  } catch (error) {
    if (ownsAction()) alertStore.error(error, { fallback: 'Не удалось загрузить отчёт' })
    else reportError(error, { context: 'customs report upload after its scope changed' })
  } finally {
    const showWarnings = ownsAction() && warnings > 0
    finishAction(ownsAction)
    if (showWarnings) alertStore.warning(`Предупреждений при загрузке отчёта — ${warnings}.`)
  }
}

const baseHeaders = [
  { title: '№', key: 'id', align: 'center', width: '70px' },
  { title: 'Имя файла', key: 'fileName', align: 'center', class: 'col-text' },
  { title: 'Результат загрузки', key: 'result', align: 'center' },
  { title: 'Процедура', key: 'customsProcedure', align: 'center' },
  { title: 'Мастер накладная', key: 'masterInvoice', align: 'center', class: 'col-text' },
  { title: 'Всего записей', key: 'processedRows', align: 'center' },
  { title: 'Выпущено всего', key: 'releasedParcels', align: 'center' },
  { title: 'Выпущено с уплатой', key: 'releasedWithDutyParcels', align: 'center' },
  { title: 'Запрет выпуска', key: 'heldParcels', align: 'center' },
  { title: 'Обновлено ТН ВЭД', key: 'updatedTnVedParcels', align: 'center' },
  { title: 'Ошибочных записей', key: 'errorCount', align: 'center' },
  { title: 'Предупреждений', key: 'warningCount', align: 'center', sortable: false },
  { title: 'Ошибка', key: 'errMsg', align: 'center', class: 'col-text' },
  { title: 'Дата и время', key: 'uploadedAt', sortable: true },
  { title: 'Пользователь', key: 'uploadedByUserName', sortable: false }
]

const headers = computed(() => {
  const list = [...baseHeaders]
  if (authStore.isSrLogistPlus) {
    list.unshift({ title: '', align: 'center', key: 'actions', sortable: false, width: '10%' })
  }
  return list
})

// Labels for error breakdown tooltip
const errorLabels = {
  emptyRows: 'Пустых строк в отчёте',
  errorInvalidTnVedRecords: 'Несуществующих ТН ВЭД',
  errorDecisionRecords: 'Нераспознанных решений таможенного органа',
  errorProcedureMismatchRecords: 'Несовпадений таможенной процедуры с реестром',
  errorParcelResolutionRecords: 'Ненайденных или неоднозначно определённых посылок',
  errorRegisterReadOnlyRecords: 'Посылок из реестров с запретом изменений',
  errorDecResolutionRecords: 'Решений с несовместимым или неоднозначным ДТЭГ/ПТДЭГ',
  errorAlreadyProcessedParcels: 'Посылок с установленным полем ДТЭГ/ПТДЭГ'
}

const warningLabels = {
  dTagOrDecisionDateWarningCount: 'Некорректный ДТЭГ/ПТДЭГ или отсутствует дата решения',
  earlierDecisionWarningCount: 'Более ранние решения'
}

function reportWarningCount(report) {
  return (report?.dTagOrDecisionDateWarningCount ?? 0) + (report?.earlierDecisionWarningCount ?? 0)
}

function issueBreakdown(report, labels) {
  return Object.entries(labels)
    .filter(([key]) => report[key] > 0)
    .map(([key, label]) => ({ key, label, count: report[key] }))
}

const tableItems = computed(() =>
  (reports.value || []).map((report) => {
    const errorCount =
      (report.emptyRows || 0) +
      (report.errorInvalidTnVedRecords || 0) +
      (report.errorDecisionRecords || 0) +
      (report.errorProcedureMismatchRecords || 0) +
      (report.errorParcelResolutionRecords || 0) +
      (report.errorRegisterReadOnlyRecords || 0) +
      (report.errorDecResolutionRecords || 0) +
      (report.errorAlreadyProcessedParcels || 0)

    return {
      ...report,
      result: report.success ? 'Успешно' : 'Не успешно',
      errorCount,
      warningCount: reportWarningCount(report),
      errorsBreakdown: issueBreakdown(report, errorLabels),
      warningsBreakdown: issueBreakdown(report, warningLabels)
    }
  })
)

function canDeleteReport(report) {
  return authStore.isShiftLeadPlus && report?.deletionBlockedByReadOnlyRegister === false
}

function deleteReportTooltip(report) {
  if (report.deletionBlockedByReadOnlyRegister === true) return 'Отчёт связан с реестром, закрытым для изменений'
  if (report.deletionBlockedByReadOnlyRegister !== false) return 'Возможность удаления отчёта неизвестна'
  return 'Удалить информацию об отчёте'
}

async function handleDeleteReport(report) {
  if (!report?.id || runningAction.value || !canDeleteReport(report)) return

  const ownsAction = startAction()
  try {
    const content = `Удалить отчёт «${report.fileName || report.id}»? ` +
      'Связь посылки с ДТЭГ/ПТДЭГ может быть восстановлена по предыдущему решению или очищена.'
    const confirmed = await confirm({
      title: 'Подтверждение',
      confirmationText: 'Удалить',
      cancellationText: 'Не удалять',
      content
    })

    if (!confirmed || !ownsAction() || !canDeleteReport(reports.value.find(item => item.id === report.id))) return

    showActionDialog('delete-report')
    await customsReportsStore.remove(report.id)
    if (ownsAction()) await refreshAfterAction()
  } catch (error) {
    if (ownsAction()) alertStore.error(error, { fallback: 'Не удалось удалить отчёт' })
    else reportError(error, { context: 'customs report deletion after its scope changed' })
  } finally {
    finishAction(ownsAction)
  }
}

function viewDecisions(report) {
  return runWithAlert(() => router.push(buildCustomsReportDecisionsLocation(report.id, { masterInvoice: report.masterInvoice })), {
    fallback: 'Не удалось открыть решения о выпуске',
    scope: componentScope
  })
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions">
      <h1 class="primary-heading">Отчеты о выпуске</h1>
      <div class="header-actions-bar">
        <div v-if="loading && !actionDialogState.show" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group">
          <ActionButton
            tooltip-text="Загрузить отчёт"
            iconSize="2x"
            icon="fa-solid fa-file-import"
            :item="null"
            :disabled="loading || runningAction"
            data-testid="reports-upload-header-button"
            @click="openReportUploadDialog"
          >
            Загрузить
          </ActionButton>
        </div>
        <input
          type="file"
          ref="fileInput"
          accept=".xls,.xlsx,.xlsm,.zip,.rar"
          data-testid="reports-upload-input"
          style="display: none"
          @change="onReportFileSelected"
        />
      </div>
    </div>
    <hr class="hr" />

    <PageAlertRegion />

    <div class="list-filters">
      <v-text-field
        v-model="localSearch"
        :append-inner-icon="mdiMagnify"
        label="Поиск по номеру мастер накладной"
        variant="solo"
        hide-details
        :loading="loading"
        :disabled="runningAction"
      />
    </div>

    <v-card class="table-card">
      <v-data-table-server
        v-model:items-per-page="uploadcustomsreports_per_page"
        v-model:page="uploadcustomsreports_page"
        v-model:sort-by="uploadcustomsreports_sort_by"
        :headers="headers"
        :items="tableItems"
        :items-length="reportsTotalCount"
        :loading="loading"
        density="compact"
        class="elevation-1 interlaced-table"
        item-value="id"
        fixed-header
      >
        <template #bottom>
          <DataTablePaginationFooter :items-per-page-options="itemsPerPageOptions" />
        </template>
        <!-- Row-level slot to avoid dotted slot names -->
        <template #item="{ item, columns }">
          <tr>
            <td
              v-for="col in columns"
              :key="col.key"
              :class="[
                col.class,
                col.align === 'center'
                  ? 'text-center'
                  : col.align === 'end'
                  ? 'text-right'
                  : 'text-start'
              ]"
              :data-column-key="col.key"
            >
              <!-- File / text columns with conditional truncation tooltip -->
              <template v-if="['fileName', 'masterInvoice', 'errMsg'].includes(col.key)">
                <ClickableCell
                  :item="item"
                  cell-class="truncated-cell clickable-cell"
                  @click="() => viewDecisions(item)"
                >
                  <template #default>
                    <TruncateTooltipCell :text="item[col.key]" />
                  </template>
                </ClickableCell>
              </template>

              <!-- ID column - clickable cell to view rows -->
              <template v-else-if="col.key === 'id'">
                <ClickableCell
                  :item="item"
                  :display-value="item.id"
                  cell-class="truncated-cell clickable-cell"
                  :data-testid="'report-id-link-' + item.id"
                  @click="() => viewDecisions(item)"
                />
              </template>

              <template v-else-if="col.key === 'errorCount' || col.key === 'warningCount'">
                <v-tooltip v-if="item[col.key]" location="top" open-delay="150">
                  <template #activator="{ props }">
                    <ClickableCell
                      v-bind="props"
                      :item="item"
                      cell-class="truncated-cell clickable-cell"
                      @click="() => viewDecisions(item)"
                    >
                      <template #default>
                        {{ item[col.key] }}
                      </template>
                    </ClickableCell>
                  </template>
                  <div>
                    <div v-for="e in col.key === 'errorCount' ? item.errorsBreakdown : item.warningsBreakdown" :key="e.key">
                      {{ e.label }} — {{ e.count }}
                    </div>
                  </div>
                </v-tooltip>
                <span v-else>0</span>
              </template>

              <!-- Actions column -->
              <template v-else-if="col.key === 'actions'">
                <div class="actions-container">
                  <ActionButton
                    :item="item"
                    icon="fa-solid fa-list"
                    tooltip-text="Подробная информация"
                    @click="viewDecisions(item)"
                    :disabled="loading || runningAction"
                  />
                  <ActionButton
                    v-if="authStore.isShiftLeadPlus"
                    :item="item"
                    icon="fa-solid fa-trash-can"
                    :tooltip-text="deleteReportTooltip(item)"
                    data-testid="reports-delete-button"
                    :disabled="loading || runningAction || !canDeleteReport(item)"
                    @click="handleDeleteReport(item)"
                  />
                </div>
              </template>

              <!-- Fallback for all other columns - make clickable -->
              <template v-else>
                <ClickableCell
                  :item="item"
                  cell-class="truncated-cell clickable-cell"
                  @click="() => viewDecisions(item)"
                >
                  <template #default>
                    <UserDisplay
                      v-if="col.key === 'uploadedByUserName'"
                      :name="item.uploadedByUserName"
                      :email="item.uploadedByUserEmail"
                    />
                    <template v-else-if="col.key === 'uploadedAt'">
                      {{ formatDateTime(item.uploadedAt) }}
                    </template>
                    <template v-else>{{ item[col.key] }}</template>
                  </template>
                </ClickableCell>
              </template>
            </td>
          </tr>
        </template>
      </v-data-table-server>
    </v-card>
    <ActionDialog :action-dialog="actionDialogState" />
  </div>
</template>

<style scoped>
@import '@/assets/styles/scrollable-table.css';

/* Minimal width for truncation columns */
.col-text {
  min-width: 140px;
}
</style>
