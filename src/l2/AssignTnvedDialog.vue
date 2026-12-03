<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, ref, watch, onUnmounted, nextTick } from 'vue'
import ActionButton from '@/components/ActionButton.vue'
import AppDialogFrame from '@/components/AppDialogFrame.vue'
import FeacnCodeSearch from '@/components/FeacnCodeSearch.vue'
import FeacnCodeSearchByKeyword from '@/components/FeacnCodeSearchByKeyword.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import {
  APP_DIALOG_BUTTON_PROPS,
  APP_DIALOG_MAX_WIDTH,
  APP_DIALOG_SIZES
} from '@/helpers/dialog.helpers.js'
import { getFeacnInfo } from '@/helpers/feacn.info.helpers.js'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'

const props = defineProps({
  show: { type: Boolean, required: true },
  selectedIds: { type: Array, required: true }
})

const emit = defineEmits(['update:show', 'confirm', 'progress-visible'])
const alerts = useAlertStore()
const notificationId = ref(null)
let dialogScope = 0
let submittedIds = null

function clearSubmissionAlert() {
  dialogScope++
  submittedIds = null
  if (notificationId.value != null) alerts.dismiss(notificationId.value)
  notificationId.value = null
}

const inputRef = ref(null)

function handleKeydown(event) {
  if (!props.show) return

  if (event.key === 'Enter' && isTnVedValid.value) {
    event.preventDefault()
    confirm()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    close()
  }
}

const targetTnVed = ref('')
const searchActive = ref(false)
const keywordSearchActive = ref(false)

const normalizedTargetTnVed = computed(() => targetTnVed.value.trim())
const hasCorrectFormat = computed(() => /^\d{10}$/.test(normalizedTargetTnVed.value))

// FEACN code existence check state
const tnvedExists = ref(null) // null = not checked, true/false = result
const tnvedChecking = ref(false)
const tnvedLookupError = ref('')
const tnvedName = ref('')
let lookupTimeout = null
const notFoundMessage = 'Несуществующий код ТН ВЭД'

const isTnVedValid = computed(() => hasCorrectFormat.value && tnvedExists.value === true)

const validationMessage = computed(() => {
  const code = normalizedTargetTnVed.value
  if (!code) return ''
  if (!hasCorrectFormat.value) return 'Введите 10 цифр для кода ТН ВЭД'
  if (tnvedChecking.value) return 'Проверка кода ТН ВЭД...'
  if (tnvedLookupError.value) return tnvedLookupError.value
  if (tnvedExists.value === false) return notFoundMessage
  return ''
})

watch(() => props.show && tnvedChecking.value && Boolean(validationMessage.value || tnvedName.value),
  visible => emit('progress-visible', visible))

const validationMessageClass = computed(() => {
  if (tnvedName.value) return 'validation-success'
  if (tnvedChecking.value) return 'validation-info'
  if (validationMessage.value) return 'validation-error'
  return ''
})

async function lookupTnVed(code) {
  tnvedChecking.value = true
  tnvedExists.value = null
  tnvedLookupError.value = ''
  tnvedName.value = ''
  try {
    const { name: fetchedName, found } = await getFeacnInfo(code)
    // Ignore result if user has already changed the code
    if (code !== normalizedTargetTnVed.value) {
      return
    }
    tnvedExists.value = found === true
    tnvedName.value = found === true ? fetchedName : ''
  } catch (error) {
    // Ignore error if it relates to an outdated code
    if (code !== normalizedTargetTnVed.value) {
      return
    }
    tnvedExists.value = false
    tnvedLookupError.value = getErrorMessage(error, 'Не удалось проверить код ТН ВЭД')
  } finally {
    // Only clear the checking flag for the currently active code
    if (code === normalizedTargetTnVed.value) {
      tnvedChecking.value = false
    }
  }
}

watch(normalizedTargetTnVed, (code) => {
  if (lookupTimeout) {
    clearTimeout(lookupTimeout)
    lookupTimeout = null
  }
  tnvedExists.value = null
  tnvedLookupError.value = ''
  tnvedChecking.value = false
  tnvedName.value = ''

  if (hasCorrectFormat.value) {
    tnvedChecking.value = true
    lookupTimeout = setTimeout(() => lookupTnVed(code), 500)
  }
})

// Add/remove keydown event listener when dialog opens/closes
watch(
  () => props.show,
  (newValue) => {
    if (newValue) {
      document.addEventListener('keydown', handleKeydown)
      // Focus input field when dialog opens
      nextTick(() => {
        inputRef.value?.focus()
      })
    } else {
      document.removeEventListener('keydown', handleKeydown)
    }
  }
)

// Cleanup on unmount
onUnmounted(() => {
  clearSubmissionAlert()
  document.removeEventListener('keydown', handleKeydown)
  if (lookupTimeout) clearTimeout(lookupTimeout)
})

function close() {
  clearSubmissionAlert()
  emit('update:show', false)
}

function onDialogUpdate(value) {
  if (!value && !searchActive.value && !keywordSearchActive.value) {
    close()
  }
}

function resetState() {
  targetTnVed.value = ''
  searchActive.value = false
  keywordSearchActive.value = false
  tnvedExists.value = null
  tnvedChecking.value = false
  tnvedLookupError.value = ''
  tnvedName.value = ''
  if (lookupTimeout) {
    clearTimeout(lookupTimeout)
    lookupTimeout = null
  }
}

