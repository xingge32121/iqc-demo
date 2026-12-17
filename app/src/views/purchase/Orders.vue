<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import ProductThumb from '../../components/ProductThumb.vue'
import { poProgress, poStateB } from '../../domain/purchase.js'

const d = useDemo()
const route = useRoute()
const router = useRouter()
const keyword = ref('')
const status = ref('全部')
const showCreate = ref(false)
const creating = reactive({ supplierCode: '', productCode: '', qty: 100, price: 10, taxRate: 13 })
const syncing = ref(false)

/* 订单行汇总：price 是含税单价 */
function enrich (po) {
  const qty = po.lines.reduce((n, l) => n + l.qty, 0)
  const arrived = po.lines.reduce((n, l) => n + (l.arrivedQty || 0), 0)
  const amount = po.lines.reduce((n, l) => n + l.qty * l.price, 0)
  const amountExcl = po.lines.reduce((n, l) => n + l.qty * l.price / (1 + (l.taxRate ?? 13) / 100), 0)
  const sup = d.suppliersByCode[po.supplierCode] || {}
  return {
    ...po, qty, arrived, remain: qty - arrived, amount, amountExcl, taxAmount: amount - amountExcl,
    supplierName: sup.name || po.supplierCode
  }
}

/* 订单进度：到货主状态 + 质检/入库进度（派生显示，不写回单据） */
const progOf = (po) => poProgress(po, d.iqcOrders, d.stocks, d.returns || [], d.exceptions)

const rows = computed(() => {
  return d.purchaseOrders.map(enrich).filter(r => {
    const kw = keyword.value.trim()
    const okKw = !kw || r.no.includes(kw) || r.supplierName.includes(kw)
    const okSt = status.value === '全部' || progOf(r).state === status.value
    return okKw && okSt
  })
})

/* 有 /:no 就是详情页，刷新、深链都能打开 */
const detail = computed(() => {
  const no = route.params.no
  if (!no) return null
  const po = d.purchaseOrders.find(p => p.no === no)
  return po ? enrich(po) : null
})

const relatedDeliveries = computed(() => {
  if (!detail.value) return []
  /* 一行货拆多张 PO 时，行上的 poNo 只保留第一段；后面的 PO 要看 splits 才能找到同一张送货单 */
  return d.deliveries.filter(dv => dv.lines.some(l =>
    l.poNo === detail.value.no || (l.splits || []).some(s => s.poNo === detail.value.no)
  ))
})

/* 关联送货单展开后，只列真正挂到当前 PO 的明细行（兼容拆单 splits） */
const relatedLinesOf = (dv) => (dv.lines || []).filter(l =>
  detail.value && (l.poNo === detail.value.no || (l.splits || []).some(s => s.poNo === detail.value.no))
)

/* 到货 / 检验 / 入库链路：按订单行把每段到货展开 */
const requestOf = (poNo, poLineNo) => {
  const list = d.iqcOrders.filter(o => o.poNo === poNo && o.poLineNo === poLineNo)
  return list.find(o => o.requestStatus && o.requestStatus !== '已驳回') ||
    list.find(o => o.requestStatus === '已驳回') || list[0] || null
}
const arrivalSegments = computed(() => {
  if (!detail.value) return []
  const out = []
  d.deliveries.forEach(dv => (dv.lines || []).forEach(l => {
    const segs = (l.splits && l.splits.length)
      ? l.splits
      : (l.poNo ? [{ poNo: l.poNo, poLineNo: l.poLineNo, qty: l.qty, iqcNo: '' }] : [])
    segs.forEach(s => {
      if (s.poNo !== detail.value.no) return
      const req = requestOf(s.poNo, s.poLineNo) ||
        d.iqcOrders.find(o => o.arrivalNo === dv.no && o.lineNo === l.ln) || null
      const stocked = d.stocks.filter(st => st.iqcNo === (req ? req.no : '')).reduce((n, st) => n + (+st.qty || 0), 0)
      const poLine = detail.value.lines.find(x => x.ln === s.poLineNo)
      const price = poLine ? poLine.price : (l.price || 0)
      out.push({
        key: [dv.no, l.ln, s.poNo, s.poLineNo].join('#'),
        poLineNo: s.poLineNo,
        deliveryNo: dv.no,
        date: dv.date,
        lot: l.lot || '',
        qty: +s.qty || 0,
        amount: +((+s.qty || 0) * price).toFixed(2),
        iqcNo: req ? (req.inspectNo || req.no) : '',
        iqcStatus: req
          ? (req.requestStatus === '待审核' ? '待审核'
            : req.requestStatus === '已驳回' ? '已驳回'
              : req.requestStatus === '已完成' ? req.status
                : req.status)
          : '未申请',
        stocked
      })
    })
  }))
  return out.sort((a, b) => a.poLineNo - b.poLineNo || String(a.date).localeCompare(String(b.date)))
})
const stockedTotal = computed(() => arrivalSegments.value.reduce((n, s) => n + s.stocked, 0))
const segmentsOfLine = (ln) => arrivalSegments.value.filter(s => s.poLineNo === ln)
const stockedOfLine = (ln) => segmentsOfLine(ln).reduce((n, s) => n + s.stocked, 0)
const statusB = s => ({
  待检: 'b-warn', 待审核: 'b-warn', 已驳回: 'b-ng', 未申请: 'b-gray',
  已放行: 'b-ok', 已入库: 'b-info', 让步放行: 'b-info', 冻结待处理: 'b-ng', 已退货: 'b-gray'
}[s] || 'b-gray')

