<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../store/demo.js'
import MatchBadge from './MatchBadge.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  deliveryNo: { type: String, default: '' },
  supplierText: { type: String, default: '' },
  rows: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'done'])
const d = useDemo()

const LV_NAME = { L1: 'L1 精确', L2: 'L2 历史映射', L3: 'L3 模糊', L4: 'L4 无匹配' }

const sel = reactive({})       // 行号 -> 候选 key（一行单选）
const expanded = reactive({})   // 行号 -> 是否展开
const supCode = ref('')        // 本单认领的供应商
const appliedSup = ref('')

/* 只处理还没匹配的行 */
const list = computed(() => props.rows.filter(r => r.line.matchStatus !== '已匹配'))

/* 候选补齐：剩余量、供应商、级别；只保留当前供应商的 */
function candsOf (r) {
  return (r.candidates || [])
    .map(c => {
      const po = d.purchaseOrders.find(p => p.no === c.poNo)
      const pl = po ? po.lines.find(l => l.ln === c.lineNo) : null
      const sup = po ? d.suppliers.find(s => s.code === po.supplierCode) : null
      const lv = c.levelCode || (c.aliasHit ? 'L2' : c.score >= 0.95 ? 'L1' : c.score >= 0.55 ? 'L3' : 'L4')
      return {
        ...c,
        key: c.poNo + '#' + c.lineNo,
        avail: Math.max(0, c.remain),
        supplierCode: c.supplierCode || (po ? po.supplierCode : ''),
        supplierName: c.supplierName || (sup ? sup.name : ''),
        lv, lvName: LV_NAME[lv],
        showScore: c.aliasHit ? 0.96 : c.score
      }
    })
    .filter(c => !supCode.value || c.supplierCode === supCode.value)
}

const candMap = computed(() => {
  const m = {}
  list.value.forEach(r => { m[r.line.ln] = candsOf(r) })
  return m
})

const curOf = (r) => (candMap.value[r.line.ln] || []).find(c => c.key === sel[r.line.ln]) || null

/* 供应商候选：从所有行的候选里归纳，按名称相似度排 */
const supOptions = computed(() => {
  const map = new Map()
  list.value.forEach(r => {
    (r.candidates || []).forEach(c => {
      const po = d.purchaseOrders.find(p => p.no === c.poNo)
      if (!po) return
      const sup = d.suppliers.find(s => s.code === po.supplierCode)
      const cur = map.get(po.supplierCode) || {
        code: po.supplierCode,
        name: sup ? sup.name : po.supplierCode,
        score: 0,
        pos: new Set()
      }
      cur.score = Math.max(cur.score, c.supplierScore || 0)
      cur.pos.add(po.no)
      map.set(po.supplierCode, cur)
    })
  })
  return [...map.values()].sort((a, b) => b.score - a.score || b.pos.size - a.pos.size)
})

const supScore = computed(() => {
  const o = supOptions.value.find(x => x.code === supCode.value)
  return o ? o.score : 0
})

/* 已被别的行占用的候选 */
function reservedBy (key, ln) {
  const hit = Object.entries(sel).find(([l, k]) => k === key && +l !== ln)
  return hit ? +hit[0] : 0
}

/* 不能选的原因；空字符串 = 可选 */
function reasonOf (r, c) {
  const by = reservedBy(c.key, r.line.ln)
  if (by) return `已被第 ${by} 行占用`
  if (c.avail < r.line.qty) return `剩余 ${c.avail} 不足，需用单行匹配拆单`
  return ''
}

function clearSel () {
  Object.keys(sel).forEach(k => delete sel[k])
}

/* 默认勾选：该供应商下 L1/L2 且数量够的行 */
function defaultSel () {
  list.value.forEach(r => {
    if (sel[r.line.ln]) return
    const b = r.best
    if (!b) return
    const c = (candMap.value[r.line.ln] || []).find(x => x.poNo === b.poNo && x.lineNo === b.lineNo)
    if (!c || reasonOf(r, c)) return
    if (!(c.aliasHit || c.lv === 'L1' || c.lv === 'L2')) return
    sel[r.line.ln] = c.key
  })
}

function init () {
  clearSel()
  Object.keys(expanded).forEach(k => delete expanded[k])

  /* 已有分配 → 用第一段的供应商；否则用置信度最高的候选的供应商 */
  let def = ''
  const done = list.value.find(r => r.line.splits && r.line.splits.length)
  if (done) {
    const po = d.purchaseOrders.find(p => p.no === done.line.splits[0].poNo)
    def = po ? po.supplierCode : ''
  }
  if (!def) {
    let best = null
    list.value.forEach(r => (r.candidates || []).forEach(c => {
      const po = d.purchaseOrders.find(p => p.no === c.poNo)
      if (!po) return
      const sc = (c.aliasHit ? 0.96 : c.score) + (c.supplierScore || 0) * 0.1
      if (!best || sc > best.sc) best = { sc, code: po.supplierCode }
    }))
    def = best ? best.code : ''
  }
  supCode.value = def
  appliedSup.value = def

  defaultSel()
}