function confirm() {
  if (!isTnVedValid.value) return
  submittedIds ??= [...props.selectedIds]
  const scope = dialogScope
  const isCurrent = () => props.show && scope === dialogScope
  emit('confirm', submittedIds, normalizedTargetTnVed.value, {
    isCurrent,
    showError(error, options) {
      notificationId.value = alerts.error(error, options)
    }
  })
}

function toggleSearch() {
  const next = !searchActive.value
  searchActive.value = next
  if (next) keywordSearchActive.value = false
}

function toggleKeywordSearch() {
  const next = !keywordSearchActive.value
  keywordSearchActive.value = next
  if (next) searchActive.value = false
}

function handleSearchSelect(code) {
  targetTnVed.value = String(code ?? '').trim()
  searchActive.value = false
}

function handleKeywordSearchSelect(code) {
  targetTnVed.value = String(code ?? '').trim()
  keywordSearchActive.value = false
}

function handleRefocus() {
  nextTick(() => {
    inputRef.value?.focus()
  })
}

watch(
  () => props.show,
  (visible) => {
    if (!visible) {
      clearSubmissionAlert()
      resetState()
    }
  },
  { flush: 'sync' }
)
</script>

<template>
  <v-dialog
    :model-value="show"
    :scrim="!searchActive && !keywordSearchActive"
    :width="APP_DIALOG_SIZES.medium"
    :max-width="APP_DIALOG_MAX_WIDTH"
    content-class="assign-tnved-dialog-position"
    aria-label="Код ТН ВЭД для выбранных посылок"
    @update:model-value="onDialogUpdate"
  >
    <div class="assign-tnved-layout">
      <AppDialogFrame title="Код ТН ВЭД для выбранных посылок">
        <PageAlertRegion v-if="show" :notification-id="notificationId" />
        <div class="target-input-row">
          <input
            ref="inputRef"
            id="target-tnved"
            v-model="targetTnVed"
            type="text"
            class="input target-tnved-input"
            maxlength="10"
            placeholder="Код ТН ВЭД (10 цифр)"
            data-testid="target-tnved-input"
            autofocus
          />
          <ActionButton
            :item="selectedIds"
            :icon="searchActive ? 'fa-solid fa-arrow-up' : 'fa-solid fa-arrow-down'"
            :tooltip-text="searchActive ? 'Скрыть дерево кодов' : 'Выбрать код (дерево ТН ВЭД)'"
            class="button-o-c"
            @click="toggleSearch"
            :iconSize="'1x'"
          />
          <ActionButton
            :item="selectedIds"
            :icon="
              keywordSearchActive ? 'fa-solid fa-arrow-up-z-a' : 'fa-solid fa-arrow-down-a-z'
            "
            :tooltip-text="
              keywordSearchActive
                ? 'Скрыть подбор по ключевым словам'
                : 'Выбрать код (ключевые слова)'
            "
            class="button-o-c"
            @click="toggleKeywordSearch"
            :iconSize="'1x'"
          />
        </div>
        <div
          v-if="validationMessage || tnvedName"
          :class="validationMessageClass"
          data-testid="target-tnved-message"
        >
          <v-progress-circular
            v-if="tnvedChecking"
            indeterminate
            :size="14"
            :width="2"
            class="mr-1"
          />
          {{ tnvedName || validationMessage }}
        </div>

        <template #actions>
          <v-btn v-bind="APP_DIALOG_BUTTON_PROPS.secondary" @click="close">Отменить</v-btn>
          <v-btn
            v-bind="APP_DIALOG_BUTTON_PROPS.primary"
            :disabled="!isTnVedValid"
            @click="confirm"
          >
            Применить
          </v-btn>
        </template>
      </AppDialogFrame>

      <div
        v-if="show && searchActive"
        class="main-window-overlay"
        data-testid="assign-tnved-feacn-search-overlay"
      >
        <FeacnCodeSearch @select="handleSearchSelect" @refocus="handleRefocus" />
      </div>

      <div
        v-if="show && keywordSearchActive"
        class="main-window-overlay"
        data-testid="assign-tnved-feacn-keyword-overlay"
      >
        <FeacnCodeSearchByKeyword
          v-model="keywordSearchActive"
          @select="handleKeywordSearchSelect"
          @refocus="handleRefocus"
        />
      </div>
    </div>
  </v-dialog>
</template>

<style scoped>
.assign-tnved-layout {
  position: relative;
  overflow: visible;
  width: 100%;
}

.target-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.target-tnved-input {
  flex: 1;
}

.validation-error {
  margin-top: 8px;
  color: #b00020;
  font-size: 1em;
}

.validation-info {
  margin-top: 8px;
  color: #616161;
  font-size: 1em;
}

.validation-success {
  margin-top: 8px;
  color: #1b5e20;
  font-size: 1em;
}

.main-window-overlay {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 2200;
  width: min(1400px, 60vw);
  max-width: calc(98vw - 2vw);
  max-height: calc(90vh - 10vh - 140px);
  overflow: auto;
}
</style>

<style>
.assign-tnved-dialog-position {
  position: absolute !important;
  top: 10vh !important;
  left: 2vw !important;
  width: min(560px, calc(100vw - 32px)) !important;
  min-width: 0 !important;
  overflow: visible !important;
}
</style>
