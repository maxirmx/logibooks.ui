// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { reactive } from 'vue'

export const ACTION_DIALOG_TITLES = {
  'export-all-xml-without-excise': 'Подготовка файлов',
  'export-all-xml-excise': 'Подготовка файлов',
  'export-all-xml-notifications': 'Подготовка файлов',
  'download-register': 'Подготовка файла реестра',
  'download-additional-restrictions': 'Подготовка файла реестра',
  'download-packing-list': 'Подготовка файла packing list',
  'upload-register': 'Загрузка реестра',
  'update-register-weights': 'Обновление посылок',
  'upload-report': 'Загрузка отчёта',
  'delete-report': 'Удаление отчёта',
  'download-invoice': 'Подготовка файла инвойса',
  'download-tajikistan-manifest': 'Подготовка манифеста для Таджикистана',
  'download-do1': 'Подготовка файла ДО1',
  'freeze-check-status': 'Применение запретов',
  'freeze-tnved-order': 'Сортировка',
  'check-passports': 'Проверка паспортов',
  'finish-passport-check': 'Завершение проверки паспортов',
  'calculate-customs-charges': 'Расчёт сборов и пошлин',
}

const DEFAULT_TITLE = 'Пожалуйста, подождите'

export function createActionDialogState() {
  return reactive({
    show: false,
    operation: null,
    title: '',
    mode: 'progress',
    message: '',
    stage: '',
    percent: null
  })
}

export function useActionDialog({
  titles = ACTION_DIALOG_TITLES,
  state = null
} = {}) {
  const actionDialogState = state ?? createActionDialogState()

  function showActionDialog(operation, customTitle) {
    actionDialogState.operation = operation ?? null
    actionDialogState.title = customTitle ?? titles?.[operation] ?? DEFAULT_TITLE
    actionDialogState.mode = 'progress'
    actionDialogState.message = ''
    actionDialogState.stage = ''
    actionDialogState.percent = null
    actionDialogState.show = true
  }

  function hideActionDialog() {
    actionDialogState.show = false
    actionDialogState.operation = null
    actionDialogState.title = ''
    actionDialogState.percent = null
  }

  return {
    actionDialogState,
    showActionDialog,
    hideActionDialog
  }
}
