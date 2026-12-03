<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { mdiMagnify } from '@mdi/js'
import ActionButton from '@/components/ActionButton.vue'
import CustomsDecisionsTable from '@/components/CustomsDecisionsTable.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useCustomsDecisionHeaders, useCustomsDecisionOps } from '@/composables/useCustomsDecisionList.js'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'
import { buildCustomsReportDecisionsLocation } from '@/helpers/customs.navigation.helpers.js'
import { reportError } from '@/helpers/error.helpers.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { getCurrentInternalRoute, normalizeInternalReturnUrl } from '@/helpers/parcel.navigation.helpers.js'
import router from '@/router'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useCustomsReportsStore } from '@/stores/customs.reports.store.js'

const props = defineProps({
  reportId: { type: Number, required: true },
  masterInvoice: { type: String, default: '' },
  decisionId: { type: Number, default: null },
  returnUrl: { type: String, default: null }
})

const customsReportsStore = useCustomsReportsStore()
const { decisions, decisionsLoading, decisionsTotalCount, decisionsColumns, decisionsCustomsProcedure } = storeToRefs(customsReportsStore)
const alertStore = useAlertStore()
const authStore = useAuthStore()
const componentScope = getCurrentScope()
const search = toRef(authStore, 'customsdecisions_search')
const page = toRef(authStore, 'customsdecisions_page')
const itemsPerPage = toRef(authStore, 'customsdecisions_per_page')
const sortBy = toRef(authStore, 'customsdecisions_sort_by')
const localSearch = ref(search.value || '')
const reportChangePending = ref(false)
const selectedDecisionId = ref(null)
const pendingDecisionId = ref(null)
const locatingDecision = computed(() => pendingDecisionId.value != null)
const tablePage = computed({
  get: () => locatingDecision.value ? 1 : page.value,
  set: value => { if (!locatingDecision.value) page.value = value }
})
let appliedFollowPage = null
const { accountVersion, scope, isMounted, loadDecisionOps } = useCustomsDecisionOps(
  [toRef(props, 'reportId'), toRef(props, 'decisionId')], () => { reportChangePending.value = true }
)
const loading = computed(() => reportChangePending.value || decisionsLoading.value)
const DEFAULT_SORT = { key: 'rowNumber', order: 'asc' }
const HIDDEN_COLUMN_KEYS = new Set(['processingResult', 'source'])
const availableHeaders = useCustomsDecisionHeaders(decisionsColumns, sortBy, DEFAULT_SORT)
const headers = computed(() => availableHeaders.value.filter(header => !HIDDEN_COLUMN_KEYS.has(header.key)))
let stopBackNavigation = null

watch(() => sortBy.value[0]?.key, (key) => {
  if (HIDDEN_COLUMN_KEYS.has(key)) sortBy.value = [{ ...DEFAULT_SORT }]
}, { immediate: true, flush: 'sync' })

const headingText = computed(() => {
  const label = props.masterInvoice || `№${props.reportId}`
  const procedure = String(decisionsCustomsProcedure.value ?? '').trim().replace(/^([А-ЯЁ]{2})\s+(\d+)$/u, '$1$2')
  return procedure
    ? `Отчёт о выпуске — ${label} по процедуре ${procedure}`
    : `Отчёт о выпуске — ${label}`
})

watch([() => props.reportId, () => props.decisionId], ([, decisionId]) => {
  customsReportsStore.resetDecisions()
  selectedDecisionId.value = null
  pendingDecisionId.value = decisionId
  if (decisionId != null) {
    search.value = ''
    localSearch.value = ''
  }
}, { immediate: true, flush: 'sync' })

function updateSearch(value) {
  if (value === localSearch.value) return
  if (locatingDecision.value) {
    applyPageWithoutReload(1)
    pendingDecisionId.value = null
    customsReportsStore.resetDecisions()
  }
  selectedDecisionId.value = null
  localSearch.value = value
}

function applyPageWithoutReload(nextPage) {
  if (nextPage === page.value) return
  appliedFollowPage = nextPage
  page.value = nextPage
}

