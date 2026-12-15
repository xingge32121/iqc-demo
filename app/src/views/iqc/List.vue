<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import ProductThumb from '../../components/ProductThumb.vue'
import StockInDialog from '../../components/StockInDialog.vue'

const d = useDemo()
const router = useRouter()
const tab = ref('全部')
const kw = ref('')

/* 行状态：待检 / 质检中（有草稿）/ 已放行 / 已入库 … */
const rowState = (o) => (o.status !== '待检' ? o.status : (o.draft ? '质检中' : '待检'))

const rows = computed(() => d.iqcOrders.filter(o => {
  const st = rowState(o)
  const okTab = tab.value === '全部' ||
    (tab.value === '待检验' ? st === '待检' : tab.value === '质检中' ? st === '质检中' : st !== '待检' && st !== '质检中')
  const k = kw.value.trim()
  const okKw = !k || o.no.includes(k) || o.productCode.includes(k) || ((d.suppliersByCode[o.supplierCode] || {}).name || '').includes(k)
  return okTab && okKw
}))

const counts = computed(() => ({
  all: d.iqcOrders.length,
  pending: d.iqcOrders.filter(o => rowState(o) === '待检').length,
  inspecting: d.iqcOrders.filter(o => rowState(o) === '质检中').length,
  done: d.iqcOrders.filter(o => !['待检', '质检中'].includes(rowState(o))).length
}))

const shortGroup = g => g.replace('检查', '').replace('性能', '').replace('与包装', '')

function groupsOf (o) {
  const p = d.productsByCode[o.productCode]
  const plan = d.planFor(p ? p.categoryId : null)
  return [...new Set(plan.items.map(i => shortGroup(i.group)))]
}

function assign (row, name) {
  d.assignInspector(row.no, name)
  ElMessage.success(`${row.no} 已指派给 ${name}`)
}

function open (row) {
  /* 质检中只能继续检验，不能再改检验方式和数量；草稿来自手机端，回手机端继续 */
  if (row.status === '待检' && row.draft) return router.push('/iqc/mobile/' + row.no)
  if (row.status === '待检') return openMode(row)
  router.push('/iqc/inspect/' + row.no)
}

/* ---------- 开检前选检验方式：抽检 / 全检 / 免检 ---------- */
const modeDialog = ref(false)
const modeOrder = ref(null)
const mode = ref('抽检')
const sampleN = ref(50)
const exemptReason = ref('')
const inspectName = ref('')
function openMode (row) {
  if (row.draft) return router.push('/iqc/mobile/' + row.no)
  modeOrder.value = row
  mode.value = row.inspectMode || '抽检'
  sampleN.value = row.actualSampleQty || row.sampleQty
  exemptReason.value = ''
  inspectName.value = d.suggestInspector(row.no)
  modeDialog.value = true
}
function startInspect () {
  const o = modeOrder.value
  if (!o) return
  if (!d.can('iqc.inspect')) return ElMessage.warning('当前角色无检验权限')
  if (inspectName.value && inspectName.value !== '待分配') d.assignInspector(o.no, inspectName.value)
  if (mode.value === '免检') {
    if (!exemptReason.value.trim()) return ElMessage.warning('请填写免检原因')
    d.setInspectMode(o.no, '免检', 0, exemptReason.value.trim())
    modeDialog.value = false
    ElMessage.success('已免检放行，可直接入库')
    return
  }
  d.setInspectMode(o.no, mode.value, mode.value === '全检' ? o.qty : sampleN.value)
  modeDialog.value = false
  router.push('/iqc/inspect/' + o.no)
}

/* 检验比例 = 实际检验数 ÷ 来料数；不合格数比例 = 不合格数 ÷ 检验数 */
const actualOf = (o) => (o.result === '免检' ? 0 : (o.actualSampleQty || o.sampleQty || 0))
const inspectRate = (o) => (o.qty ? ((actualOf(o) / o.qty) * 100).toFixed(1) + '%' : '—')
const ngRate = (o) => (actualOf(o) ? (((o.defectQty || 0) / actualOf(o)) * 100).toFixed(1) + '%' : '0.0%')

