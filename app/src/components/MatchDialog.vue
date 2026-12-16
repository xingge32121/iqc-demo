<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../store/demo.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  deliveryNo: { type: String, default: '' },
  row: { type: Object, default: null },
  supplierText: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue', 'done'])
const d = useDemo()

const activePo = ref('')
const checked = reactive({})
const qty = reactive({})
/* 先认供应商，再列出它的全部未收订单行（不评分、不过滤） */
const supCode = ref('')
const supLocked = ref(false)

const line = computed(() => (props.row ? props.row.line : null))
const lineQty = computed(() => (line.value ? line.value.qty : 0))

const supplierOptions = computed(() => {
  const codes = new Set()
  d.purchaseOrders.forEach(po => { if (po.lines.some(l => (l.arrivedQty || 0) < l.qty)) codes.add(po.supplierCode) })
  return d.suppliers.filter(s => codes.has(s.code)).sort((a, b) => a.name.localeCompare(b.name, 'zh'))
})

const candidates = computed(() => {
  if (!supCode.value) return []
  const sup = d.suppliers.find(s => s.code === supCode.value)
  const base = {}
  ;((line.value && line.value.splits) || []).forEach(s => { base[s.poNo + '#' + s.poLineNo] = s.qty })
  const out = []
  d.purchaseOrders.filter(po => po.supplierCode === supCode.value).forEach(po => {
    po.lines.forEach(pl => {
      const product = d.productsByCode[pl.productCode]
      if (!product) return
      const key = po.no + '#' + pl.ln
      const prev = Number(base[key]) || 0
      const remain = Math.max(0, pl.qty - (pl.arrivedQty || 0))
      /* 已收满、又不是本行已挂的订单行，不显示 */
      if (remain <= 0 && !prev) return
      out.push({
        key, poNo: po.no, lineNo: pl.ln, po, pl, product,
        supplierCode: supCode.value, supplierName: sup ? sup.name : '',
        qtyOrdered: pl.qty, arrived: pl.arrivedQty || 0, remain, prev, avail: remain + prev
      })
    })
  })
  return out.sort((a, b) => a.poNo.localeCompare(b.poNo) || a.lineNo - b.lineNo)
})

/* 左栏：按采购订单归组，按单号排序 */
const poCards = computed(() => {
  const map = new Map()
  candidates.value.forEach(c => {
    if (!map.has(c.poNo)) map.set(c.poNo, { poNo: c.poNo, supplierName: c.supplierName, lines: [], remain: 0 })
    const card = map.get(c.poNo)
    card.lines.push(c)
    card.remain += c.remain
  })
  return [...map.values()].sort((a, b) => a.poNo.localeCompare(b.poNo))
})

const activeLines = computed(() => {
  const card = poCards.value.find(p => p.poNo === activePo.value) || poCards.value[0]
  return card ? card.lines : []
})
const activeCard = computed(() => poCards.value.find(p => p.poNo === activePo.value) || poCards.value[0] || null)

/* 已勾选（不管数量）→ 用来做供应商 / 产品一致性约束 */
const picked = computed(() => candidates.value.filter(c => checked[c.key]))
const assigned = computed(() =>
  candidates.value.reduce((n, c) => n + (checked[c.key] ? (Number(qty[c.key]) || 0) : 0), 0)
)
const diff = computed(() => lineQty.value - assigned.value)
const anchor = computed(() => picked.value[0] || null)
const overRows = computed(() => picked.value.filter(c => (Number(qty[c.key]) || 0) > c.avail))