async function loadDecisions() {
  const requestScope = scope.value
  const followDecisionId = pendingDecisionId.value
  reportChangePending.value = false
  void loadDecisionOps()
  try {
    if (followDecisionId == null) {
      await customsReportsStore.getDecisions(props.reportId)
      return
    }
    const requestedSort = sortBy.value[0]
    const requestedPageSize = itemsPerPage.value
    const response = await customsReportsStore.getDecisions(props.reportId, { followDecisionId })
    if (!isMounted.value || requestScope !== scope.value || followDecisionId !== pendingDecisionId.value ||
        requestedSort !== sortBy.value[0] ||
        requestedPageSize !== itemsPerPage.value) return
    const pagination = response?.pagination
    applyPageWithoutReload(pagination?.totalCount === 0 ? 1 : (pagination?.currentPage ?? 1))
    pendingDecisionId.value = null
    if (response?.items?.some(item => item.id === followDecisionId)) {
      selectedDecisionId.value = followDecisionId
    }
  } catch (error) {
    if (isMounted.value && requestScope === scope.value && followDecisionId === pendingDecisionId.value) {
      if (followDecisionId != null) applyPageWithoutReload(1)
      pendingDecisionId.value = null
      alertStore.error(error, { fallback: 'Не удалось загрузить решения о выпуске' })
    } else {
      reportError(error, { context: 'customs decisions after their scope changed' })
    }
  }
}

const { triggerLoad, stop: stopFilterSync } = useDebouncedFilterSync({
  filters: [{ local: localSearch, store: search }],
  loadFn: loadDecisions,
  isComponentMounted: isMounted,
  debounceMs: 300
})
watch([page, itemsPerPage, sortBy, () => props.reportId, () => props.decisionId, accountVersion], (current, previous) => {
  const onlyAppliedPage = current[0] === appliedFollowPage && current.slice(1).every((value, index) => value === previous[index + 1])
  appliedFollowPage = null
  if (!onlyAppliedPage) triggerLoad()
})

onBeforeUnmount(() => {
  stopBackNavigation?.()
  customsReportsStore.resetDecisions()
  stopFilterSync()
})

function getParcelReturnUrl() {
  if (props.decisionId == null || decisions.value.some(item => item.id === selectedDecisionId.value)) {
    return getCurrentInternalRoute(router)
  }
  return router.resolve(buildCustomsReportDecisionsLocation(props.reportId, {
    masterInvoice: props.masterInvoice,
    returnUrl: props.returnUrl
  })).fullPath
}

function closeReport() {
  const reportsPath = '/customs-reports'
  const returnUrl = normalizeInternalReturnUrl(props.returnUrl)
  const fallback = returnUrl ? 'Не удалось вернуться к решениям реестра' : 'Не удалось открыть список отчётов'
  const previous = router.options.history.state.back
  const returnsToPrevious = typeof previous === 'string' &&
    (returnUrl ? previous === returnUrl : previous.split(/[?#]/, 1)[0] === reportsPath)
  if (returnsToPrevious) {
    if (stopBackNavigation) return

    const fromPath = router.currentRoute.value.fullPath
    const toPath = router.resolve(previous).fullPath
    const stopError = router.onError((error, to, from) => {
      if (from.fullPath !== fromPath || (to.redirectedFrom ?? to).fullPath !== toPath) return
      stopBackNavigation()
      alertStore.error(error, { fallback })
    })
    const stopAfterEach = router.afterEach((_to, from) => {
      if (from.fullPath === fromPath) stopBackNavigation()
    })

    // History traversal returns void. Vue Router reports asynchronous errors via onError.
    stopBackNavigation = () => {
      stopError()
      stopAfterEach()
      stopBackNavigation = null
    }

    return runWithAlert(() => {
      try {
        router.back()
      } catch (error) {
        stopBackNavigation?.()
        throw error
      }
    }, { fallback, scope: componentScope })
  }

  return runWithAlert(() => router.replace(returnUrl ?? reportsPath), {
    fallback,
    scope: componentScope
  })
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions">
      <h1 class="primary-heading">{{ headingText }}</h1>
      <div class="header-actions-bar">
        <div v-if="loading" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group">
          <ActionButton
            :item="null"
            icon="fa-solid fa-xmark"
            icon-size="2x"
            tooltip-text="Закрыть"
            aria-label="Закрыть"
            data-testid="customs-report-close"
            @click="closeReport"
          />
        </div>
      </div>
    </div>
    <hr class="hr" />
    <PageAlertRegion />

    <div class="list-filters">
      <v-text-field
        :model-value="localSearch"
        :append-inner-icon="mdiMagnify"
        label="Поиск по решениям"
        variant="solo"
        hide-details
        :loading="loading"
        @update:model-value="updateSearch"
      />
    </div>

    <CustomsDecisionsTable
      v-model:items-per-page="itemsPerPage"
      v-model:page="tablePage"
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="decisions"
      :total-count="decisionsTotalCount"
      :items-per-page-options="itemsPerPageOptions"
      :selected-decision-id="selectedDecisionId"
      :get-parcel-return-url="getParcelReturnUrl"
      :loading="loading"
      :pagination-disabled="locatingDecision"
    />
  </div>
</template>
