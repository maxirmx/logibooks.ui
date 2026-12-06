<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { VOverlay } from 'vuetify/components'
import ActionButton from './ActionButton.vue'
import { actionButtonProps } from './actionButtonShared'

defineOptions({ inheritAttrs: false })

const menuId = `action-button-2l-menu-${Math.random().toString(36).slice(2, 10)}`
const optionColorClasses = {
  'parcel-has-issues': 'action-button-2l__menu-icon--parcel-has-issues',
  'has-issues': 'action-button-2l__menu-icon--has-issues',
  'not-checked': 'action-button-2l__menu-icon--not-checked',
  yellow: 'action-button-2l__menu-icon--yellow',
  'no-issues': 'action-button-2l__menu-icon--no-issues',
  'approved-with-excise': 'action-button-2l__menu-icon--approved-with-excise',
  'approved-with-notification': 'action-button-2l__menu-icon--approved-with-notification'
}

const props = defineProps({
  ...actionButtonProps,
  menuLocation: { type: String, default: 'bottom end' },
  options: {
    type: Array,
    required: false,
    default: () => [],
    validator(options) {
      // Accept missing/empty arrays. If provided, ensure it's an array and items have expected shape.
      if (options == null) return true
      if (!Array.isArray(options)) return false
      if (options.length === 0) return true
      const optionColors = [
        'parcel-has-issues',
        'has-issues',
        'not-checked',
        'yellow',
        'no-issues',
        'approved-with-excise',
        'approved-with-notification'
      ]
      return options.every(option =>
        option &&
        typeof option.label === 'string' &&
        typeof option.action === 'function' &&
        (option.icon === undefined || typeof option.icon === 'string') &&
        (option.color === undefined || optionColors.includes(option.color))
      )
    }
  }
})

const emit = defineEmits(['open', 'close', 'select'])

const isMenuOpen = ref(false)
const isExecuting = ref(false)
const focusedIndex = ref(-1)
const optionRefs = ref([])
const rootRef = ref(null)
const menuRef = ref(null)

const effectiveDisabled = computed(() => props.disabled || isExecuting.value)

function resetFocus() {
  focusedIndex.value = -1
  optionRefs.value = []
}

async function focusOption(index) {
  await nextTick()
  const target = optionRefs.value[index]
  if (target) {
    target.focus()
    focusedIndex.value = index
  }
}

function setOptionRef(el, index) {
  optionRefs.value[index] = el || null
}

function getOptionIconClasses(option) {
  return [
    'action-button-2l__menu-icon',
    optionColorClasses[option?.color]
  ]
}

function firstEnabledIndex() {
  return props.options.findIndex(option => !option.disabled)
}

async function openMenu() {
  if (isMenuOpen.value || effectiveDisabled.value) {
    return
  }

  isMenuOpen.value = true
  emit('open')
  const indexToFocus = firstEnabledIndex()
  if (indexToFocus !== -1) {
    await focusOption(indexToFocus)
  }
}

function closeMenu({ restoreFocus = true } = {}) {
  if (!isMenuOpen.value) {
    return
  }

  isMenuOpen.value = false
  emit('close')
  resetFocus()
  if (restoreFocus) {
    nextTick(() => {
      const buttonEl = rootRef.value?.querySelector('button')
      buttonEl?.focus()
    })
  }
}

function toggleMenu() {
  if (isMenuOpen.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

function focusNext() {
  const total = props.options.length
  if (total === 0) {
    return
  }

  let index = focusedIndex.value
  for (let i = 0; i < total; i += 1) {
    index = (index + 1) % total
    if (!props.options[index].disabled) {
      focusOption(index)
      break
    }
  }
}

function focusPrevious() {
  const total = props.options.length
  if (total === 0) {
    return
  }

  let index = focusedIndex.value
  for (let i = 0; i < total; i += 1) {
    index = (index - 1 + total) % total
    if (!props.options[index].disabled) {
      focusOption(index)
      break
    }
  }
}

async function activateOption(index) {
  const option = props.options[index]
  if (!option || option.disabled || isExecuting.value) {
    return
  }

  isExecuting.value = true
  try {
    emit('select', { option, index })
    await option.action(props.item)
  } finally {
    isExecuting.value = false
    closeMenu()
  }
}

function handleButtonClick() {
  if (effectiveDisabled.value) {
    return
  }

  toggleMenu()
}

function handleOptionClick(index) {
  return activateOption(index)
}

function handleDocumentClick(event) {
  const root = rootRef.value
  if (!root || root.contains(event.target) || menuRef.value?.contains(event.target)) {
    return
  }

  closeMenu({ restoreFocus: false })
}

function handleOverlayUpdate(open) {
  if (!open) closeMenu({ restoreFocus: false })
}

function handleKeydown(event) {
  if (effectiveDisabled.value) {
    return
  }

  if (!isMenuOpen.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu()
    }
    return
  }

  const focusedOption = event.target?.closest?.('[role="menuitem"]')
  if (focusedOption && menuRef.value?.contains(focusedOption)) {
    focusedIndex.value = Number(focusedOption.dataset.index)
  }

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      focusNext()
      break
    case 'ArrowUp':
      event.preventDefault()
      focusPrevious()
      break
    case 'Enter':
      event.preventDefault()
      if (focusedIndex.value !== -1) {
        return activateOption(focusedIndex.value)
      }
      break
    case 'Escape':
      event.preventDefault()
      closeMenu()
      break
    case 'Tab':
      // Let the browser continue from the trigger rather than the teleported menu.
      closeMenu({ restoreFocus: false })
      rootRef.value?.querySelector('button')?.focus()
      break
    default:
      break
  }
}