const deliveryOf = (o) => d.deliveries.find(x => x.no === o.arrivalNo)
const unitOf = (o) => (d.productsByCode[o.productCode] || {}).unit || ''
const recvPlace = (o) => {
  const dv = deliveryOf(o)
  return dv ? [dv.warehouse, dv.storeTag].filter(Boolean).join(' · ') : ''
}
const sentQtyOf = (o) => {
  const dv = deliveryOf(o)
  const line = dv && dv.lines.find(l => l.ln === o.lineNo)
  return line ? (line.sentQty || line.qty) : null
}
const lotOf = (o) => {
  const dv = deliveryOf(o)
  const line = dv && dv.lines.find(l => l.ln === o.lineNo)
  return line ? line.lot : ''
}
const hasPhoto = (o) => {
  const dv = deliveryOf(o)
  if (!dv) return false
  const ph = dv.photos || {}
  return !!(dv.photo || dv.photoAt || ph.note || ph.goods || ph.packing)
}
/* 不合格说明：优先取异常单描述，其次取 NG 项名称 */
const ngText = (o) => {
  const ex = d.exceptions.find(e => e.iqcNo === o.no)
  if (ex && ex.desc) return ex.desc
  return (o.items || []).filter(i => i.ok === false).map(i => `${i.name}（${i.value}${i.unit || ''}）`).join('；')
}

const statusB = s => ({
  待检: 'b-warn', 已放行: 'b-ok', 已入库: 'b-info', 冻结待处理: 'b-ng', 让步放行: 'b-info', 已退货: 'b-gray', 待换货: 'b-warn'
}[s] || 'b-gray')

/* ---------- 入库 ---------- */
const stockDialog = ref(false)
const stockOrder = ref(null)
const canStock = (o) => ['已放行', '让步放行', '冻结待处理'].includes(o.status) && d.can('stock.in')
function openStock (row) {
  stockOrder.value = row
  stockDialog.value = true
}
/* 作废：未提交的检验单，退回已写进采购订单的到货量 */
async function voidRow (row) {
  try {
    await ElMessageBox.confirm(
      `作废 ${row.no}？该行会回到待匹配，已回写到采购订单的到货数量会退回。`,
      '作废检验单', { confirmButtonText: '作废', cancelButtonText: '取消', type: 'warning' }
    )
    const r = d.voidIqc(row.no)
    if (!r.ok) return ElMessage.error(r.msg)
    ElMessage.success('已作废，送货行回到待匹配')
  } catch (e) { /* 取消 */ }
}
</script>