/* ---------- 申请质检：按订单行申请，申请单由采购经理审核 ---------- */

/* 关联到货单：拍平成「到货单 × 明细行」，不再折叠 */
const deliveryLineRows = computed(() => relatedDeliveries.value.flatMap(dv =>
  relatedLinesOf(dv).map(l => ({ dv, l }))
))

/* ---------- 详情页下方 tab：到货 / 申请 / 完成 / 入库 ---------- */
const detailTab = ref('deliveries')
const myIqc = computed(() => (detail.value ? d.iqcOrders.filter(o => o.poNo === detail.value.no) : []))
const myRequests = computed(() => myIqc.value.filter(o => o.requestStatus))
const myDone = computed(() => myIqc.value.filter(o =>
  o.requestStatus === '已完成' || o.inspectNo || (!o.requestStatus && o.status !== '待检')))
/* 入库申请和入库单合并成一张表：申请 → 已入库 */
const stockRows = computed(() => {
  const keys = new Set(myIqc.value.flatMap(o => [o.no, o.inspectNo].filter(Boolean)))
  const reqs = (d.stockRequests || []).filter(r => keys.has(r.iqcNo))
  const stocks = d.stocks.filter(st => keys.has(st.iqcNo))
  const docOf = (id) => {
    const o = myIqc.value.find(x => x.no === id || x.inspectNo === id)
    return o ? (o.inspectNo || o.no) : id
  }
  const rows = reqs.map(r => ({ req: r, stock: stocks.find(st => st.no === r.stockNo) || null }))
  stocks.forEach(st => {
    if (!rows.some(x => x.stock && x.stock.no === st.no)) rows.push({ req: null, stock: st })
  })
  /* 来源检验单统一显示 IQC 号（新流程内部存的是 SQ 申请单号） */
  return rows.map(x => ({ ...x, docNo: x.stock ? docOf(x.stock.iqcNo) : docOf(x.req.iqcNo) }))
})
/* 已退货：按已实退的退货单汇总到订单行 */
const returnLineNo = (r) => {
  const o = myIqc.value.find(x => x.no === r.iqcNo || x.inspectNo === r.iqcNo)
  if (o) return o.poNo === detail.value.no ? o.poLineNo : null
  /* 历史异常没有对应的检验单：按异常单的采购订单 + 料号归行 */
  const ex = d.exceptions.find(e => e.no === r.exceptionNo)
  if (!ex || ex.orderNo !== detail.value.no) return null
  const line = detail.value.lines.find(l => l.productCode === ex.productCode)
  return line ? line.ln : null
}
const returnedOfLine = (ln) => (d.returns || [])
  .filter(r => r.status === '已退货' && returnLineNo(r) === ln)
  .reduce((n, r) => n + (+r.returnedQty || +r.qty || 0), 0)