watch(() => props.modelValue, v => { if (v) init() })

async function onSupChange (v) {
  if (picked.value.length) {
    try {
      await ElMessageBox.confirm('切换供应商会清空已勾选的行，继续？', '切换供应商', {
        confirmButtonText: '切换并清空', cancelButtonText: '取消', type: 'warning'
      })
    } catch (e) {
      supCode.value = appliedSup.value
      return
    }
  }
  clearSel()
  appliedSup.value = v
  defaultSel()
}

function toggleRow (r) {
  const cands = candMap.value[r.line.ln] || []
  if (!cands.length) return
  if (sel[r.line.ln]) {
    delete sel[r.line.ln]
  } else {
    const c = cands.find(x => !reasonOf(r, x))
    if (!c) return ElMessage.warning(`第 ${r.line.ln} 行没有可用的候选订单行`)
    sel[r.line.ln] = c.key
  }
}

function pick (r, c) {
  if (reasonOf(r, c)) return
  sel[r.line.ln] = c.key
}

const picked = computed(() => list.value.filter(r => sel[r.line.ln]))
const totalQty = computed(() => picked.value.reduce((n, r) => n + r.line.qty, 0))

function liveRemain (c) {
  const po = d.purchaseOrders.find(p => p.no === c.poNo)
  const pl = po ? po.lines.find(l => l.ln === c.lineNo) : null
  return pl ? Math.max(0, pl.qty - (pl.arrivedQty || 0)) : 0
}