/* 已开检 / 已申请质检 / 旧数据 → 锁死，不许重分配 */
const locked = computed(() => {
  const l = line.value
  if (!l) return true
  if (l.matchStatus === '已匹配' && !(l.splits && l.splits.length)) return true
  if ((l.splits || []).some(s => d.iqcOrders.some(o =>
    o.requestStatus && o.requestStatus !== '已驳回' && o.poNo === s.poNo && o.poLineNo === s.poLineNo))) return true
  return (l.splits || []).some(s => {
    const o = d.iqcOrders.find(x => x.no === s.iqcNo)
    return o && (o.status !== '待检' || o.draft)
  })
})
const lockReason = computed(() => {
  const l = line.value
  if (!l) return ''
  if (l.matchStatus === '已匹配' && !(l.splits && l.splits.length)) return '这是升级前的老数据，点顶部「重置」后可重新分配'
  if ((l.splits || []).some(s => d.iqcOrders.some(o =>
    o.requestStatus && o.requestStatus !== '已驳回' && o.poNo === s.poNo && o.poLineNo === s.poLineNo))) {
    return '该订单行已申请质检，分配已锁定；如需调整请先撤回申请单'
  }
  const os = (l.splits || []).map(s => d.iqcOrders.find(x => x.no === s.iqcNo)).filter(Boolean)
  if (os.some(o => o.draft)) return '这一段已在手机端录了草稿，分配已锁定；如需调整请先作废检验单'
  if (os.some(o => o.status !== '待检')) return '这一段已开始检验，分配已锁定；如需调整请先作废检验单'
  return ''
})

const canSubmit = computed(() =>
  !locked.value && diff.value === 0 && picked.value.length > 0 && picked.value.every(c => (Number(qty[c.key]) || 0) > 0)
)

function init () {
  Object.keys(checked).forEach(k => delete checked[k])
  Object.keys(qty).forEach(k => delete qty[k])
  const l = line.value
  if (!l) return
  const dv = d.deliveries.find(x => x.no === props.deliveryNo)
  const typed = (props.supplierText || '').trim()
  /* 只认「已认领的供应商」或纸单名称与主数据完全一致，不做模糊猜 */
  const exact = typed ? d.suppliers.find(s => s.name === typed || s.short === typed) : null
  supCode.value = (dv && dv.supplierCode) || (exact && exact.code) || ''
  supLocked.value = !!(dv && dv.supplierCode)
  activePo.value = ''

  if (l.splits && l.splits.length) {
    l.splits.forEach(s => {
      const k = s.poNo + '#' + s.poLineNo
      checked[k] = true
      qty[k] = s.qty
    })
    activePo.value = l.splits[0].poNo
  }
}

function onSupplierChange () {
  Object.keys(checked).forEach(k => delete checked[k])
  Object.keys(qty).forEach(k => delete qty[k])
  activePo.value = ''
}

/* 已认领的供应商默认锁定，确需更换时二次确认 */
async function unlockSupplier () {
  const dv = d.deliveries.find(x => x.no === props.deliveryNo)
  const old = d.suppliers.find(s => s.code === (dv || {}).supplierCode)
  try {
    await ElMessageBox.confirm(
      `整单供应商当前是「${old ? old.name : '未认领'}」。更换后本单以新供应商为准；若其它行已匹配到原供应商，系统会拦截。`,
      '更换供应商',
      { confirmButtonText: '更换', cancelButtonText: '取消', type: 'warning' }
    )
    supLocked.value = false
  } catch (e) { /* 取消 */ }
}

watch(() => props.modelValue, v => { if (v) init() })
watch(() => props.row, () => { if (props.modelValue) init() })

function toggleRow (c) {
  if (locked.value) return
  if (checked[c.key]) {
    checked[c.key] = false
    qty[c.key] = 0
    return
  }
  const first = anchor.value
  if (first && c.product.code !== first.product.code) {
    return ElMessage.warning(`该行是 ${c.product.code}，与已选 ${first.product.code} 不一致 —— 一行货只能是一个产品`)
  }
  checked[c.key] = true
  qty[c.key] = Math.min(c.avail, Math.max(0, diff.value))
}

function onQty (c, e) {
  const n = Math.max(0, Math.floor(Number(e.target.value) || 0))
  qty[c.key] = n
}