const returnRows = computed(() => (d.returns || []).filter(r => returnLineNo(r) !== null))
const returnB = s => ({ 待审核: 'b-warn', 已驳回: 'b-ng', 待退货: 'b-warn', 已退货: 'b-gray' }[s] || 'b-gray')
const reqB = s => (s === '待审核' ? 'b-warn' : s === '已审核' ? 'b-ok' : s === '已驳回' ? 'b-ng' : 'b-gray')
const resultCls = r => (r === '合格' ? 'b-ok' : r === '不合格' ? 'b-ng' : 'b-warn')

function open (row) {
  router.push('/purchase/orders/' + row.no)
}
function back () {
  router.push('/purchase/orders')
}

async function sync () {
  syncing.value = true
  await d.syncMaster()
  syncing.value = false
  ElMessage.success('已从 ERP 同步采购订单与主数据')
}

function create () {
  if (!creating.supplierCode || !creating.productCode) return ElMessage.warning('请选择供应商与料号')
  const max = d.purchaseOrders.reduce((m, p) => Math.max(m, +p.no.replace(/\D/g, '').slice(-4)), 0)
  d.purchaseOrders.unshift({
    no: 'PO261209' + String(max + 1).padStart(4, '0'),
    org: '仁昊伟业', date: '2026-12-09 09:20:00', supplierCode: creating.supplierCode,
    payType: '月结', currency: '人民币', creator: 'admin002', buyer: d.currentUser, follower: '王小明',
    status: '待收货', expectDate: '2026-12-12',
    lines: [{ ln: 1, productCode: creating.productCode, qty: +creating.qty, price: +creating.price, taxRate: +creating.taxRate || 13, arrivedQty: 0 }]
  })
  showCreate.value = false
  ElMessage.success('采购订单已创建，等待到货')
}

