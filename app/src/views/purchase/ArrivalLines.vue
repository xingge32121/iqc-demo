<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import MatchDialog from '../../components/MatchDialog.vue'
import ProductThumb from '../../components/ProductThumb.vue'
import SourceConfirmDialog from '../../components/SourceConfirmDialog.vue'

const d = useDemo()
const router = useRouter()

const tab = ref('全部')
const kw = ref('')

/* 一行 = 一个产品项次（把收货单头平铺到每行） */
const rows = computed(() => d.deliveries.flatMap(dv => (dv.lines || []).map(l => {
  const fromSplits = (l.splits || []).map(s => d.iqcOrders.find(o => o.no === s.iqcNo)).filter(Boolean)
  const iqcList = fromSplits.length ? fromSplits : d.iqcOrders.filter(o => o.arrivalNo === dv.no && o.lineNo === l.ln)
  return { delivery: dv, line: l, iqcList }
})))

const isSupplier = (dv) => (dv.sourceType || '供应商送货') === '供应商送货'

/* 行状态：收货异常优先，其次看匹配 / 检验进度 */
function stateOf (r) {
  const l = r.line
  if (l.exceptionStatus === '待处理') return '收货异常'
  if (l.exceptionStatus === '已退货') return '已退货'
  if (!isSupplier(r.delivery)) return r.delivery.sourceType === '待确认' ? '来源待确认' : '无需匹配'
  if (l.matchStatus !== '已匹配') return '待匹配'
  const o = r.iqcList[0]
  if (!o) return '待检验'
  if (o.status !== '待检') return '已检验'
  return o.draft ? '检验中' : '待检验'
}

const TABS = ['全部', '待匹配', '待检验', '检验中', '已检验', '收货异常']
const countOf = (t) => (t === '全部' ? rows.value.length : rows.value.filter(r => stateOf(r) === t).length)
/* 行状态的颜色：和顶部 Tab 同一套口径 */
const stateCls = (s) => ({
  待匹配: 'b-warn', 待检验: 'b-gray', 检验中: 'b-warn', 已检验: 'b-ok',
  收货异常: 'b-ng', 来源待确认: 'b-warn', 无需匹配: 'b-gray', 已退货: 'b-gray'
}[s] || 'b-gray')

const view = computed(() => rows.value.filter(r => {
  if (tab.value !== '全部' && stateOf(r) !== tab.value) return false
  const k = kw.value.trim()
  if (!k) return true
  const dv = r.delivery
  const l = r.line
  return dv.no.includes(k) || (l.rawName || '').includes(k) || (l.spec || '').includes(k) ||
    (l.productCode || '').includes(k) || (l.lot || '').includes(k) ||
    ((d.suppliersByCode[dv.supplierCode] || {}).name || dv.sourceName || dv.supplierText || '').includes(k)
}))

const supOf = (dv) => d.suppliers.find(s => s.code === dv.supplierCode) || null
const partyText = (dv) => {
  const s = supOf(dv)
  return (s && (s.short || s.name)) || dv.sourceName || dv.supplierText || dv.sourceType || '未填写'
}
const buyerOf = (r) => (supOf(r.delivery) || {}).buyer || (r.iqcList[0] || {}).buyer || '—'
const productOf = (l) => d.productsByCode[l.productCode] || null
const statusText = (l) => (l.abnormal && l.abnormal !== '无') || l.exceptionNo ? '异常' : '正常'
const opinionOf = (l) => ({
  待处理: '待确认', 已转待检: '已接收', 让步接收: '让步接收', 已退货: '退回'
}[l.exceptionStatus] || '')
const poText = (l) => {
  const n = (l.splits || []).length
  if (n > 1) return `${l.poNo} 等 ${n} 单`
  return l.poNo || '—'
}

/* 采购订单行上的价格 / 数量 */
const poLineOf = (l) => {
  const po = d.purchaseOrders.find(p => p.no === l.poNo)
  return po ? po.lines.find(x => x.ln === l.poLineNo) : null
}
const rateOf = (l) => {
  const pl = poLineOf(l)
  return pl ? (pl.taxRate ?? 13) : null
}
const inclOf = (l) => {
  const pl = poLineOf(l)
  return pl ? pl.price : null
}
const exclOf = (l) => {
  const v = inclOf(l)
  return v == null ? null : +(v / (1 + rateOf(l) / 100)).toFixed(2)
}
const poQtyOf = (l) => { const pl = poLineOf(l); return pl ? pl.qty : null }
const arrivedOf = (l) => { const pl = poLineOf(l); return pl ? (pl.arrivedQty || 0) : null }
const remainPoOf = (l) => { const pl = poLineOf(l); return pl ? Math.max(0, pl.qty - (pl.arrivedQty || 0)) : null }
const batchAmountOf = (l) => {
  const v = inclOf(l)
  return v == null ? null : +((l.qty || 0) * v).toFixed(2)
}
const poAmountOf = (l) => { const pl = poLineOf(l); return pl ? +(pl.qty * pl.price).toFixed(2) : null }
/* 本批合格入库数量 = 该行检验单对应的入库记录合计 */
const stockedQtyOf = (r) => {
  const nos = new Set((r.iqcList || []).map(o => o.no))
  return d.stocks.filter(st => nos.has(st.iqcNo)).reduce((n, st) => n + (+st.qty || 0), 0)
}
const dash = v => (v === null || v === undefined ? '—' : v)
const iqcText = (r) => r.iqcList.map(o => o.no).join(' / ')