function submit () {
  if (!picked.value.length) return ElMessage.warning('请先勾选要匹配的行')
  const picks = picked.value.map(r => ({ r, c: curOf(r) }))
  let done = 0
  for (const { r, c } of picks) {
    /* 不信任打开时的快照：逐行按实时剩余再校验一次 */
    if (liveRemain(c) < r.line.qty) {
      ElMessage.warning(`第 ${r.line.ln} 行：${c.poNo} 行${c.lineNo} 剩余不足，请改选或改用单行匹配拆单`)
      break
    }
    const res = d.matchLineSplit(props.deliveryNo, r.line.ln, [{
      poNo: c.poNo, poLineNo: c.lineNo, productCode: c.product.code, qty: r.line.qty, level: c.lvName
    }])
    if (res.blocked) {
      ElMessage.warning(`第 ${r.line.ln} 行匹配失败：${res.blocked === 'started' ? '已开检' : res.blocked === 'supplier' ? '供应商不一致' : res.blocked}`)
      break
    }
    done++
  }
  emit('done', done)
  if (done) emit('update:modelValue', false)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="批量匹配"
    width="1000px"
    top="5vh"
    :close-on-click-modal="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="bm-top">
      <span class="bm-top-l">本单供应商</span>
      <el-select
        v-model="supCode" size="small" style="width:340px"
        @change="onSupChange"
      >
        <el-option
          v-for="s in supOptions" :key="s.code"
          :label="s.name" :value="s.code"
        >
          <span>{{ s.name }}</span>
          <span class="tiny muted2" style="float:right">
            {{ s.pos.size }} 张订单<template v-if="s.score"> · 名称匹配 {{ Math.round(s.score * 100) }}%</template>
          </span>
        </el-option>
      </el-select>
      <span class="tiny muted2" v-if="supScore">送货单手填「{{ supplierText }}」· 名称匹配 {{ Math.round(supScore * 100) }}%</span>
      <span class="tiny muted2" v-else>送货单手填「{{ supplierText }}」未匹配到主数据，请手动认领</span>
      <span style="flex:1" />
      <span class="tiny muted2">{{ list.length }} 行待匹配</span>
    </div>

    <div class="bm-tip">
      先认供应商，再逐行对产品。勾选要匹配的行，点行展开可以换订单行；一行只能挂一张订单行，要拆单请用单行匹配。
    </div>

    <div class="bm-list">
      <div
        v-for="r in list" :key="r.line.ln"
        class="bm-row" :class="{ on: !!sel[r.line.ln], none: !(candMap[r.line.ln] || []).length }"
      >
        <div class="bm-main" @click="expanded[r.line.ln] = !expanded[r.line.ln]">
          <input
            type="checkbox" :checked="!!sel[r.line.ln]"
            :disabled="!(candMap[r.line.ln] || []).length"
            @click.stop @change="toggleRow(r)"
          />
          <span class="bm-ln">{{ r.line.ln }}</span>
          <span class="bm-name">{{ r.line.rawName }}</span>
          <span class="bm-qty">{{ r.line.qty }}{{ r.line.unit }}</span>
          <span class="bm-cur" v-if="curOf(r)">
            <span class="mono">{{ curOf(r).poNo }} 行{{ curOf(r).lineNo }}</span>
            <span class="mono muted">{{ curOf(r).product.code }}</span>
            <MatchBadge :level="curOf(r).lvName" :score="curOf(r).showScore" />
          </span>
          <span class="bm-cur bm-none" v-else>
            {{ (candMap[r.line.ln] || []).length ? '未选择' : '该供应商无此产品订单，需指定' }}
          </span>
          <span class="bm-toggle">{{ expanded[r.line.ln] ? '收起 ▲' : '选择订单行 ▼' }}</span>
        </div>

        <div v-if="expanded[r.line.ln]" class="bm-cands">
          <label
            v-for="c in candMap[r.line.ln]" :key="c.key"
            class="bm-cand"
            :class="{ on: sel[r.line.ln] === c.key, dis: !!reasonOf(r, c) }"
          >
            <input
              type="radio" :name="'bm' + r.line.ln"
              :checked="sel[r.line.ln] === c.key"
              :disabled="!!reasonOf(r, c)"
              @change="pick(r, c)"
            />
            <span class="mono">{{ c.product.code }}</span>
            <span class="bm-cpo">{{ c.poNo }} · 行{{ c.lineNo }}</span>
            <span class="bm-crem">剩 {{ c.avail }}</span>
            <MatchBadge :level="c.lvName" :score="c.showScore" />
            <span v-if="reasonOf(r, c)" class="tiny ng-txt">{{ reasonOf(r, c) }}</span>
          </label>
          <div v-if="!(candMap[r.line.ln] || []).length" class="tiny muted2">
            该供应商没有这行货的订单，切供应商或在单行匹配里指定料号
          </div>
        </div>
      </div>
      <div v-if="!list.length" class="bm-empty">这张送货单的明细都已经匹配完了</div>
    </div>

    <template #footer>
      <div class="bm-foot">
        <span>
          已选 <b>{{ picked.length }}</b> 行 · <b>{{ totalQty }}</b> 件
        </span>
        <span style="flex:1" />
        <el-button @click="emit('update:modelValue', false)">取消</el-button>
        <el-button type="primary" :disabled="!picked.length" @click="submit">
          确认匹配并生成 {{ picked.length }} 张检验单
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.bm-top { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
.bm-top-l { font-size: 12px; color: #334155; font-weight: 600; }
.bm-tip { font-size: 12px; color: #64748b; margin-bottom: 8px; line-height: 1.7; }
.bm-list { border: 1px solid var(--line); border-radius: 4px; max-height: 50vh; overflow: auto; }
.bm-row { border-bottom: 1px solid #f1f5f9; }
.bm-row:last-child { border-bottom: 0; }
.bm-row.on { background: #f6fbfa; }
.bm-row.none { background: #fcfdff; }
.bm-main {
  display: flex; align-items: center; gap: 8px; padding: 7px 10px; font-size: 12px;
  cursor: pointer; user-select: none;
}
.bm-main:hover { background: #f8fafc; }
.bm-ln { width: 18px; text-align: center; color: #94a3b8; font-size: 11px; }
.bm-name { min-width: 170px; color: #1e293b; }
.bm-qty { width: 62px; text-align: right; color: #334155; font-variant-numeric: tabular-nums; }
.bm-cur { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; }
.bm-cur.bm-none { color: #94a3b8; }
.bm-toggle { font-size: 11px; color: #0f766e; white-space: nowrap; }
.bm-cands { padding: 2px 10px 8px 36px; }
.bm-cand {
  display: flex; align-items: center; gap: 8px; font-size: 11.5px;
  padding: 4px 6px; border-radius: 3px; cursor: pointer;
}
.bm-cand:hover { background: #f8fafc; }
.bm-cand.on { background: #e6f4f2; }
.bm-cand.dis { opacity: .45; cursor: not-allowed; }
.bm-cpo { color: #475569; }
.bm-crem { color: #d97706; font-variant-numeric: tabular-nums; }
.bm-empty { padding: 24px; text-align: center; color: #94a3b8; font-size: 12px; }
.bm-foot { display: flex; align-items: center; gap: 10px; font-size: 12px; }
</style>