const money = n => (n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
</script>

<template>
  <div class="page-head">
    <h2>采购订单</h2>
    <span class="desc">{{ detail ? detail.no : '来自 ERP · 到货匹配要对着这张单收货' }}</span>
    <span class="spacer" />
    <template v-if="detail">
      <el-button size="small" @click="back">← 返回列表</el-button>
    </template>
    <template v-else-if="!route.params.no">
      <el-input v-model="keyword" placeholder="单据编号 / 供应商" size="small" style="width:200px" clearable>
        <template #prefix><el-icon><Search /></el-icon></template>
      </el-input>
      <el-select v-model="status" size="small" style="width:110px">
        <el-option v-for="s in ['全部', '待收货', '部分到货', '已到货', '已完成']" :key="s" :label="s" :value="s" />
      </el-select>
      <el-button size="small" :loading="syncing" @click="sync"><el-icon><Refresh /></el-icon> 同步 ERP</el-button>
      <el-button size="small" type="primary" :disabled="!d.can('po.create')" @click="showCreate = true">
        <el-icon><Plus /></el-icon> 新建采购订单
      </el-button>
    </template>
  </div>

  <template v-if="!detail && !route.params.no">
  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="rows" size="small" @row-click="open" style="cursor:pointer">
        <el-table-column type="index" label="序号" width="52" />
        <el-table-column prop="no" label="单据编号" width="140">
          <template #default="{ row }"><span class="mono link">{{ row.no }}</span></template>
        </el-table-column>
        <el-table-column prop="org" label="业务组织" width="86" />
        <el-table-column prop="date" label="单据日期" width="140" />
        <el-table-column label="供应商名称" min-width="200">
          <template #default="{ row }">
            {{ row.supplierName }}
            <span v-if="row.supplierCode === 'GYS261127001'" class="chip" style="margin-left:4px">战略</span>
          </template>
        </el-table-column>
        <el-table-column prop="payType" label="付款方式" width="86" />
        <el-table-column prop="buyer" label="采购员" width="70" />
        <el-table-column prop="follower" label="跟单" width="70" />
        <el-table-column prop="qty" label="采购量" width="72" align="right" />
        <el-table-column label="价税合计" width="104" align="right">
          <template #default="{ row }">¥{{ money(row.amount) }}</template>
        </el-table-column>
        <el-table-column prop="currency" label="币种" width="62" />
        <el-table-column label="未到数量" width="80" align="right">
          <template #default="{ row }">
            <span :class="row.remain ? 'warn-txt' : 'muted2'">{{ row.remain }}</span>
          </template>
        </el-table-column>
        <el-table-column label="未税合计" width="104" align="right">
          <template #default="{ row }">¥{{ money(row.amountExcl) }}</template>
        </el-table-column>
        <el-table-column prop="expectDate" label="预计到货" width="98" />
        <el-table-column prop="creator" label="创建人" width="82" />
        <el-table-column label="质检" width="76" align="center">
          <template #default="{ row }"><span class="tiny">{{ progOf(row).qcRows.done }}/{{ progOf(row).qcRows.total }} 行</span></template>
        </el-table-column>
        <el-table-column label="入库" width="96" align="center">
          <template #default="{ row }"><span class="tiny">{{ progOf(row).stock.done }}/{{ progOf(row).stock.total }} 件</span></template>
        </el-table-column>
        <el-table-column label="单据状态" width="86">
          <template #default="{ row }">
            <span class="b" :class="poStateB(progOf(row).state)">{{ progOf(row).state }}</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2" style="margin-top:-4px">
    一箱货可能对应多张采购订单行；到货匹配时逐行挂到 PO 行上，收货数量回写「已到货」，未到数量自动扣减。
  </div>
  </template>

  <!-- 订单详情（独立页面，刷新/深链都能打开） -->
  <template v-if="detail">
    <div class="panel">
      <div class="panel-h">
        <b>采购订单 {{ detail.no }}</b>
        <span class="chip">{{ detail.supplierName }}</span>
        <span class="spacer" />
        <span class="chip">质检 {{ progOf(detail).qcRows.done }}/{{ progOf(detail).qcRows.total }} 行</span>
        <span class="chip">入库 {{ progOf(detail).stock.done }}/{{ progOf(detail).stock.total }} 件</span>
        <span class="b" :class="poStateB(progOf(detail).state)">{{ progOf(detail).state }}</span>
      </div>
      <div class="panel-b">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="供应商" :span="2">{{ detail.supplierName }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <span class="b" :class="poStateB(progOf(detail).state)">{{ progOf(detail).state }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="业务组织">{{ detail.org }}</el-descriptions-item>
        <el-descriptions-item label="单据日期">{{ detail.date }}</el-descriptions-item>
        <el-descriptions-item label="付款方式">{{ detail.payType }}</el-descriptions-item>
        <el-descriptions-item label="预计到货">{{ detail.expectDate }}</el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.creator }}</el-descriptions-item>
        <el-descriptions-item label="采购员">{{ detail.buyer || '李强' }}</el-descriptions-item>
        <el-descriptions-item label="采购跟单">{{ detail.follower || '王小明' }}</el-descriptions-item>
        <el-descriptions-item label="价税合计">¥{{ money(detail.amount) }}</el-descriptions-item>
        <el-descriptions-item label="未税合计">¥{{ money(detail.amountExcl) }}</el-descriptions-item>
        <el-descriptions-item label="税额">¥{{ money(detail.taxAmount) }}</el-descriptions-item>
        <el-descriptions-item label="累计到货">{{ detail.arrived }} / {{ detail.qty }}</el-descriptions-item>
        <el-descriptions-item label="合格入库">{{ stockedTotal }}</el-descriptions-item>
      </el-descriptions>

      <div style="margin:14px 0 8px;font-weight:600">订单明细</div>
      <el-table :data="detail.lines" size="small" border>
        <el-table-column label="图片" width="54" align="center">
          <template #default="{ row }">
            <ProductThumb :code="row.productCode" :src="(d.productsByCode[row.productCode] || {}).image" :size="28" />
          </template>
        </el-table-column>
        <el-table-column prop="ln" label="#" width="42" />
        <el-table-column label="料号" width="150">
          <template #default="{ row }"><span class="mono">{{ row.productCode }}</span></template>
        </el-table-column>
        <el-table-column label="产品名称" min-width="240">
          <template #default="{ row }">{{ (d.productsByCode[row.productCode] || {}).name }}</template>
        </el-table-column>
        <el-table-column prop="qty" label="数量" width="70" align="right" />
        <el-table-column label="单位" width="52">
          <template #default="{ row }">{{ (d.productsByCode[row.productCode] || {}).unit || '个' }}</template>
        </el-table-column>
        <el-table-column label="已到货" width="76" align="right">
          <template #default="{ row }">
            <span :class="row.arrivedQty >= row.qty ? 'ok-txt' : 'warn-txt'">{{ row.arrivedQty || 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已申请" width="70" align="right">
          <template #default="{ row }">{{ d.poLineRequested(detail.no, row.ln) }}</template>
        </el-table-column>
        <el-table-column label="已入库" width="70" align="right">
          <template #default="{ row }">{{ stockedOfLine(row.ln) }}</template>
        </el-table-column>
        <el-table-column label="已退货" width="70" align="right">
          <template #default="{ row }"><span class="muted2">{{ returnedOfLine(row.ln) }}</span></template>
        </el-table-column>
        <el-table-column label="批次" width="62" align="center">
          <template #default="{ row }">
            <span v-if="segmentsOfLine(row.ln).length" class="b b-info">{{ segmentsOfLine(row.ln).length }} 批</span>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="未到" width="62" align="right">
          <template #default="{ row }">{{ row.qty - (row.arrivedQty || 0) }}</template>
        </el-table-column>
        <el-table-column label="税率" width="58" align="right">
          <template #default="{ row }">{{ row.taxRate ?? 13 }}%</template>
        </el-table-column>
        <el-table-column label="未税价" width="76" align="right">
          <template #default="{ row }">¥{{ (row.price / (1 + (row.taxRate ?? 13) / 100)).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column label="含税价" width="76" align="right">
          <template #default="{ row }">¥{{ row.price.toFixed(2) }}</template>
        </el-table-column>
        <el-table-column label="价税合计" width="96" align="right">
          <template #default="{ row }">¥{{ money(row.qty * row.price) }}</template>
        </el-table-column>
      </el-table>

      <el-tabs v-model="detailTab" style="margin-top:14px">
        <el-tab-pane :label="`关联到货单 ${relatedDeliveries.length}`" name="deliveries">
          <el-table :data="deliveryLineRows" size="small" border>
            <el-table-column label="收货单号" width="140">
              <template #default="{ row }"><span class="mono">{{ row.dv.no }}</span></template>
            </el-table-column>
            <el-table-column label="到货日期" width="100">
              <template #default="{ row }">{{ row.dv.date }}</template>
            </el-table-column>
            <el-table-column label="供应商单号" width="130">
              <template #default="{ row }">{{ row.dv.supplierNoteNo || '—' }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <span class="b" :class="row.dv.status === '已匹配' ? 'b-ok' : 'b-warn'">{{ row.dv.status }}</span>
              </template>
            </el-table-column>
            <el-table-column label="行#" width="46">
              <template #default="{ row }">{{ row.l.ln }}</template>
            </el-table-column>
            <el-table-column label="品名" min-width="150">
              <template #default="{ row }">{{ row.l.rawName || '—' }}</template>
            </el-table-column>
            <el-table-column label="料号" width="140">
              <template #default="{ row }"><span class="mono tiny">{{ row.l.spec || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="送货数" width="76" align="right">
              <template #default="{ row }">{{ row.l.sentQty || 0 }}</template>
            </el-table-column>
            <el-table-column label="实收" width="76" align="right">
              <template #default="{ row }">{{ row.l.qty || 0 }}</template>
            </el-table-column>
            <el-table-column label="单位" width="52">
              <template #default="{ row }">{{ row.l.unit || '个' }}</template>
            </el-table-column>
            <el-table-column label="LOT" width="100">
              <template #default="{ row }"><span class="mono tiny">{{ row.l.lot || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="匹配 PO 行" min-width="150">
              <template #default="{ row }">
                <template v-if="(row.l.splits || []).some(s => s.poNo === detail.no)">
                  <span v-for="(s, si) in row.l.splits.filter(x => x.poNo === detail.no)" :key="si" class="mono tiny" style="margin-right:6px">
                    {{ s.poNo }}#{{ s.poLineNo }} ×{{ s.qty }}
                  </span>
                </template>
                <span v-else class="mono tiny">{{ row.l.poNo || '—' }}#{{ row.l.poLineNo || '' }}</span>
              </template>
            </el-table-column>
            <template #empty>
              <div class="center muted" style="padding:16px">还没有送货单挂到这张订单</div>
            </template>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="`质检申请单 ${myRequests.length}`" name="requests">
          <el-table :data="myRequests" size="small" border>
            <el-table-column label="申请单号" width="140">
              <template #default="{ row }">
                <span class="mono">{{ row.requestNo || row.no }}</span>
                <div v-if="row.inspectNo" class="tiny muted2">检验单 {{ row.inspectNo }}</div>
              </template>
            </el-table-column>
            <el-table-column label="料号 / 品名" min-width="220">
              <template #default="{ row }">
                <div class="mono small">{{ row.productCode }}</div>
                <div class="tiny muted2">{{ (d.productsByCode[row.productCode] || {}).name || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="数量" width="80" align="right">
              <template #default="{ row }">{{ row.qty }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }"><span class="b" :class="reqB(row.requestStatus)">{{ row.requestStatus }}</span></template>
            </el-table-column>
            <el-table-column label="申请人 / 时间" width="150">
              <template #default="{ row }">
                <div class="tiny">{{ row.requestedBy }}</div>
                <div class="tiny muted2">{{ row.requestedAt }}</div>
              </template>
            </el-table-column>
            <el-table-column label="审核人 / 意见" min-width="170">
              <template #default="{ row }">
                <template v-if="row.auditedBy">
                  <div class="tiny">{{ row.auditedBy }} · {{ row.auditedAt }}</div>
                  <div class="tiny muted2">{{ row.auditRemark || '—' }}</div>
                </template>
                <span v-else class="muted2 tiny">等待审核</span>
              </template>
            </el-table-column>
            <template #empty><div class="center muted" style="padding:16px">没有进行中的质检申请</div></template>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="`质检完成单 ${myDone.length}`" name="done">
          <el-table :data="myDone" size="small" border>
            <el-table-column label="检验单号" width="140">
              <template #default="{ row }"><span class="mono">{{ row.inspectNo || row.no }}</span></template>
            </el-table-column>
            <el-table-column label="申请单号" width="130">
              <template #default="{ row }"><span class="mono tiny">{{ row.requestNo || (row.requestStatus ? row.no : '—') }}</span></template>
            </el-table-column>
            <el-table-column label="料号 / 品名" min-width="220">
              <template #default="{ row }">
                <div class="mono small">{{ row.productCode }}</div>
                <div class="tiny muted2">{{ (d.productsByCode[row.productCode] || {}).name || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="80">
              <template #default="{ row }"><span class="b" :class="resultCls(row.result)">{{ row.result }}</span></template>
            </el-table-column>
            <el-table-column label="合格 / 不良率" width="110" align="right">
              <template #default="{ row }">{{ row.okQty }} / {{ row.rate }}</template>
            </el-table-column>
            <el-table-column label="状态" width="96">
              <template #default="{ row }"><span class="b b-gray">{{ row.status }}</span></template>
            </el-table-column>
            <el-table-column label="完成时间" width="130">
              <template #default="{ row }"><span class="tiny">{{ row.submitAt || '—' }}</span></template>
            </el-table-column>
            <template #empty><div class="center muted" style="padding:16px">还没有完成的检验单</div></template>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="`入库单 ${stockRows.length}`" name="stocks">
          <el-table :data="stockRows" size="small" border>
            <el-table-column label="入库单号" width="130">
              <template #default="{ row }"><span class="mono">{{ row.stock ? row.stock.no : '—' }}</span></template>
            </el-table-column>
            <el-table-column label="入库申请" width="140">
              <template #default="{ row }"><span class="mono tiny">{{ row.req ? row.req.no : '历史入库' }}</span></template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <span class="b" :class="row.stock ? 'b-ok' : row.req.status === '待入库' ? 'b-warn' : 'b-gray'">
                  {{ row.stock ? '已入库' : row.req.status }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="仓库 / 库位" width="180">
              <template #default="{ row }">
                <span class="tiny">{{ row.stock ? row.stock.warehouseName + ' · ' + row.stock.location : '待仓库确认' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="数量" width="80" align="right">
              <template #default="{ row }">{{ row.stock ? row.stock.qty : row.req.qty }}</template>
            </el-table-column>
            <el-table-column label="来源检验单" width="140">
              <template #default="{ row }"><span class="mono tiny">{{ row.docNo }}</span></template>
            </el-table-column>
            <el-table-column label="时间" width="140">
              <template #default="{ row }"><span class="tiny">{{ row.stock ? row.stock.at : row.req.requestedAt }}</span></template>
            </el-table-column>
            <template #empty><div class="center muted" style="padding:16px">还没有入库申请或入库单</div></template>
          </el-table>
        </el-tab-pane>

        <el-tab-pane :label="`关联退货单 ${returnRows.length}`" name="returns">
          <el-table :data="returnRows" size="small" border>
            <el-table-column label="退货申请号" width="140">
              <template #default="{ row }"><span class="mono">{{ row.requestNo }}</span></template>
            </el-table-column>
            <el-table-column label="退货单号" width="130">
              <template #default="{ row }"><span class="mono">{{ row.returnNo || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }"><span class="b" :class="returnB(row.status)">{{ row.status }}</span></template>
            </el-table-column>
            <el-table-column label="来源检验单" width="140">
              <template #default="{ row }"><span class="mono tiny">{{ row.iqcNo || '—' }}</span></template>
            </el-table-column>
            <el-table-column label="料号 / 品名" min-width="200">
              <template #default="{ row }">
                <div class="mono small">{{ row.productCode }}</div>
                <div class="tiny muted2">{{ (d.productsByCode[row.productCode] || {}).name || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="申请数量" width="80" align="right">
              <template #default="{ row }">{{ row.qty }}</template>
            </el-table-column>
            <el-table-column label="实退数量" width="80" align="right">
              <template #default="{ row }">{{ row.status === '已退货' ? row.returnedQty : '—' }}</template>
            </el-table-column>
            <el-table-column label="退货原因" min-width="150" show-overflow-tooltip>
              <template #default="{ row }">{{ row.reason || '—' }}</template>
            </el-table-column>
            <el-table-column label="申请人 / 时间" width="150">
              <template #default="{ row }">
                <div class="tiny">{{ row.requestedBy }}</div>
                <div class="tiny muted2">{{ row.requestedAt }}</div>
              </template>
            </el-table-column>
            <el-table-column label="审核人 / 意见" min-width="160">
              <template #default="{ row }">
                <template v-if="row.auditedBy">
                  <div class="tiny">{{ row.auditedBy }} · {{ row.auditedAt }}</div>
                  <div class="tiny muted2">{{ row.auditRemark || '—' }}</div>
                </template>
                <span v-else class="muted2 tiny">等待审核</span>
              </template>
            </el-table-column>
            <el-table-column label="退货仓库" width="100">
              <template #default="{ row }">{{ row.warehouseName || '—' }}</template>
            </el-table-column>
            <template #empty><div class="center muted" style="padding:16px">还没有退货单</div></template>
          </el-table>
        </el-tab-pane>
      </el-tabs>
      </div>
    </div>
  </template>
  <div v-else-if="route.params.no" class="panel">
    <div class="panel-b center muted">找不到采购订单 {{ route.params.no }}，<span class="link" @click="back">返回列表</span></div>
  </div>

  <!-- 新建订单 -->
  <el-dialog v-model="showCreate" title="新建采购订单" width="520px">
    <el-form label-width="86px">
      <el-form-item label="供应商">
        <el-select v-model="creating.supplierCode" filterable placeholder="选择供应商" style="width:100%">
          <el-option v-for="s in d.suppliers" :key="s.code" :label="`${s.name}（${s.code}）`" :value="s.code" />
        </el-select>
      </el-form-item>
      <el-form-item label="料号">
        <el-select v-model="creating.productCode" filterable placeholder="选择料号" style="width:100%">
          <el-option v-for="p in d.products" :key="p.code" :label="`${p.code} ${p.name}`" :value="p.code" />
        </el-select>
      </el-form-item>
      <el-form-item label="数量">
        <el-input-number v-model="creating.qty" :min="1" :step="100" style="width:160px" />
      </el-form-item>
      <el-form-item label="含税单价">
        <el-input-number v-model="creating.price" :min="0.01" :precision="2" :step="0.5" style="width:160px" />
      </el-form-item>
      <el-form-item label="税率 %">
        <el-input-number v-model="creating.taxRate" :min="0" :max="100" :step="1" style="width:160px" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="showCreate = false">取消</el-button>
      <el-button type="primary" @click="create">创建</el-button>
    </template>
  </el-dialog>
</template>