/* ---------- 行匹配 ---------- */
const dialog = ref(false)
const active = ref(null)
const activeDelivery = ref(null)
const sourceDialog = ref(false)
function openMatch (r) {
  const sug = d.suggestions(r.delivery.no).find(x => x.line.ln === r.line.ln)
  if (!sug) return
  activeDelivery.value = r.delivery
  active.value = sug
  dialog.value = true
  if (!r.delivery.supplierCode && r.delivery.lines.length > 1) {
    ElMessage.info(`本单共 ${r.delivery.lines.length} 行，供应商按整单认领`)
  }
}
function onMatched (res) {
  const list = (res && res.iqcs) || []
  if (!list.length) return ElMessage.warning('没有生成检验单')
  ElMessage.success(list.length > 1
    ? `已拆成 ${list.length} 张检验单：${list.map(x => x.no).join('、')}`
    : `已匹配并生成检验单 ${list[0].no}`)
}
function goInspect (r) {
  /* 与到货主表一致：先进 IQC 列表，由列表统一开检 */
  router.push('/iqc/list')
}
function openDelivery (r) {
  router.push({ path: '/purchase/match', query: { no: r.delivery.no } })
}
function handleException (r) {
  router.push({ path: '/purchase/receiving', query: { no: r.delivery.no, ln: r.line.ln } })
}
</script>

