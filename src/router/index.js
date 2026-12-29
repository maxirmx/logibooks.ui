// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { getHomeRoute, isLoginPage, isPublicPage, LOGIN_REQUIRED_MESSAGE } from '@/helpers/login.navigation.js'
import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import {
  normalizeParcelBoxCode,
  normalizeParcelBoxId,
  normalizeInternalReturnUrl,
  normalizeParcelNavigationMode
} from '@/helpers/parcel.navigation.helpers.js'
import { scanjobMonitorArea } from '@/helpers/scanjob.monitor.helpers.js'
import { COMPANY_REGISTER_OUTPUT_TYPES } from '@/helpers/company.constants.js'

function authenticationStatus(error) {
  return error?.status ?? error?.response?.status
}

function requireLogin(auth, alert) {
  auth.clearSession()
  alert.error(LOGIN_REQUIRED_MESSAGE)
}

function routeToLogin(to, auth) {
  if (isLoginPage(to)) {
    return true
  }
  auth.returnUrl = to ? to.fullPath : null
  // Set a flag to indicate this is a permission redirect
  auth.permissionRedirect = true
  return '/login'
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: () => getHomeRoute()
    },
    {
      path: '/login',
      name: 'Вход',
      component: () => import('@/views/User_LoginView.vue')
    },
    {
      path: '/recover',
      name: 'Восстановление пароля',
      component: () => import('@/views/User_RecoverView.vue'),
      props: true
    },
    {
      path: '/register',
      name: 'Регистрация',
      component: () => import('@/views/User_RegisterView.vue')
    },
    {
      path: '/automated-system/register',
      name: 'Регистрация автоматизированной системы',
      component: () => import('@/views/AutomatedSystem_SettingsView.vue'),
      props: { register: true },
      meta: { reqAdmin: true }
    },
    {
      path: '/automated-system/edit/:id',
      name: 'Настройки автоматизированной системы',
      component: () => import('@/views/AutomatedSystem_SettingsView.vue'),
      props: (route) => ({
        register: false,
        id: Number(route.params.id)
      }),
      meta: { reqAdmin: true }
    },
    {
      path: '/users',
      name: 'Пользователи',
      component: () => import('@/views/Users_View.vue'),
      meta: { reqAdmin: true }
    },
    {
      path: '/companies',
      name: 'Компании',
      component: () => import('@/views/Companies_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/customsstations',
      name: 'Таможенные посты',
      component: () => import('@/views/CustomsStations_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/warehouses',
      name: 'Склады',
      component: () => import('@/views/Warehouses_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/printing/settings',
      name: 'Настройки печати',
      component: () => import('@/views/Printer_SettingsView.vue'),
      meta: { reqWhRole: true }
    },
    {
      path: '/inventory',
      name: 'Инвентаризация',
      component: () => import('@/lists/Inventory_List.vue'),
      meta: { reqWhManagerRole: true }
    },
    {
      path: '/scanjobs',
      name: 'Задания на сканирование',
      component: () => import('@/views/Scanjobs_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/notifications',
      name: 'Нотификации',
      component: () => import('@/views/Notifications_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/airports',
      name: 'Коды аэропортов',
      component: () => import('@/views/Airports_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/hotkeyactionschemes',
      name: 'Схемы действий горячих клавиш',
      component: () => import('@/views/HotKeyActionSchemes_View.vue'),
      meta: { settingsRead: true }
    },
    {
      path: '/company/create',
      name: 'Регистрация компании',
      component: () => import('@/views/Company_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/company/edit/:id',
      name: 'Изменить информацию о компании',
      component: () => import('@/views/Company_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/company/edit/:id/register-output/:registerType',
      name: 'Формат выгрузки реестра компании',
      component: () => import('@/views/CompanyRegisterOutputFormat_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        registerType: Number(route.params.registerType)
      }),
      beforeEnter: (to) => COMPANY_REGISTER_OUTPUT_TYPES.includes(Number(to.params.registerType))
        ? true
        : `/company/edit/${to.params.id}`,
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/customsstation/create',
      name: 'Регистрация таможенного поста',
      component: () => import('@/views/CustomsStation_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/customsstation/edit/:id',
      name: 'Изменить информацию о таможенном посте',
      component: () => import('@/views/CustomsStation_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/warehouse/create',
      name: 'Регистрация склада',
      component: () => import('@/views/Warehouse_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/warehouse/edit/:id',
      name: 'Изменить информацию о складе',
      component: () => import('@/views/Warehouse_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/scanjob/create',
      name: 'Создание задания на сканирование',
      component: () => import('@/views/Scanjob_CreateView.vue'),
      meta: { reqWhManagerRole: true }
    },
    {
      path: '/scanjob/edit/:id',
      name: 'Редактировать задание на сканирование',
      component: () => import('@/views/Scanjob_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqWhManagerRole: true }
    },
    {
      path: '/scanjobs/:id/monitor',
      name: 'scanjob-monitor-register',
      component: () => import('@/views/Scanjob_Monitor_View.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        monitorScope: {
          area: scanjobMonitorArea.Boxes,
          boxId: null,
          bucketIndex: null
        }
      }),
      meta: { reqWhRole: true }
    },
    {
      path: '/scanjobs/:id/monitor/lookup',
      name: 'scanjob-monitor-lookup',
      component: () => import('@/views/Scanjob_LookupMonitor_View.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { reqWhRole: true }
    },
    {
      path: '/scanjobs/:id/monitor/boxes/:boxId',
      name: 'scanjob-monitor-box',
      component: () => import('@/views/Scanjob_Monitor_View.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        monitorScope: {
          area: scanjobMonitorArea.Box,
          boxId: Number(route.params.boxId),
          bucketIndex: null
        }
      }),
      meta: { reqWhRole: true }
    },
    {
      path: '/scanjobs/:id/monitor/unassigned/:bucketIndex',
      name: 'scanjob-monitor-unassigned',
      component: () => import('@/views/Scanjob_Monitor_View.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        monitorScope: {
          area: scanjobMonitorArea.Unassigned,
          boxId: null,
          bucketIndex: Number(route.params.bucketIndex)
        }
      }),
      meta: { reqWhRole: true }
    },
    {
      path: '/notification/create',
      name: 'Создание нотификации',
      component: () => import('@/views/Notification_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/notification/edit/:id',
      name: 'Редактирование нотификации',
      component: () => import('@/views/Notification_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/airport/create',
      name: 'Регистрация кода аэропорта',
      component: () => import('@/views/Airport_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/airport/edit/:id',
      name: 'Изменить информацию о коде аэропорта',
      component: () => import('@/views/Airport_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/hotkeyactionscheme/create',
      name: 'Регистрация схемы действий горячих клавиш',
      component: () => import('@/views/HotKeyActionScheme_CreateView.vue'),
      meta: { settingsList: '/hotkeyactionschemes' }
    },
    {
      path: '/hotkeyactionscheme/edit/:id',
      name: 'Изменить информацию о схеме действий горячих клавиш',
      component: () => import('@/views/HotKeyActionScheme_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { settingsRead: true }
    },
    {
      path: '/parcelstatuses',
      name: 'Статусы посылок',
      component: () => import('@/views/ParcelStatuses_View.vue'),
      meta: { settingsRead: true }
    },
    {
      path: '/registerstatuses',
      name: 'Статусы реестров',
      component: () => import('@/views/RegisterStatuses_View.vue'),
      meta: { settingsRead: true }
    },
    {
      path: '/parcelsevents',
      name: 'Обработка событий посылок',
      component: () => import('@/views/ParcelEvents_View.vue'),
      meta: { settingsRead: true }
    },
    {
      path: '/registersevents',
      name: 'Обработка событий реестров/партий',
      component: () => import('@/views/RegisterEvents_View.vue'),
      meta: { settingsRead: true }
    },
    {
      path: '/parcelstatus/create',
      name: 'Регистрация статуса посылки',
      component: () => import('@/views/ParcelStatus_CreateView.vue'),
      meta: { settingsList: '/parcelstatuses' }
    },
    {
      path: '/registerstatus/create',
      name: 'Регистрация статуса реестра',
      component: () => import('@/views/RegisterStatus_CreateView.vue'),
      meta: { settingsList: '/registerstatuses' }
    },
    {
      path: '/parcelstatus/edit/:id',
      name: 'Редактирование статуса посылки',
      component: () => import('@/views/ParcelStatus_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { settingsRead: true }
    },
    {
      path: '/registerstatus/edit/:id',
      name: 'Редактирование статуса реестра',
      component: () => import('@/views/RegisterStatus_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { settingsRead: true }
    },
    {
      path: '/keywords',
      name: 'Ключевые слова и фразы',
      component: () => import('@/views/KeyWords_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/keyword/create',
      name: 'Регистрация ключевого слова или фразы',
      component: () => import('@/views/KeyWord_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/keyword/edit/:id',
      name: 'Редактирование ключевого слова или фразы',
      component: () => import('@/views/KeyWord_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/stopwords',
      name: 'Стоп-слова и фразы',
      component: () => import('@/views/StopWords_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/stopword/create',
      name: 'Регистрация стоп слова или фразы',
      component: () => import('@/views/StopWord_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/stopword/edit/:id',
      name: 'Редактирование стоп слова или фразы',
      component: () => import('@/views/StopWord_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/countries',
      name: 'Страны',
      component: () => import('@/views/Countries_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/export-fees',
      name: 'Сборы',
      component: () => import('@/views/ExportFees_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/feacn/orders',
      name: 'Запреты по постановлениям',
      component: () => import('@/views/FeacnOrders_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/feacn/order/edit/:id',
      name: 'Редактирование правил применения нормативного документа',
      component: () => import('@/views/FeacnOrder_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdmin: true }
    },
    {
      path: '/feacn/prefixes',
      name: 'Запреты по ТН ВЭД',
      component: () => import('@/views/FeacnLocalPrefixes_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/customs-reports',
      name: 'Отчеты о выпуске',
      component: () => import('@/views/CustomsReports_View.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/customs-reports/:id/decisions',
      name: 'Решения о выпуске',
      component: () => import('@/views/CustomsDecisions_View.vue'),
      props: (route) => ({
        reportId: Number(route.params.id),
        masterInvoice: route.query.masterInvoice || '',
        decisionId: normalizeParcelBoxId(route.query.decisionId),
        returnUrl: normalizeInternalReturnUrl(route.query.returnUrl)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/registers/:registerId/decs',
      name: 'ДТЭГ/ПТДЭГ реестра',
      component: () => import('@/lists/RegisterDecs_List.vue'),
      props: (route) => ({ registerId: Number(route.params.registerId) }),
      meta: { reqAdminOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/customs-decisions',
      name: 'Решения реестра',
      component: () => import('@/views/RegisterCustomsDecisions_View.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId),
        decId: normalizeParcelBoxId(route.query.decId)
      }),
      meta: { reqAdminOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/feacn/prefix/create',
      name: 'Создание префикса ТН ВЭД',
      component: () => import('@/views/FeacnLocalPrefix_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/feacn/prefix/edit/:id',
      name: 'Редактирование префикса ТН ВЭД',
      component: () => import('@/views/FeacnLocalPrefix_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/feacn/codes',
      name: 'Коды ТН ВЭД',
      component: () => import('@/views/FeacnCodes_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/feacn/insertitems',
      name: 'Правила для формирования описания продукта',
      component: () => import('@/views/FeacnInsertItems_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/feacninsertitem/create',
      name: 'Создание правила формирования описания продукта',
      component: () => import('@/views/FeacnInsertItem_CreateView.vue'),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/feacninsertitem/edit/:id',
      name: 'Редактирование правила формирования описания продукта',
      component: () => import('@/views/FeacnInsertItem_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqAdminOrSrLogist: true }
    },
    {
      path: '/registers',
      name: 'Реестры',
      component: () => import('@/views/Registers_View.vue'),
      props: (route) => {
        // Accept only known operation modes; default to paperwork for invalid or missing values
        const validModes = [OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE]
        const rawMode = route.query.mode
        const queryMode = typeof rawMode === 'string' ? rawMode : undefined
        const mode = validModes.includes(queryMode) ? queryMode : OP_MODE_PAPERWORK
        return { mode }
      },
      meta: { reqAnyRole: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/parcels/:id/history',
      name: 'История посылки',
      component: () => import('@/views/ParcelHistory_View.vue'),
      props: (route) => ({
        parcelId: Number(route.params.id),
        parcelNumber: typeof route.query.parcelNumber === 'string' ? route.query.parcelNumber : null,
        registerId: Number(route.params.registerId),
        mode: normalizeParcelNavigationMode(route.query.mode),
        returnUrl: normalizeInternalReturnUrl(route.query.returnUrl),
        boxId: normalizeParcelBoxId(route.query.boxId)
      }),
      meta: { reqAdmin: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/history',
      name: 'История изменений реестра',
      component: () => import('@/views/RegisterHistory_View.vue'),
      props: (route) => {
        const validModes = [OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE]
        const rawMode = route.query.mode
        const queryMode = typeof rawMode === 'string' ? rawMode : undefined
        const mode = validModes.includes(queryMode) ? queryMode : OP_MODE_PAPERWORK
        return {
          registerId: Number(route.params.registerId),
          mode
        }
      },
      meta: { reqShiftLeadPlus: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/boxes',
      name: 'Коробки',
      component: () => import('@/views/Boxes_View.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId)
      }),
      meta: { reqWhRole: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/boxes/create',
      name: 'Создание коробки',
      component: () => import('@/views/Box_CreateView.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId)
      }),
      meta: { reqWhRole: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/boxes/edit/:id',
      name: 'Редактирование коробки',
      component: () => import('@/views/Box_EditView.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId),
        id: Number(route.params.id)
      }),
      meta: { reqWhRole: true, hideSidebar: true }
    },
    {
      path: '/parcels/by-number',
      name: 'Посылки по номеру',
      component: () => import('@/views/ParcelsByNumber_View.vue'),
      meta: { reqLogistOrSrLogist: true }
    },

    {
      path: '/registers/:registerId/unregistered-parcels',
      name: 'Стикеры не в реестре',
      component: () => import('@/views/UnregisteredParcels_View.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId)
      }),
      meta: { reqWhRole: true, hideSidebar: true }
    },
    {
      path: '/registers/:id/parcels',
      name: 'Посылки',
      component: () => import('@/views/Parcels_View.vue'),
      props: (route) => {
        const validModes = [OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE]
        const rawMode = route.query.mode
        const queryMode = typeof rawMode === 'string' ? rawMode : undefined
        const mode = validModes.includes(queryMode) ? queryMode : OP_MODE_PAPERWORK
        const boxId = normalizeParcelBoxId(route.query.boxId)
        return {
          id: Number(route.params.id),
          mode,
          boxId,
          boxCode: boxId == null ? null : normalizeParcelBoxCode(route.query.boxCode),
          returnUrl: normalizeInternalReturnUrl(route.query.returnUrl)
        }
      },
      meta: { reqAnyRole: true, hideSidebar: true }
    },
    {
      path: '/registers/:registerId/parcels/edit/:id',
      name: 'Редактирование посылки',
      component: () => import('@/views/Parcel_EditView.vue'),
      props: (route) => ({
        registerId: Number(route.params.registerId),
        id: Number(route.params.id),
        mode: normalizeParcelNavigationMode(route.query.mode),
        returnUrl: normalizeInternalReturnUrl(route.query.returnUrl),
        boxId: normalizeParcelBoxId(route.query.boxId)
      }),
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/register/edit/:id',
      name: 'Редактирование реестра',
      component: () => import('@/views/Register_EditView.vue'),
      props: (route) => {
        const validModes = [OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE]
        const rawMode = route.query.mode
        const queryMode = typeof rawMode === 'string' ? rawMode : undefined
        const mode = validModes.includes(queryMode) ? queryMode : OP_MODE_PAPERWORK
        return { id: Number(route.params.id), mode, returnUrl: normalizeInternalReturnUrl(route.query.returnUrl) }
      },
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/register/load',
      name: 'Загрузка реестра',
      component: () => import('@/views/Register_LoadView.vue'),
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/register/return',
      name: 'Создание реестра возврата',
      component: () => import('@/views/ReturnRegister_View.vue'),
      meta: { reqWhManagerRole: true, hideSidebar: true }
    },
    {
      path: '/scanner/wd4',
      name: 'Настройки WD4',
      component: () => import('@/views/Wd4Scanner_View.vue'),
      meta: { reqAnyRole: true }
    },
    {
      path: '/register/:id/invoice-settings',
      name: 'Настройки инвойса',
      component: () => import('@/views/Register_InvoiceSettingsView.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        selection: typeof route.query.selection === 'string' ? route.query.selection : undefined
      }),
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/register/:id/do1-settings',
      name: 'Настройки формы ДО1',
      component: () => import('@/views/Register_InvoiceSettingsView.vue'),
      props: (route) => ({
        id: Number(route.params.id),
        documentType: 'do1'
      }),
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/register/:id/cmr-settings',
      name: 'Настройки CMR',
      component: () => import('@/views/Register_CmrSettingsView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: { reqLogistOrSrLogist: true, hideSidebar: true }
    },
    {
      path: '/parcel-filters/create',
      name: 'Создание фильтра посылок',
      component: () => import('@/views/ParcelFilter_SettingsView.vue'),
      props: (route) => ({
        mode: 'create',
        userId: route.query.userId === undefined
          ? null
          : (typeof route.query.userId === 'string' ? Number(route.query.userId) : NaN)
      }),
      meta: { reqAnyRole: true }
    },
    {
      path: '/parcel-filters/edit/:id',
      name: 'Настройка фильтра посылок',
      component: () => import('@/views/ParcelFilter_SettingsView.vue'),
      props: (route) => ({
        mode: 'edit',
        id: Number(route.params.id),
        userId: route.query.userId === undefined
          ? null
          : (typeof route.query.userId === 'string' ? Number(route.query.userId) : NaN)
      }),
      meta: { reqAnyRole: true }
    },
    {
      path: '/user/edit/:id',
      name: 'Настройки',
      component: () => import('@/views/User_EditView.vue'),
      props: (route) => ({
        id: Number(route.params.id)
      }),
      meta: {}
    }
  ]
})

let staleAlertId = null
let navigationSource = null

router.beforeEach((to, from) => {
  if (to.fullPath !== from.fullPath && navigationSource !== from.fullPath) {
    navigationSource = from.fullPath
    staleAlertId = useAlertStore().alert?.id ?? null
  }
  return true
})

router.afterEach((to, from, failure) => {
  if (failure || to.fullPath === from.fullPath) return

  const alertStore = useAlertStore()
  if (staleAlertId !== null && alertStore.alert?.id === staleAlertId) {
    alertStore.clear()
  }
  staleAlertId = null
  navigationSource = null
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const alert = useAlertStore()

  // Handle password recovery or registration completion
  if (auth.re_jwt) {
    try {
      await auth.re()
      return auth.re_tgt == 'register' ? '/users/' : '/user/edit/' + auth.user.id
    } catch (error) {
      auth.logout()
      auth.returnUrl = null
      alert.error(
        auth.re_tgt === 'register'
          ? 'Не удалось завершить регистрацию. '
          : 'Не удалось восстановить пароль. ' + error
      )
      return '/login'
    }
  }

  // Public pages are always accessible
  if (isPublicPage(to)) {
    return true
  }

  // For login pages, check server availability and redirect if already logged in
  if (isLoginPage(to)) {
    try {
      await auth.check()
      // User is logged in and server is available
      if (auth.user) {
        // Handle permission redirects
        if (auth.permissionRedirect) {
          auth.permissionRedirect = false
          return true
        }
        // Otherwise redirect to role-appropriate home
        return getHomeRoute()
      }
    } catch (error) {
      if (authenticationStatus(error) === 401 && auth.user) requireLogin(auth, alert)
    }
    // Allow access to login page if not logged in or server check failed
    return true
  }

  // For all other routes, verify authentication and permissions
  try {
    // Verify server availability and session validity
    await auth.check()

    // If no user after check, route to login
    if (!auth.user) {
      return routeToLogin(to, auth)
    }

    if (to.meta.settingsRead || to.meta.settingsList) {
      if (!auth.canReadSettings) return routeToLogin(to, auth)
      if (to.meta.settingsList && !auth.canWriteSettings) return to.meta.settingsList
      return true
    }

    // Check role-specific permissions
    if (to.meta.reqAdmin && !auth.isAdmin) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqAdminOrSrLogist && !auth.isSrLogistPlus) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqShiftLeadPlus && !auth.isShiftLeadPlus) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqLogistOrSrLogist && !auth.hasLogistRole) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqWhRole && !auth.hasWhRole) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqWhManagerRole && !auth.isWhManagerPlus) {
      return routeToLogin(to, auth)
    }

    if (to.meta.reqAnyRole && !auth.hasAnyRole) {
      return routeToLogin(to, auth)
    }

    // User is authenticated and has proper permissions
    return true
  } catch (error) {
    auth.returnUrl = to.fullPath
    const status = authenticationStatus(error)
    if (status === 401) {
      requireLogin(auth, alert)
    } else {
      auth.clearSession()
      if (status >= 400 && status < 500) alert.error(error)
      else alert.error('Сервер недоступен. Пожалуйста, попробуйте позже.')
    }
    return '/login'
  }
})

export default router