<template>
  <div class="page-head">
    <h2>入库检验（IQC）</h2>
    <span class="desc">由到货匹配自动生成 · 抽检数按 AQL 自动算</span>
    <span class="spacer" />
    <el-input v-model="kw" size="small" placeholder="检验单号 / 料号 / 供应商" style="width:210px" clearable>
      <template #prefix><el-icon><Search /></el-icon></template>
    </el-input>
    <el-radio-group v-model="tab" size="small">
      <el-radio-button value="全部">全部 {{ counts.all }}</el-radio-button>
      <el-radio-button value="待检验">待检验 {{ counts.pending }}</el-radio-button>
      <el-radio-button value="质检中">质检中 {{ counts.inspecting }}</el-radio-button>
      <el-radio-button value="已检验">已检验 {{ counts.done }}</el-radio-button>
    </el-radio-group>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="rows" size="small" @row-click="open" style="cursor:pointer">
        <el-table-column label="检验单号" width="164">
          <template #default="{ row }"><span class="mono link">{{ row.no }}</span></template>
        </el-table-column>
        <el-table-column prop="date" label="来料日期" width="94" />
        <el-table-column label="供应商" width="132" show-overflow-tooltip>
          <template #default="{ row }">{{ (d.suppliersByCode[row.supplierCode] || {}).short || (d.suppliersByCode[row.supplierCode] || {}).name }}</template>
        </el-table-column>
        <el-table-column label="料号" width="190">
          <template #default="{ row }">
            <div style="display:flex;align-items:center;gap:6px">
              <ProductThumb :code="row.productCode" :src="(d.productsByCode[row.productCode] || {}).image" :size="24" />
              <span class="mono">{{ row.productCode }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="产品描述" min-width="210" show-overflow-tooltip>
          <template #default="{ row }">{{ (d.productsByCode[row.productCode] || {}).name }}</template>
        </el-table-column>
        <el-table-column label="收货单号" width="128">
          <template #default="{ row }"><span class="mono tiny">{{ row.arrivalNo }}</span></template>
        </el-table-column>
        <el-table-column label="收货信息" width="150">
          <template #default="{ row }">
            <div class="tiny">{{ recvPlace(row) || '—' }}</div>
            <div class="tiny muted2">{{ (deliveryOf(row) || {}).receiver || '' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="供应商单号" width="126">
          <template #default="{ row }">
            <span class="mono tiny">{{ (deliveryOf(row) || {}).supplierNoteNo || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="批次 LOT" width="106">
          <template #default="{ row }"><span class="mono tiny">{{ lotOf(row) || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="单据图片" width="70" align="center">
          <template #default="{ row }">
            <el-icon v-if="hasPhoto(row)" class="ok-txt" title="已拍照留痕"><Camera /></el-icon>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="采购订单" width="132">
          <template #default="{ row }"><span class="mono tiny">{{ row.poNo }}</span></template>
        </el-table-column>
        <el-table-column prop="buyer" label="采购员" width="70" />
        <el-table-column label="检验员" width="100">
          <template #default="{ row }">
            <el-select
              v-if="row.status === '待检'"
              :model-value="row.inspector"
              size="small" style="width:92px"
              :disabled="!d.can('iqc.assign')"
              @click.stop
              @change="v => assign(row, v)"
            >
              <el-option label="待分配" value="待分配" />
              <el-option v-for="s in d.staff.filter(x => x.role === '质检员')" :key="s.id" :label="s.name" :value="s.name" />
            </el-select>
            <span v-else>{{ row.inspector }}</span>
          </template>
        </el-table-column>
        <el-table-column label="检验项目" width="150">
          <template #default="{ row }">
            <span v-for="g in groupsOf(row)" :key="g" class="chip" style="margin-right:3px">{{ g }}</span>
          </template>
        </el-table-column>
        <el-table-column label="来料数" width="86" align="right">
          <template #default="{ row }">
            {{ row.qty }} <span class="tiny muted2">{{ unitOf(row) }}</span>
            <div v-if="sentQtyOf(row) !== null && sentQtyOf(row) !== row.qty" class="tiny muted2">送 {{ sentQtyOf(row) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="抽检数" width="86" align="right">
          <template #default="{ row }">
            <template v-if="row.result === '免检'">
              <span class="b b-info">免检</span>
            </template>
            <template v-else>
              {{ actualOf(row) }}
              <div class="tiny muted2">{{ row.inspectMode || '抽检' }} · {{ inspectRate(row) }}</div>
            </template>
          </template>
        </el-table-column>
        <el-table-column label="合格数" width="70" align="right">
          <template #default="{ row }">{{ row.status === '待检' ? '—' : row.okQty }}</template>
        </el-table-column>
        <el-table-column label="良率" width="76" align="right">
          <template #default="{ row }">
            <span :class="row.rate !== '—' && parseFloat(row.rate) < 96 ? 'warn-txt' : ''">{{ row.rate }}</span>
            <div v-if="row.result !== '免检' && row.status !== '待检'" class="tiny muted2">不良 {{ ngRate(row) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="检验结果" width="86">
          <template #default="{ row }">
            <span class="b" :class="row.result === '合格' ? 'b-ok' : row.result === '不合格' ? 'b-ng' : row.result === '免检' ? 'b-info' : 'b-warn'">{{ row.result }}</span>
          </template>
        </el-table-column>
        <el-table-column label="不合格说明" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.result === '不合格'" class="tiny ng-txt">{{ ngText(row) }}</span>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="实际检验日期" width="104">
          <template #default="{ row }">
            <span class="tiny">{{ row.submitAt ? row.submitAt.slice(0, 10) : '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="130">
          <template #default="{ row }">
            <span class="b" :class="rowState(row) === '质检中' ? 'b-info' : statusB(row.status)">{{ rowState(row) }}</span>
            <div v-if="row.disposition" class="tiny muted2">处置 {{ row.disposition }}</div>
            <div v-if="rowState(row) === '质检中' && row.draft" class="tiny muted2">草稿 {{ (row.draft.at || '').slice(-5) }}</div>
            <div v-else-if="row.stockLoc" class="tiny muted2">{{ row.stockLoc }}</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="152" fixed="right">
          <template #default="{ row }">
            <template v-if="row.status === '待检'">
              <el-button v-if="rowState(row) === '质检中'" size="small" type="primary" plain :disabled="!d.can('iqc.inspect')" @click.stop="open(row)">继续检验</el-button>
              <el-button v-else size="small" type="primary" :disabled="!d.can('iqc.inspect')" @click.stop="open(row)">检验</el-button>
              <el-button size="small" text type="danger" :disabled="!d.can('iqc.inspect')" @click.stop="voidRow(row)">作废</el-button>
            </template>
            <template v-else>
              <el-button v-if="canStock(row)" size="small" type="success" plain @click.stop="openStock(row)">{{ row.status === '冻结待处理' ? '隔离入库' : '入库' }}</el-button>
              <el-button size="small" @click.stop="open(row)">查看</el-button>
            </template>
          </template>
        </el-table-column>
        <template #empty><div class="center muted" style="padding:30px">没有符合条件的检验单</div></template>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    一次到货按「送货明细行」拆单 —— 一张送货单可能生成多张 IQC 单，因为每颗料的检验方案不同。
  </div>

  <StockInDialog v-model="stockDialog" :order="stockOrder" />

  <!-- 开检前先定检验方式 -->
  <el-dialog v-model="modeDialog" title="检验方式" width="420px">
    <template v-if="modeOrder">
      <div class="tiny muted2" style="margin-bottom:8px">
        {{ modeOrder.no }} · {{ modeOrder.productCode }} · 来料 {{ modeOrder.qty }} {{ unitOf(modeOrder) }}
        · AQL 建议抽 {{ modeOrder.sampleQty }}
      </div>
      <div style="margin-bottom:8px">
        <div class="tiny muted2" style="margin-bottom:4px">检验员</div>
        <el-select v-model="inspectName" size="small" style="width:160px">
          <el-option v-for="s in d.staff.filter(x => x.role === '质检员')" :key="s.id" :label="s.name" :value="s.name" />
        </el-select>
      </div>
      <el-radio-group v-model="mode">
        <el-radio-button value="抽检">抽检</el-radio-button>
        <el-radio-button value="全检">全检</el-radio-button>
        <el-radio-button value="免检">免检</el-radio-button>
      </el-radio-group>
      <div v-if="mode === '抽检'" style="margin-top:10px">
        <div class="tiny muted2" style="margin-bottom:4px">抽检数量</div>
        <el-input-number v-model="sampleN" :min="1" :max="modeOrder.qty" :step="1" style="width:160px" />
      </div>
      <div v-if="mode === '全检'" class="tiny warn-txt" style="margin-top:10px">
        全检：实际检验数 = 来料数 {{ modeOrder.qty }} {{ unitOf(modeOrder) }}
      </div>
      <div v-if="mode === '免检'" style="margin-top:10px">
        <div class="tiny muted2" style="margin-bottom:4px">免检原因（必填）</div>
        <el-input v-model="exemptReason" placeholder="如：包材辅料，历史批次稳定" />
        <div class="tiny warn-txt" style="margin-top:6px">免检会直接放行该检验单，之后由仓库入库，不可撤回。</div>
      </div>
    </template>
    <template #footer>
      <el-button size="small" @click="modeDialog = false">取消</el-button>
      <el-button size="small" type="primary" @click="startInspect">{{ mode === '免检' ? '免检放行' : '开始检验' }}</el-button>
    </template>
  </el-dialog>
</template>