<template>
  <div class="page-head">
    <h2>到货明细</h2>
    <span class="desc">一行一个产品项次 · 平铺收货单信息 · 匹配和检验都在这里完成</span>
    <span class="spacer" />
    <el-input v-model="kw" size="small" placeholder="单号 / 品名 / 料号 / 供应商 / LOT" style="width:230px" clearable />
  </div>

  <div class="panel">
    <div class="panel-h">
      <b>明细</b>
      <span class="chip">{{ view.length }} 行</span>
      <span class="spacer" />
      <el-radio-group v-model="tab" size="small">
        <el-radio-button v-for="t in TABS" :key="t" :value="t">{{ t }} {{ countOf(t) }}</el-radio-button>
      </el-radio-group>
    </div>
    <div class="panel-b flush">
      <el-table :data="view" size="small">
        <el-table-column label="收货单号" width="122" fixed>
          <template #default="{ row }">
            <span class="mono tiny link" @click="openDelivery(row)">{{ row.delivery.no }}</span>
            <div class="tiny muted2">{{ row.delivery.date }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="86" fixed>
          <template #default="{ row }">
            <span class="b" :class="stateCls(stateOf(row))">{{ stateOf(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="供应商 / 来源" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="tiny">{{ partyText(row.delivery) }}</span>
            <div v-if="row.delivery.sourceType && row.delivery.sourceType !== '供应商送货'" class="tiny muted2">{{ row.delivery.sourceType }}</div>
          </template>
        </el-table-column>
        <el-table-column label="送货单号" width="124">
          <template #default="{ row }">
            <span class="mono tiny">{{ row.delivery.supplierNoteNo || row.delivery.sourceDocNo || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="收货仓库" width="80">
          <template #default="{ row }"><span class="tiny">{{ row.delivery.warehouse || '东莞仓' }}</span></template>
        </el-table-column>
        <el-table-column label="收料员" width="66">
          <template #default="{ row }"><span class="tiny">{{ row.delivery.receiver || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="收货名称" min-width="210">
          <template #default="{ row }">
            <div>{{ row.line.rawName }}</div>
            <div v-if="productOf(row.line)" class="tiny muted2">{{ productOf(row.line).name }}</div>
          </template>
        </el-table-column>
        <el-table-column label="产品编号" width="140">
          <template #default="{ row }"><span class="mono tiny">{{ row.line.productCode || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="产品图片" width="64" align="center">
          <template #default="{ row }">
            <ProductThumb v-if="row.line.productCode" :code="row.line.productCode" :src="(productOf(row.line) || {}).image" :size="30" />
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="规格型号" width="140" show-overflow-tooltip>
          <template #default="{ row }"><span class="tiny">{{ row.line.spec || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="单位" width="52">
          <template #default="{ row }">{{ row.line.unit }}</template>
        </el-table-column>
        <el-table-column label="送 / 收" width="86" align="right">
          <template #default="{ row }">
            <span class="tiny muted2">{{ row.line.sentQty }} /</span> <b>{{ row.line.qty }}</b>
          </template>
        </el-table-column>
        <el-table-column label="批次 LOT" width="100">
          <template #default="{ row }"><span class="mono tiny">{{ row.line.lot || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="货物状态" width="80">
          <template #default="{ row }">
            <span class="b" :class="statusText(row.line) === '异常' ? 'b-ng' : 'b-ok'">{{ statusText(row.line) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="存放区域" width="78">
          <template #default="{ row }"><span class="tiny">{{ row.line.storeArea || row.delivery.storeArea || '待检区' }}</span></template>
        </el-table-column>
        <el-table-column label="存放标识" width="82">
          <template #default="{ row }"><span class="mono tiny">{{ row.line.storeTag || row.delivery.storeTag }}</span></template>
        </el-table-column>
        <el-table-column label="异常处理" width="118">
          <template #default="{ row }">
            <template v-if="row.line.exceptionNo">
              <span class="mono tiny">{{ row.line.exceptionNo }}</span>
              <div class="tiny muted2">{{ row.line.exceptionStatus }}</div>
            </template>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="处理意见" width="96" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="tiny">{{ opinionOf(row.line) || '—' }}</span>
            <div v-if="row.line.exceptionRemark" class="tiny muted2">{{ row.line.exceptionRemark }}</div>
          </template>
        </el-table-column>
        <el-table-column label="关联采购订单" width="118">
          <template #default="{ row }"><span class="mono tiny">{{ poText(row.line) }}</span></template>
        </el-table-column>
        <el-table-column label="采购数量" width="80" align="right">
          <template #default="{ row }">{{ dash(poQtyOf(row.line)) }}</template>
        </el-table-column>
        <el-table-column label="税率" width="58" align="right">
          <template #default="{ row }">{{ rateOf(row.line) == null ? '—' : rateOf(row.line) + '%' }}</template>
        </el-table-column>
        <el-table-column label="未税价" width="78" align="right">
          <template #default="{ row }"><span class="mono tiny">{{ dash(exclOf(row.line)) }}</span></template>
        </el-table-column>
        <el-table-column label="含税价" width="78" align="right">
          <template #default="{ row }"><span class="mono tiny">{{ dash(inclOf(row.line)) }}</span></template>
        </el-table-column>
        <el-table-column label="价税合计" width="94" align="right">
          <template #default="{ row }">{{ dash(poAmountOf(row.line)) }}</template>
        </el-table-column>
        <el-table-column label="本批金额" width="90" align="right">
          <template #default="{ row }">{{ dash(batchAmountOf(row.line)) }}</template>
        </el-table-column>
        <el-table-column label="累计到货" width="82" align="right">
          <template #default="{ row }">{{ dash(arrivedOf(row.line)) }}</template>
        </el-table-column>
        <el-table-column label="剩余未交" width="82" align="right">
          <template #default="{ row }">
            <span :class="remainPoOf(row.line) ? 'warn-txt' : 'muted2'">{{ dash(remainPoOf(row.line)) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="合格入库" width="82" align="right">
          <template #default="{ row }">{{ stockedQtyOf(row) }}</template>
        </el-table-column>
        <el-table-column label="采购员" width="64">
          <template #default="{ row }"><span class="tiny">{{ buyerOf(row) }}</span></template>
        </el-table-column>
        <el-table-column label="采购跟单" width="70">
          <template #default="{ row }"><span class="tiny">{{ buyerOf(row) }}</span></template>
        </el-table-column>
        <el-table-column label="检验单号" width="130">
          <template #default="{ row }">
            <span v-if="iqcText(row)" class="mono tiny">{{ iqcText(row) }}</span>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <template v-if="stateOf(row) === '收货异常'">
              <el-button size="small" type="danger" plain @click="handleException(row)">处理</el-button>
            </template>
            <template v-else-if="stateOf(row) === '来源待确认'">
              <el-button size="small" type="warning" plain @click="sourceDialog = true">确认来源</el-button>
            </template>
            <template v-else-if="isSupplier(row.delivery)">
              <el-button v-if="row.line.matchStatus !== '已匹配'" size="small" type="primary" plain @click="openMatch(row)">匹配</el-button>
              <template v-else-if="d.can('iqc.inspect')">
                <el-button v-if="row.iqcList[0] && row.iqcList[0].status === '待检'" size="small" type="success" plain @click="goInspect(row)">去检验</el-button>
                <el-button v-else-if="row.iqcList[0]" size="small" @click="goInspect(row)">查看</el-button>
                <span v-else class="muted2 tiny">—</span>
              </template>
              <span v-else class="b" :class="stateCls(stateOf(row))">{{ stateOf(row) }}</span>
            </template>
            <span v-else class="muted2 tiny">无需匹配</span>
          </template>
        </el-table-column>
        <template #empty><div class="center muted" style="padding:30px">没有符合条件的明细</div></template>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    匹配在明细行完成：一行货可拆到多张采购订单，但必须同一供应商、同一产品，数量合计 = 到货数；供应商按收货单整单认领。
  </div>

  <MatchDialog
    v-model="dialog"
    :row="active"
    :delivery-no="activeDelivery ? activeDelivery.no : ''"
    :supplier-text="activeDelivery ? (activeDelivery.supplierText || activeDelivery.sourceName) : ''"
    @done="onMatched"
  />

  <SourceConfirmDialog v-model="sourceDialog" />
</template>
