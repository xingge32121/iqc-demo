<script setup>
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../store/demo.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  order: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'done'])
const d = useDemo()

const form = reactive({ warehouseCode: '', location: '', qty: 0, remark: '' })

const wh = computed(() => d.warehouses.find(w => w.code === form.warehouseCode) || null)
const product = computed(() => (props.order ? d.productsByCode[props.order.productCode] : null))
/* 冻结批次：隔离入库，只能进隔离区 */
const isolation = computed(() => !!props.order && props.order.status === '冻结待处理')
/* 冻结 / 不合格：仓库和库位都锁定在隔离区 */
const isoLock = computed(() => isolation.value || (!!props.order && props.order.result === '不合格'))
const zoneOfBin = (b) => (wh.value ? (wh.value.zones || []).find(z => z.code === b.zoneCode) : null)
const locationOptions = computed(() => {
  const w = wh.value
  if (!w) return []
  const bins = (w.bins || []).filter(b => b.status !== '停用')
  if (isoLock.value) return bins.filter(b => (zoneOfBin(b) || {}).typeCode === 'ISO')
  return bins.filter(b => (zoneOfBin(b) || {}).typeCode !== 'ISO')
})

function init () {
  const o = props.order
  const lock = isolation.value || (o && o.result === '不合格')
  /* 隔离入库默认找第一个带隔离区的仓库，普通入库默认第一个启用仓库 */
  const target = lock
    ? (d.warehouses.find(w => (w.zones || []).some(z => z.typeCode === 'ISO' && z.status !== '停用')) || d.warehouses[0])
    : (d.warehouses.find(w => w.status !== '停用') || d.warehouses[0])
  form.warehouseCode = target ? target.code : ''
  form.location = ''
  if (lock && target) {
    const zone = (target.zones || []).find(z => z.typeCode === 'ISO' && z.status !== '停用')
    const bin = zone && (target.bins || []).find(b => b.zoneCode === zone.code && b.status !== '停用')
    form.location = bin ? bin.code : ''
  }
  form.qty = o ? o.qty : 0
  form.remark = ''
}
/* 用户手动换仓库时清空库位；隔离场景仓库锁定，不触发 */
function onWarehouseChange () { form.location = '' }

watch(() => props.modelValue, v => { if (v) init() })

function submit () {
  if (!form.warehouseCode) return ElMessage.warning('请选择仓库')
  if (!form.location) return ElMessage.warning('请选择库位')
  const r = d.stockIn(props.order.no, { ...form })
  if (!r.ok) return ElMessage.error(r.msg)
  ElMessage.success(`${isolation.value ? '隔离入库' : '已入库'}：${r.record.no} · ${r.record.warehouseName} ${r.record.location} · ${r.record.qty} 件`)
  emit('done', r.record)
  emit('update:modelValue', false)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    :title="isolation ? '隔离入库' : '入库'"
    width="520px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template v-if="order">
      <div class="si-head">
        <div>
          <div class="mono" style="font-weight:600">{{ order.no }}</div>
          <div class="tiny muted2">{{ order.productCode }} · {{ product ? product.name : '' }}</div>
        </div>
        <span style="flex:1" />
        <span class="b" :class="order.result === '合格' ? 'b-ok' : 'b-ng'">{{ order.result }}</span>
      </div>

      <el-form label-width="76px" size="small">
        <el-form-item label="仓库" required>
          <el-select v-model="form.warehouseCode" style="width:100%" :disabled="isoLock" @change="onWarehouseChange">
            <el-option v-for="w in d.warehouses" :key="w.code" :label="w.name" :value="w.code">
              <span>{{ w.name }}</span>
              <span class="tiny muted2" style="float:right">{{ w.code }} · {{ (w.locations || []).length }} 个库位</span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="库位" required>
          <el-select v-model="form.location" style="width:100%" placeholder="选择库位" filterable>
            <el-option v-for="b in locationOptions" :key="b.code" :label="`${b.code} · ${(zoneOfBin(b) || {}).name || ''}`" :value="b.code" />
          </el-select>
        </el-form-item>
        <el-form-item label="入库数量">
          <el-input-number v-model="form.qty" :min="1" controls-position="right" style="width:180px" />
          <span class="tiny muted2" style="margin-left:8px">来料 {{ order.qty }}</span>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" placeholder="选填" />
        </el-form-item>
      </el-form>

      <div v-if="isolation" class="si-warn">
        冻结批次只能入「隔离区」库位，未处置前不得领用。
      </div>
      <div v-else-if="order.result === '不合格'" class="si-warn">
        不合格批次只能入「隔离区」库位，未处置前不得领用。
      </div>
      <div v-else class="tiny muted2">
        入库后检验单状态变为「已入库」，库存流水记录入库单号、仓库、库位和来源检验单。
      </div>
    </template>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :disabled="!d.can('stock.in')" @click="submit">{{ isolation ? '确认隔离入库' : '确认入库' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.si-head { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 12px; }
.si-warn { font-size: 11.5px; color: #b45309; background: #fff8ec; border-radius: 4px; padding: 7px 9px; }
</style>