watch(() => props.disabled, value => {
  if (value) {
    closeMenu()
  }
})

watch(isMenuOpen, value => {
  if (value) {
    document.addEventListener('click', handleDocumentClick)
  } else {
    document.removeEventListener('click', handleDocumentClick)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})

defineExpose({
  isMenuOpen,
  isExecuting,
  focusedIndex
})
</script>

<template>
  <div
    class="action-button-2l"
    ref="rootRef"
  >
    <ActionButton
      :item="props.item"
      :icon="props.icon"
      :tooltip-text="props.tooltipText"
      :icon-size="props.iconSize"
      :variant="props.variant"
      :disabled="effectiveDisabled"
      aria-haspopup="menu"
      :aria-expanded="isMenuOpen"
      :aria-controls="menuId"
      @click="handleButtonClick"
      @keydown.capture="handleKeydown"
      v-bind="$attrs"
    />
    <VOverlay
      :model-value="isMenuOpen"
      :activator="rootRef"
      :open-on-click="false"
      :scrim="false"
      :location="props.menuLocation"
      location-strategy="connected"
      scroll-strategy="reposition"
      :min-width="220"
      :max-width="360"
      :offset="4"
      transition="action-button-2l__fade"
      @update:model-value="handleOverlayUpdate"
    >
      <ul
        v-if="isMenuOpen"
        ref="menuRef"
        class="action-button-2l__menu"
        role="menu"
        :id="menuId"
        @keydown.capture="handleKeydown"
      >
        <li
          v-for="(option, index) in props.options"
          :key="option.key ?? option.label"
          role="none"
        >
          <button
            type="button"
            role="menuitem"
            class="action-button-2l__menu-item"
            :disabled="option.disabled || isExecuting"
            :aria-disabled="option.disabled || isExecuting"
            :tabindex="focusedIndex === index ? 0 : -1"
            :data-index="index"
            @click="handleOptionClick(index)"
            :ref="el => setOptionRef(el, index)"
          >
            <font-awesome-icon
              v-if="option.icon"
              :icon="option.icon"
              :class="getOptionIconClasses(option)"
              size="sm"
              aria-hidden="true"
            />
            <span class="action-button-2l__menu-label">{{ option.label }}</span>
          </button>
        </li>
      </ul>
    </VOverlay>
  </div>
</template>

<style scoped>
.action-button-2l {
  display: inline-flex;
  vertical-align: middle;
}

.action-button-2l__menu {
  margin: 0;
  padding: 4px 0;
  list-style: none;
  background-color: #fff;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 4px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.08);
  max-height: inherit;
  overflow-y: auto;
}

.action-button-2l__menu-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  padding: 8px 16px;
  font-size: 0.9rem;
  color: #333;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  line-height: 1.25;
}

.action-button-2l__menu-icon {
  width: 1.1em;
  flex: 0 0 auto;
}

.action-button-2l__menu-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.action-button-2l__menu-icon--has-issues {
  color: var(--check-status-has-issues-color);
}

.action-button-2l__menu-icon--parcel-has-issues {
  color: var(--parcel-has-issues-color);
}

.action-button-2l__menu-icon--not-checked {
  color: var(--check-status-not-checked-color);
}

.action-button-2l__menu-icon--yellow {
  color: var(--passport-presence-check-color);
}

.action-button-2l__menu-icon--no-issues {
  color: var(--check-status-no-issues-color);
}

.action-button-2l__menu-icon--approved-with-excise {
  color: var(--check-status-approved-with-excise-color);
}

.action-button-2l__menu-icon--approved-with-notification {
  color: var(--check-status-approved-with-notification-color);
}

.action-button-2l__menu-item:not([disabled]):not([aria-disabled="true"]):hover,
.action-button-2l__menu-item:not([disabled]):not([aria-disabled="true"]):focus {
  background-color: rgba(var(--primary-color-rgb), 0.1);
  outline: none;
}

.action-button-2l__menu-item[disabled],
.action-button-2l__menu-item[aria-disabled="true"] {
  color: rgba(0, 0, 0, 0.3);
  cursor: not-allowed;
}

.action-button-2l__fade-enter-active,
.action-button-2l__fade-leave-active {
  transition: opacity 0.1s ease;
}

.action-button-2l__fade-enter-from,
.action-button-2l__fade-leave-to {
  opacity: 0;
}
</style>
