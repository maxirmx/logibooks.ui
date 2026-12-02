import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed, defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { VDataTable } from 'vuetify/components'
import ScanjobParcelsMonitorTable from '@/dialogs/Scanjob_Parcels_Monitor_Table.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useManualParcelScan } from '@/composables/useManualParcelScan.js'
import { useManualScan } from '@/composables/useManualScan.js'
import { BOX_SCAN } from '@/helpers/manual.scan.helpers.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { vuetifyStubs } from './helpers/test-utils.js'

const { scanParcel, scanParcels, scanBoxes, getById, confirm } = vi.hoisted(() => ({ scanParcel: vi.fn(), scanParcels: vi.fn(), scanBoxes: vi.fn(), getById: vi.fn(), confirm: vi.fn() }))
vi.mock('@/stores/scanjobs.store.js', () => ({ useScanjobsStore: () => ({ ops: { constants: { inProgressStatus: 15, boxOnlyType: 20, parcelOnlyType: 10, parcelScanSource: 10, lookupOperation: 30 } }, scanParcel, scanParcels, scanBoxes, getById, ensureOpsLoaded: vi.fn().mockResolvedValue(true), getScanJobLabel: job => `#${job.id}` }) }))
vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => confirm }))
const job = { id: 7, registerId: 1, status: 15, type: 30, operation: 10 }
const rows = [
  { parcelId: 1, parcelNumber: 'A' }, { parcelId: 2, parcelNumber: 'B' },
  { parcelId: 3, parcelNumber: 'C' }, { parcelId: 4, parcelNumber: 'D' },
  { parcelId: 5, parcelNumber: 'E', isInRegister: false }
]
let wrapper, scan, focused, scope, snapshotRows
function render(currentJob = job, target = null) {
  wrapper = mount(defineComponent({
    components: { ScanjobParcelsMonitorTable, PageAlertRegion },
    setup() {
      focused = ref(null)
      scope = ref('box-1')
      snapshotRows = ref([...rows])
      const options = { registerId: ref(1), job: ref(currentJob), scopeKey: scope, refresh: vi.fn().mockResolvedValue(true) }
      scan = target ? useManualScan({ ...options, target }) : useManualParcelScan(options)
      return { rows: snapshotRows, focused, headers: [
        { key: 'actions', title: '' }, { key: 'parcelNumber', title: 'Посылка' }
      ], disabled: computed(() => scan.busy.value) }
    },
    template: '<div><PageAlertRegion/><ScanjobParcelsMonitorTable :headers="headers" :parcels="rows" :selected-parcel-id="focused" :defect-action-loading="disabled"/></div>'
  }), { attachTo: document.body, global: {
    plugins: [createVuetify({ components: { VDataTable } })],
    stubs: { ...vuetifyStubs, DataTablePaginationFooter: false, 'v-data-table': false, 'v-btn': false }
  } })
  return wrapper
}
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setActivePinia(createPinia())
  vi.resetAllMocks()
  const auth = useAuthStore()
  auth.user = { id: 1, roles: ['administrator'] }
  auth.scanjobmonitor_parcels_per_page = 2
  auth.scanjobmonitor_parcels_page = 1
  auth.scanjobmonitor_parcels_sort_by = [{ key: 'parcelNumber', order: 'desc' }]
  scanParcel.mockResolvedValue({ parcelCount: 1, scanSource: 10 })
  getById.mockResolvedValue(job)
  confirm.mockResolvedValue(true)
})
afterEach(() => { wrapper?.unmount(); vi.unstubAllGlobals() })

describe('monitor manual selection with the real Vuetify table', () => {
  it('shows box inspection guidance with the box and candidate numbers', async () => {
    scanBoxes.mockResolvedValueOnce({ completed: [{
      id: 8, itemNumbers: ['BOX-8'], count: 0, boxCount: 1,
      lookupOutcome: 'inspectBox', extData: 'Откройте коробку и проверьте посылки',
      lookupCandidates: [{ parcelId: 11, parcelNumber: 'P-11' }]
    }], skippedIds: [] })
    render({ ...job, operation: 30 }, BOX_SCAN)
    await flushPromises()
    await scan.run([{ boxId: 8 }], 7, true)
    expect(scanBoxes).toHaveBeenCalledWith(7, [8])
    expect(wrapper.get('[role="status"]').text()).toContain('BOX-8 — Откройте коробку и проверьте посылки — P-11')
  })

  it.each(['update:page', 'update:itemsPerPage', 'update:sortBy'])('invalidates pending batches on %s but not automatic follow movement', async event => {
    render()
    await flushPromises()
    scanParcels.mockRejectedValueOnce(Object.assign(new Error('Scan failed'), { status: 400 }))
    await scan.run([rows[3]], 7, true)
    expect(scan.pendingBatch.value.parcels).toHaveLength(1)
    focused.value = 3
    await flushPromises()
    expect(scan.pendingBatch.value.parcels).toHaveLength(1)
    const table = wrapper.findComponent(VDataTable)
    table.vm.$emit(event, event === 'update:sortBy' ? [] : 1)
    await flushPromises()
    expect(scan.pendingBatch.value).toBeNull()
  })
  it('retains unfinished IDs when a smaller snapshot automatically clamps the last page', async () => {
    useAuthStore().scanjobmonitor_parcels_page = 3
    render()
    await flushPromises()
    expect(useAuthStore().scanjobmonitor_parcels_page).toBe(3)
    scanParcels.mockRejectedValueOnce(Object.assign(new Error('Scan failed'), { status: 400 }))
    await scan.run([rows[0]], 7, true)
    snapshotRows.value = rows.slice(0, 2)
    await flushPromises()
    expect(useAuthStore().scanjobmonitor_parcels_page).toBe(1)
    expect(scan.pendingBatch.value.parcels.map(row => row.parcelId)).toEqual([1])
  })
})