function grasp () {
  ElMessageBox.confirm(
    '采购订单里没有这个料，需要先在产品主数据里建临时料号。演示版直接提示你去建。',
    '建临时料号', { confirmButtonText: '去建料号', cancelButtonText: '先挂起' }
  ).then(() => ElMessage.info('演示版：请在「产品」页新增料号后重新匹配')).catch(() => {})
}

async function submit () {
  if (locked.value) return ElMessage.warning(lockReason.value)
  if (!picked.value.length) return ElMessage.warning('请先勾选要挂靠的采购订单行')
  if (diff.value !== 0) {
    return ElMessage.warning(diff.value > 0 ? `还有 ${diff.value} 件没有分配` : `分配数量比送货数多了 ${-diff.value} 件`)
  }
  if (overRows.value.length) {
    const txt = overRows.value.map(c => `${c.poNo} 第 ${c.lineNo} 行超交 ${(Number(qty[c.key]) || 0) - c.avail} 件`).join('；')
    try {
      await ElMessageBox.confirm(`${txt}。按超交处理并继续？`, '超交确认', {
        confirmButtonText: '按超交处理', cancelButtonText: '返回修改', type: 'warning'
      })
    } catch (e) { return }
  }
  const r = d.matchLineSplit(props.deliveryNo, line.value.ln, picked.value.map(c => ({
    poNo: c.poNo,
    poLineNo: c.lineNo,
    productCode: c.product.code,
    qty: Number(qty[c.key]) || 0,
    level: '手工匹配'
  })))
  if (r.blocked) {
    const msg = {
      started: '已开始检验，不能重新分配',
      supplier: '所选订单不属于同一个供应商',
      product: '所选订单不是同一个产品'
    }[r.blocked] || '匹配失败，请重试'
    return ElMessage.error(msg)
  }
  emit('done', r)
  emit('update:modelValue', false)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    width="1160px"
    top="5vh"
    class="md-dlg"
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <div class="md-head">
        <div>
          <div class="tiny muted2">选择要挂靠的采购订单行</div>
          <div class="md-line">
            <span class="tiny muted2">送货单第 {{ line ? line.ln : '-' }} 行</span>
            <b>{{ line ? line.rawName : '' }}</b>
            <span class="tiny muted2">× {{ lineQty }}{{ line ? line.unit : '' }}</span>
          </div>
        </div>
        <span style="flex:1" />
        <span class="md-typed" v-if="supplierText">
          供应商手填：<b>{{ supplierText }}</b>
        </span>
      </div>
    </template>

    <div class="md-sup">
      <span class="tiny muted2">认领供应商</span>
      <el-select v-model="supCode" size="small" filterable placeholder="先选供应商" style="width:300px" :disabled="supLocked" @change="onSupplierChange">
        <el-option v-for="s in supplierOptions" :key="s.code" :label="s.name" :value="s.code" />
      </el-select>
      <el-button v-if="supLocked" link type="primary" @click="unlockSupplier">更换供应商</el-button>
      <span v-if="supLocked" class="tiny muted2">已认领，默认不可改</span>
      <span v-else class="tiny muted2">选好后右边列出该供应商全部未收订单行，自己勾</span>
    </div>

    <div v-if="locked" class="md-lock">🔒 {{ lockReason }}</div>

    <div v-if="!supCode" class="md-empty">
      请先选择供应商，再勾选要挂靠的采购订单行。
    </div>

    <div v-else-if="!candidates.length" class="md-empty">
      该供应商没有可收货的采购订单行 —— 需要先建采购订单，或给这行建临时料号。
    </div>

    <div v-else class="md-body">
      <aside class="md-side">
        <div class="md-side-t">采购订单（{{ poCards.length }}）</div>
        <div
          v-for="card in poCards"
          :key="card.poNo"
          class="md-po"
          :class="{ on: activeCard && activeCard.poNo === card.poNo }"
          @click="activePo = card.poNo"
        >
          <div class="md-po-h">
            <span class="mono">{{ card.poNo }}</span>
            <span v-if="card.lines.some(c => checked[c.key])" class="dot-on" />
          </div>
          <div class="md-po-s">{{ card.supplierName }}</div>
          <div class="md-po-m">
            待收 {{ card.remain }} · {{ card.lines.length }} 行
          </div>
        </div>
        <div class="md-side-tip">
          左边是采购订单，右边是它的产品明细。一行货可以拆到多张订单，但必须同一供应商、同一产品，数量合计 = 到货数。
        </div>
      </aside>

      <div class="md-main">
        <div class="md-main-h" v-if="activeCard">
          <span class="mono">{{ activeCard.poNo }}</span>
          <span class="md-main-sup">{{ activeCard.supplierName }}</span>
          <span class="spacer" style="flex:1" />
          <span class="tiny muted2">待收 {{ activeCard.remain }}</span>
        </div>
        <div class="md-scroll">
          <table class="md-tb">
            <thead>
              <tr>
                <th class="c-chk"></th>
                <th>料号 / 品名</th>
                <th class="num">订单量</th>
                <th class="num">已到</th>
                <th class="num">剩余</th>
                <th class="c-qty">本次收货</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in activeLines"
                :key="c.key"
                :class="{ on: checked[c.key], over: (Number(qty[c.key]) || 0) > c.avail && checked[c.key] }"
                @click="toggleRow(c)"
              >
                <td class="c-chk">
                  <input type="checkbox" :checked="!!checked[c.key]" :disabled="locked" @click.stop="toggleRow(c)" />
                </td>
                <td>
                  <div class="mono small">{{ c.product.code }} <span class="tiny muted2">第 {{ c.lineNo }} 行</span></div>
                  <div class="tiny muted2 md-name">{{ c.product.name }}</div>
                </td>
                <td class="num">{{ c.qtyOrdered }}</td>
                <td class="num muted2">{{ c.arrived }}</td>
                <td class="num remain">
                  {{ c.avail }}
                  <div v-if="c.prev" class="tiny muted2">已挂 {{ c.prev }}</div>
                </td>
                <td class="c-qty" @click.stop>
                  <input
                    type="number" min="0" step="1"
                    :value="qty[c.key]"
                    :disabled="!checked[c.key] || locked"
                    @input="onQty(c, $event)"
                  />
                  <span v-if="checked[c.key] && (Number(qty[c.key]) || 0) > c.avail" class="tiny ng-txt">
                    超交 +{{ (Number(qty[c.key]) || 0) - c.avail }}
                  </span>
                </td>
              </tr>
              <tr v-if="!activeLines.length">
                <td colspan="6" class="md-nodata">该订单没有可收货的行</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="md-bar">
          <div class="md-sum">
            <b>已分配 {{ assigned }} / {{ lineQty }} 件</b>
            <span class="tiny muted2" v-if="picked.length">
              · {{ picked.length }} 行 · {{ anchor ? anchor.supplierName : '' }} · {{ anchor ? anchor.product.code : '' }}
            </span>
            <span class="tiny warn-txt" v-if="diff > 0"> · 还剩 {{ diff }} 件未分配</span>
            <span class="tiny ng-txt" v-if="diff < 0"> · 超出送货数 {{ -diff }} 件</span>
          </div>
          <div class="md-acts">
            <el-button size="small" @click="emit('update:modelValue', false)">取消</el-button>
            <el-button size="small" text type="primary" @click="grasp">建临时料号</el-button>
            <el-button size="small" type="primary" :disabled="!canSubmit" @click="submit">
              确认匹配{{ picked.length > 1 ? '（' + picked.length + ' 行）' : '' }}
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
.md-head { display: flex; align-items: center; gap: 12px; }
.md-line { margin-top: 2px; display: flex; align-items: baseline; gap: 6px; }
.md-line b { font-size: 15px; }
.md-typed { font-size: 12px; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 3px 8px; }
.md-typed b { color: #334155; }
.md-sup {
  display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
  padding: 7px 10px; background: #f8fafc; border: 1px solid var(--line); border-radius: 4px;
}
.md-lock {
  margin-bottom: 8px; padding: 7px 10px; border-radius: 4px;
  background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; font-size: 12px;
}
.md-empty { padding: 26px; text-align: center; color: #94a3b8; }
.md-body { display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 10px; height: 56vh; min-height: 340px; }

.md-side { border: 1px solid var(--line); border-radius: 4px; background: #fafbfc; padding: 6px; display: flex; flex-direction: column; overflow: auto; }
.md-side-t { font-size: 11px; color: #94a3b8; padding: 4px 6px 6px; }
.md-po { border: 1px solid var(--line); border-radius: 4px; background: #fff; padding: 7px 9px; margin-bottom: 6px; cursor: pointer; }
.md-po:hover { border-color: #9fd3cc; }
.md-po.on { border-color: var(--brand); background: #f0faf8; box-shadow: inset 3px 0 0 var(--brand); }
.md-po-h { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; }
.dot-on { width: 6px; height: 6px; border-radius: 50%; background: var(--brand); margin-left: auto; }
.md-po-s { font-size: 11.5px; color: #334155; margin-top: 2px; }
.md-po-m { font-size: 11px; color: #94a3b8; margin-top: 2px; }
.md-po-sim { color: #0f766e; margin-left: 4px; }
.md-side-tip { margin-top: auto; padding: 8px 6px; font-size: 11px; line-height: 1.6; color: #94a3b8; }

.md-main { min-width: 0; display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: 4px; overflow: hidden; }
.md-main-h { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--line); background: #f8fafc; font-size: 12px; }
.md-main-sup { color: #334155; }
.md-scroll { flex: 1; overflow: auto; }
.md-tb { width: 100%; border-collapse: collapse; font-size: 12px; }
.md-tb thead th {
  position: sticky; top: 0; z-index: 1; background: #f8fafc; color: #64748b; font-weight: 500;
  text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); white-space: nowrap;
}
.md-tb td { padding: 7px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
.md-tb tbody tr { cursor: pointer; }
.md-tb tbody tr:hover { background: #f8fbfb; }
.md-tb tbody tr.on { background: #f0faf8; }
.md-tb tbody tr.on td:first-child { box-shadow: inset 3px 0 0 var(--brand); }
.md-tb tbody tr.over { background: #fff5f5; }
.md-name { max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.md-tb .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.md-tb .remain { color: #d97706; font-weight: 600; }
.md-tb .c-chk { width: 30px; text-align: center; }
.md-tb .c-qty { width: 104px; }
.md-tb .c-sim { width: 150px; }
.md-tb .c-qty input {
  width: 76px; height: 26px; padding: 0 6px; text-align: right; font-size: 12px;
  border: 1px solid #cbd5e1; border-radius: 3px; outline: none; font-variant-numeric: tabular-nums;
}
.md-tb .c-qty input:focus { border-color: var(--brand); box-shadow: 0 0 0 2px #0f766e22; }
.md-tb .c-qty input:disabled { background: #f8fafc; color: #cbd5e1; }
.md-nodata { text-align: center; color: #94a3b8; padding: 24px 0 !important; }

.md-bar {
  flex: 0 0 auto; border-top: 1px solid var(--line); background: #fafbfc;
  padding: 8px 10px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
}
.md-sum { font-size: 12px; }
.md-acts { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.md-link { background: none; border: 0; color: var(--brand); cursor: pointer; font-size: 12px; padding: 0 4px; }
.md-link:hover { text-decoration: underline; }
.ng-txt { color: #dc2626; }
.warn-txt { color: #d97706; }
</style>
