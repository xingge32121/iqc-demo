<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import { stateOf, STATES, batchVerdict } from '../../domain/judge.js'
import { acReForSample } from '../../domain/sampling.js'
import PhoneShell from '../../components/mobile/PhoneShell.vue'
import MChecklist from '../../components/mobile/MChecklist.vue'
import MItem from '../../components/mobile/MItem.vue'
import MDefects from '../../components/mobile/MDefects.vue'

const d = useDemo()
const route = useRoute()
const router = useRouter()

const screen = ref('list')      // list | detail | item | summary | result
const tab = ref('check')        // check | defects | info
const orderNo = ref(route.params.no || '')
const itemCode = ref('')
const kw = ref('')
const ltab = ref('待质检')
const result = ref(null)
const preview = ref(false)

const vals = reactive({})
const defects = reactive([])
const actual = ref(0)
const folded = ref({})

const order = computed(() => d.iqcOrders.find(o => o.no === orderNo.value) || null)
const tpl = computed(() => (order.value ? d.itemsForOrder(order.value) : []))
const product = computed(() => (order.value ? d.productsByCode[order.value.productCode] : null))
const supplier = computed(() => (order.value ? d.suppliersByCode[order.value.supplierCode] : null))
const editable = computed(() => !!order.value && order.value.status === '待检' && d.can('iqc.inspect'))

const stOf = (t) => stateOf(t, (vals[t.code] || {}).value, (vals[t.code] || {}).state)
const doneCount = computed(() => tpl.value.filter(t => stOf(t)).length)
const itemIndex = computed(() => tpl.value.findIndex(t => t.code === itemCode.value))
const currentItem = computed(() => tpl.value[itemIndex.value] || null)

const sp = computed(() => acReForSample(actual.value || (order.value ? order.value.sampleQty : 50)))
const builtItems = computed(() => tpl.value.map(t => {
  const v = vals[t.code] || {}
  const st = stateOf(t, v.value, v.state)
  return {
    ...t,
    value: v.value,
    state: st,
    ok: st === 'pass' ? true : st === 'fail' ? false : null
  }
}))
const verdict = computed(() => batchVerdict({
  items: builtItems.value, sampleQty: actual.value, ac: sp.value.ac, re: sp.value.re, defects: [...defects]
}))
const pendings = computed(() => builtItems.value.filter(i => i.state === 'pending'))
const unjudged = computed(() => builtItems.value.filter(i => !i.state))

/* ---------- 处置建议 ---------- */
const DISPOSITIONS = ['入库', '退货', '换货', '隔离待处理']
const NG_TYPES = ['外观', '尺寸', '电气', '包装', '其他']
const mDisposition = ref('入库')
const mNgType = ref('')
const mNgDesc = ref('')
watch(() => verdict.value.ok, ok => { mDisposition.value = ok ? '入库' : '隔离待处理' })
const mInspectRate = computed(() => (order.value && order.value.qty ? ((actual.value / order.value.qty) * 100).toFixed(1) + '%' : '—'))
const mNgRate = computed(() => (actual.value ? ((verdict.value.badUnits / actual.value) * 100).toFixed(1) + '%' : '0.0%'))
function inferNgType () {
  const g = ((verdict.value.ng || [])[0] || {}).group || ''
  if (g.includes('外观')) return '外观'
  if (g.includes('尺寸')) return '尺寸'
  if (g.includes('电气') || g.includes('性能')) return '电气'
  if (g.includes('包装')) return '包装'
  return (verdict.value.ng || []).length ? '其他' : ''
}
const resultSkipped = computed(() => {
  const items = (result.value && result.value.order.items) || []
  return {
    none: items.filter(i => !i.state).length,
    pending: items.filter(i => i.state === 'pending').length
  }
})
const resultSkippedText = computed(() => {
  const p = []
  if (resultSkipped.value.none) p.push(`${resultSkipped.value.none} 项未检`)
  if (resultSkipped.value.pending) p.push(`${resultSkipped.value.pending} 项待定`)
  return p.length ? p.join(' · ') + '，未计入结论' : ''
})
const skipText = computed(() => {
  const p = []
  if (unjudged.value.length) p.push(`${unjudged.value.length} 项未检`)
  if (pendings.value.length) p.push(`${pendings.value.length} 项待定`)
  return p.length ? p.join(' · ') + '（不计入结论）' : ''
})

/* ---------- 列表 ---------- */
/* 手机端只做审核通过的任务：待审核 / 已驳回 / 没有申请单的历史待检单都不出现；已质检保留历史 */
const mobileOrders = computed(() => d.iqcOrders.filter(o =>
  o.requestStatus === '已审核' || o.requestStatus === '已完成' ||
  (!o.requestStatus && o.status !== '待检')))
const lrows = computed(() => {
  const k = kw.value.trim()
  return mobileOrders.value.filter(o => {
    const st = o.status === '待检' ? (o.draft ? '质检中' : '待质检') : '已质检'
    if (ltab.value !== st) return false
    if (!k) return true
    const s = d.suppliersByCode[o.supplierCode] || {}
    const p = d.productsByCode[o.productCode] || {}
    return o.no.includes(k) || o.productCode.includes(k) ||
      (s.name || '').includes(k) || (p.name || '').includes(k)
  })
})
const cPending = computed(() => d.mobilePendingTasks.length)
const cDoing = computed(() => d.iqcOrders.filter(o => o.requestStatus === '已审核' && o.status === '待检' && o.draft).length)
const cDone = computed(() => mobileOrders.value.filter(o => o.status !== '待检').length)

function statusOf (o) {
  if (o.status !== '待检') return o.result === '合格' ? '已放行' : (o.status || '已检')
  return o.draft ? '质检中' : '待质检'
}
function badgeCls (o) {
  if (o.status !== '待检') return o.result === '合格' ? 'ok' : 'ng'
  return o.draft ? 'doing' : 'wait'
}

/* ---------- 载入 ---------- */
function loadOrder () {
  savedHint.value = false
  Object.keys(vals).forEach(k => delete vals[k])
  if (!order.value) return
  const o = order.value
  /* 手机端首次打开待检单：沿用列表的开检口径补检验员，避免待分配带进异常单 */
  if (editable.value && o.status === '待检' && (!o.inspector || o.inspector === '待分配')) {
    const name = d.suggestInspector(o.no)
    if (name) d.assignInspector(o.no, name)
  }
  const draftVals = (o.draft && o.draft.values) || {}
  const doneMap = {}
  ;(o.items || []).forEach(i => { doneMap[i.code] = i })
  tpl.value.forEach(t => {
    const a = draftVals[t.code] || doneMap[t.code] || {}
    vals[t.code] = {
      value: a.value === undefined ? '' : a.value,
      state: a.state || null,
      comment: a.comment || '',
      photos: Array.isArray(a.photos) ? [...a.photos] : [],
      photo: !!a.photo
    }
  })
  const ds = (o.draft && o.draft.defects) || o.defects || []
  defects.splice(0, defects.length, ...ds.map(x => ({ ...x })))
  actual.value = (o.draft && o.draft.actualSampleQty) || o.actualSampleQty || o.sampleQty
  preview.value = false
}

function openOrder (no) {
  orderNo.value = no
  router.replace('/iqc/mobile/' + no)
  tab.value = 'check'
  loadOrder()
  screen.value = 'detail'
}
function backToList () {
  /* 回列表前自动存一次草稿，避免现场录了一半手滑退出白干 */
  if (editable.value && tpl.value.some(t => stOf(t))) {
    d.saveInspectionDraft(orderNo.value, { values: vals, defects: [...defects], actualSampleQty: actual.value })
  }
  screen.value = 'list'
  router.replace('/iqc/mobile')
}
function openItem (code) {
  itemCode.value = code
  screen.value = 'item'
}
function prevItem () {
  if (itemIndex.value > 0) itemCode.value = tpl.value[itemIndex.value - 1].code
}
function nextItem () {
  if (itemIndex.value >= 0 && itemIndex.value < tpl.value.length - 1) {
    itemCode.value = tpl.value[itemIndex.value + 1].code
  }
}

/* ---------- 动作 ---------- */
function saveDraft () {
  if (!order.value) return
  d.saveInspectionDraft(orderNo.value, { values: vals, defects: [...defects], actualSampleQty: actual.value })
  savedHint.value = true
  ElMessage.success('已保存草稿，回到列表可继续')
}

/* 自动存草稿：改了 500ms 后就落盘，不用记得点「保存」 */
const savedHint = ref(false)
let saveTimer = null
function scheduleSave () {
  savedHint.value = false
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    if (!editable.value || !order.value) return
    if (!tpl.value.some(t => stOf(t))) return
    d.saveInspectionDraft(orderNo.value, { values: vals, defects: [...defects], actualSampleQty: actual.value })
    savedHint.value = true
  }, 500)
}
watch(vals, scheduleSave, { deep: true })
watch(defects, scheduleSave, { deep: true })
watch(actual, scheduleSave)

async function goSummary () {
  const miss = tpl.value.filter(t => t.photo && stOf(t) === 'pass' && !(vals[t.code].photos || []).length && !vals[t.code].photo)
  if (miss.length) return ElMessage.error(`「必须拍照」项缺少照片：${miss.map(x => x.name).join('、')}`)
  const un = unjudged.value.length
  const pd = pendings.value.length
  if (un || pd) {
    const parts = []
    if (un) parts.push(`${un} 项未判定`)
    if (pd) parts.push(`${pd} 项待定`)
    try {
      await ElMessageBox.confirm(`${parts.join('、')}，提交后不计入结论。确定提交吗？`, '还有未完成项', {
        confirmButtonText: '确定提交', cancelButtonText: '取消', type: 'warning'
      })
    } catch (e) { return }
  }
  screen.value = 'summary'
}

function submit () {
  const res = d.submitInspection(orderNo.value, vals, {
    defects: [...defects],
    actualSampleQty: actual.value,
    skipPending: true,
    disposition: mDisposition.value,
    ngType: mNgType.value || inferNgType(),
    ngDesc: mNgDesc.value.trim() || (verdict.value.ng || []).map(x => `${x.name}（${x.value}${x.unit || ''}）`).join('；')
  })
  if (!res) return
  if (res.blocked) return ElMessage.warning(`还有 ${res.pending.length} 项处于「待定」`)
  result.value = res
  screen.value = 'result'
}

function resetOrder () {
  defects.splice(0, defects.length)
  loadOrder()
}

function stepper (delta) {
  const max = order.value ? order.value.qty : 9999
  actual.value = Math.min(max, Math.max(1, (Number(actual.value) || 0) + delta))
}

/* ---------- 演示辅助（只在电脑端侧栏出现） ---------- */
function thumb (title) {
  const c = document.createElement('canvas')
  c.width = 360
  c.height = 240
  const g = c.getContext('2d')
  const grd = g.createLinearGradient(0, 0, 360, 240)
  grd.addColorStop(0, '#e3f1ef')
  grd.addColorStop(1, '#c9e0dd')
  g.fillStyle = grd
  g.fillRect(0, 0, 360, 240)
  g.strokeStyle = '#9fc4c0'
  g.lineWidth = 2
  g.strokeRect(14, 14, 332, 212)
  g.fillStyle = '#0f766e'
  g.font = 'bold 18px "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  g.fillText(title.slice(0, 14), 180, 112)
  g.fillStyle = '#5b7a77'
  g.font = '13px "Microsoft YaHei", sans-serif'
  g.fillText('现场照片 · 示例', 180, 140)
  return c.toDataURL('image/jpeg', 0.7)
}

function fillDemo (mode) {
  if (screen.value !== 'detail' || !order.value) {
    const target = d.iqcOrders.find(o => o.status === '待检' && !o.draft) || d.iqcOrders.find(o => o.status === '待检')
    if (!target) return ElMessage.warning('没有待质检的检验单')
    openOrder(target.no)
  }
  tpl.value.forEach(t => {
    const v = vals[t.code]
    if (!v) return
    if (t.type === 'bool') {
      v.value = 'OK'
      v.state = null
    } else {
      v.value = mode === 'bad' && t.code === 'QI-006' ? 7.8 : (t.min !== undefined ? t.min : 0)
      v.state = null
    }
    if (t.photo && !(v.photos || []).length) {
      v.photos = [thumb(t.name)]
      v.photo = true
    }
  })
  if (mode === 'bad') {
    const has = defects.some(x => x.itemCode === 'QI-006')
    if (!has) {
      defects.push({
        id: 'DF' + Date.now().toString(36),
        category: 'major',
        desc: '接触电阻超差，实测 7.8mΩ（标准 ≤5mΩ），复测 3 次一致',
        qty: 1, affectedQty: 1, itemCode: 'QI-006'
      })
    }
    ElMessage.warning('已填入：接触电阻 7.8mΩ 超差 + 1 条「重要」缺点')
  } else {
    ElMessage.success('已填入全合格数据')
  }
}

/* ---------- 初始化 ---------- */
loadOrder()
if (route.params.no) screen.value = 'detail'
watch(() => route.params.no, (no) => {
  if (no && no !== orderNo.value) {
    orderNo.value = no
    loadOrder()
    screen.value = 'detail'
  }
})

const rateOf = (o) => (o.rate && o.rate !== '—' ? parseFloat(o.rate) : 0)
</script>

<template>
  <div class="m-stage">
    <PhoneShell>
      <!-- ========== 屏1 列表 ========== -->
      <div v-if="screen === 'list'" class="m-page">
        <header class="m-hd">
          <div class="m-hd-top">
            <span class="m-hd-t">质检任务</span>
            <span class="m-hd-date">{{ d.meta.date }}</span>
          </div>
          <div class="m-hd-sub">质检员 · {{ d.currentUser }}　今日待检 {{ cPending }}</div>
          <div class="m-search">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" stroke-linecap="round" />
            </svg>
            <input v-model="kw" placeholder="检验单号 / 料号 / 供应商">
          </div>
          <div class="m-seg">
            <button :class="{ on: ltab === '待质检' }" @click="ltab = '待质检'">待质检 <b>{{ cPending }}</b></button>
            <button :class="{ on: ltab === '质检中' }" @click="ltab = '质检中'">质检中 <b>{{ cDoing }}</b></button>
            <button :class="{ on: ltab === '已质检' }" @click="ltab = '已质检'">已质检 <b>{{ cDone }}</b></button>
          </div>
        </header>

        <div class="m-scroll m-list">
          <div v-for="o in lrows" :key="o.no" class="m-card" @click="openOrder(o.no)">
            <div class="m-card-top">
              <span class="mono m-card-no">{{ o.no }}</span>
              <span class="m-badge" :class="badgeCls(o)">{{ statusOf(o) }}</span>
            </div>
            <div class="m-card-p">{{ o.productCode }}</div>
            <div class="m-card-name">{{ (d.productsByCode[o.productCode] || {}).name }}</div>
            <div class="m-card-row">
              <span>{{ (d.suppliersByCode[o.supplierCode] || {}).short || (d.suppliersByCode[o.supplierCode] || {}).name }}</span>
              <span class="m-dotsep">·</span>
              <span>{{ o.qty }} / {{ o.inspectMode || '抽检' }} {{ o.sampleQty }}</span>
            </div>
            <div class="m-card-row">
              <span class="muted2">收货 {{ o.arrivalNo }}</span>
              <span class="m-dotsep">·</span>
              <span class="muted2">方案 v{{ o.planVersion }}</span>
            </div>
            <div class="m-card-foot">
              <span>检验员 {{ o.inspector }}</span>
              <span v-if="o.status !== '待检'" class="m-rate" :class="{ low: rateOf(o) < 96 }">良率 {{ o.rate }}</span>
              <span v-else-if="o.draft" class="m-rate doing">草稿 {{ o.draft.at.slice(11) }}</span>
            </div>
          </div>
          <div v-if="!lrows.length" class="m-empty">
            <div class="m-empty-ico">⌕</div>
            暂无数据
          </div>
        </div>

        <footer class="m-foot">待质检合计：{{ cPending }}</footer>
      </div>

      <!-- ========== 屏2 详情 ========== -->
      <div v-else-if="screen === 'detail' && order" class="m-page">
        <div class="m-nav">
          <button class="m-nav-back" @click="backToList">‹</button>
          <span class="m-nav-t">{{ order.no }}</span>
          <span class="m-nav-r">Ac {{ sp.ac }} / Re {{ sp.re }}</span>
        </div>

        <div class="m-hero">
          <div class="m-hero-l">
            <div class="m-hero-st">{{ order.status === '待检' ? (order.draft ? '质检中' : '待质检') : order.status }}</div>
            <div class="m-hero-p">{{ order.productCode }}</div>
            <div class="m-hero-s">{{ (supplier || {}).short || (supplier || {}).name }}</div>
          </div>
          <div class="m-hero-r">
            <div class="m-hero-n">{{ order.qty }}</div>
            <div class="m-hero-nl">来料数量</div>
            <div class="m-hero-tag">方案 v{{ order.planVersion }}</div>
          </div>
        </div>

        <div class="m-tabs">
          <button :class="{ on: tab === 'check' }" @click="tab = 'check'">质检清单</button>
          <button :class="{ on: tab === 'defects' }" @click="tab = 'defects'">
            缺点记录 <i v-if="defects.length" class="m-tab-n">{{ defects.length }}</i>
          </button>
          <button :class="{ on: tab === 'info' }" @click="tab = 'info'">质检信息</button>
        </div>

        <div v-if="!editable" class="m-ro">
          当前角色仅可查看，不能提交判定。切到「质检员」或「管理员」可录入。
        </div>

        <div class="m-scroll">
          <MChecklist
            v-if="tab === 'check'"
            :items="tpl" :vals="vals" :folded="folded" :disabled="!editable"
            @open="openItem"
          />
          <MDefects
            v-else-if="tab === 'defects'"
            :defects="defects" :items="tpl" :disabled="!editable"
          />
          <div v-else class="m-info">
            <div class="m-info-card">
              <div class="m-info-t">质检任务配置</div>
              <div class="m-kv"><span>来料数量</span><b>{{ order.qty }} {{ (product || {}).unit }}</b></div>
              <div class="m-kv"><span>建议抽样数</span><b class="muted">{{ order.sampleQty }}</b></div>
              <div class="m-kv">
                <span>实际抽样数</span>
                <span class="m-step">
                  <button :disabled="!editable" @click="stepper(-1)">−</button>
                  <b>{{ actual }}</b>
                  <button :disabled="!editable" @click="stepper(1)">+</button>
                </span>
              </div>
              <div class="m-kv"><span>抽样标准</span><b>正常 AQL 1.0 Level Ⅱ</b></div>
              <div class="m-kv"><span>允收 / 拒收</span><b>{{ sp.ac }} / {{ sp.re }}</b></div>
            </div>

            <div class="m-info-card">
              <div class="m-info-t">产品信息</div>
              <div class="m-kv"><span>料号</span><b class="mono">{{ order.productCode }}</b></div>
              <div class="m-kv col"><span>品名</span><b>{{ (product || {}).name }}</b></div>
              <div class="m-kv"><span>品牌 / 单位</span><b>{{ (product || {}).brand }} · {{ (product || {}).unit }}</b></div>
            </div>

            <div class="m-info-card">
              <div class="m-info-t">单据信息</div>
              <div class="m-kv"><span>采购订单</span><b class="mono">{{ order.poNo }}</b></div>
              <div class="m-kv"><span>收货单号</span><b class="mono">{{ order.arrivalNo }}</b></div>
              <div class="m-kv"><span>供应商</span><b>{{ (supplier || {}).name }}</b></div>
              <div class="m-kv"><span>检验员</span><b>{{ order.inspector }}</b></div>
              <div class="m-kv"><span>方案版本</span><b>v{{ order.planVersion }}（快照执行）</b></div>
            </div>
          </div>
        </div>

        <footer class="m-foot2">
          <span class="m-progress">已检 <b>{{ doneCount }}</b>/{{ tpl.length }}<i v-if="savedHint" class="m-saved">· 已自动保存</i></span>
          <button class="m-btn ghost" :disabled="!editable" @click="saveDraft">保存</button>
          <button class="m-btn primary" :disabled="!editable" @click="goSummary">总结并提交</button>
        </footer>
      </div>

      <!-- ========== 屏3 单项 ========== -->
      <MItem
        v-else-if="screen === 'item' && currentItem"
        :item="currentItem" :val="vals[currentItem.code]"
        :index="itemIndex" :total="tpl.length" :disabled="!editable" :saved="savedHint"
        @prev="prevItem" @next="nextItem" @back="screen = 'detail'"
      />

      <!-- ========== 屏4 总结 ========== -->
      <div v-else-if="screen === 'summary' && order" class="m-page">
        <div class="m-nav">
          <button class="m-nav-back" @click="screen = 'detail'">‹</button>
          <span class="m-nav-t">总结并提交</span>
          <span class="m-nav-r" />
        </div>

        <div v-if="skipText" class="m-skip">{{ skipText }}</div>

        <div class="m-scroll">
          <div class="m-info">
            <div class="m-info-card">
              <div class="m-info-t">结果信息</div>
              <div class="m-kv">
                <span>此单质检状态</span>
                <b class="m-verdict-b" :class="verdict.ok ? 'ok' : 'ng'">{{ verdict.result }}</b>
              </div>
              <div class="m-kv col"><span>判定依据</span><b class="small">{{ verdict.reason }}</b></div>
            </div>

            <div class="m-tiles">
              <div class="m-tile"><span>来料</span><b>{{ order.qty }}</b></div>
              <div class="m-tile"><span>抽检</span><b>{{ actual }}</b></div>
              <div class="m-tile"><span>已检项</span><b>{{ doneCount }}/{{ tpl.length }}</b></div>
              <div class="m-tile"><span>不良</span><b class="ng-txt">{{ verdict.badUnits }}</b></div>
            </div>

            <div class="m-info-card">
              <div class="m-info-t">检验比例</div>
              <div class="m-kv"><span>检验比例（抽检 ÷ 来料）</span><b>{{ mInspectRate }}</b></div>
              <div class="m-kv"><span>不合格数比例（不良 ÷ 抽检）</span><b>{{ mNgRate }}</b></div>
            </div>

            <div v-if="!verdict.ok" class="m-info-card">
              <div class="m-info-t">不合格与处置</div>
              <div class="m-kv col">
                <span>不合格类型</span>
                <select v-model="mNgType" class="m-sel">
                  <option value="">（自动）</option>
                  <option v-for="t in NG_TYPES" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
              <div class="m-kv col">
                <span>不合格描述</span>
                <textarea v-model="mNgDesc" class="m-sel" rows="2" placeholder="留空则自动带出不合格项" />
              </div>
              <div class="m-kv col">
                <span>处置建议</span>
                <div class="m-seg">
                  <button
                    v-for="t in DISPOSITIONS" :key="t"
                    :class="{ on: mDisposition === t }"
                    :disabled="t === '入库'"
                    @click="mDisposition = t"
                  >{{ t }}</button>
                </div>
              </div>
            </div>

            <div class="m-info-card">
              <div class="m-info-t">缺点合计</div>
              <div class="m-def-table">
                <div class="m-def-th"><span /><span>记录条数</span><span>受影响数量</span></div>
                <div v-for="c in verdict.defectSummary" :key="c.key" class="m-def-tr">
                  <span class="m-def-name"><i :style="{ background: c.color }" />{{ c.label }} <em>{{ c.en }}</em></span>
                  <span>{{ c.records }}</span>
                  <span>{{ c.affected }}</span>
                </div>
              </div>
              <div class="m-aql">
                计数判定：不良 {{ verdict.badUnits }} / Ac {{ verdict.ac }} → 
                <b :class="verdict.aqlOk ? 'ok-txt' : 'ng-txt'">{{ verdict.aqlOk ? '接收' : '拒收' }}</b>
              </div>
            </div>

            <div class="m-info-card">
              <div class="m-info-t">允收建议</div>
              <div class="m-advice" :class="verdict.ok ? 'ok' : 'ng'">
                {{ verdict.ok
                  ? (unjudged.length || pendings.length
                    ? '已检项目合格，但仍有未完成项，建议补检后再放行。'
                    : '所检项目全部合格，建议放行入库。')
                  : '存在关键项/主要项不合格，建议拒收并转异常单，由 MRB 评审处置；库存先冻结。' }}
              </div>
            </div>

            <button class="m-btn ghost wide" @click="preview = !preview">
              {{ preview ? '收起质检数据预览' : '质检数据预览' }}
            </button>

            <div v-if="preview" class="m-info-card">
              <div class="m-info-t">逐项数据</div>
              <div v-for="it in builtItems" :key="it.code" class="m-pv-row">
                <span class="m-pv-n">{{ it.name }}</span>
                <span class="m-pv-v mono">{{ it.value === '' ? '—' : it.value }}{{ it.unit }}</span>
                <span class="m-pv-s" :class="it.state || 'none'">{{ (STATES.find(s => s.key === it.state) || {}).label || '未检' }}</span>
              </div>
            </div>
          </div>
        </div>

        <footer class="m-foot2">
          <span class="m-progress">待定 {{ pendings.length }}<template v-if="verdict.na && verdict.na.length"> · 不适用 {{ verdict.na.length }}</template></span>
          <button class="m-btn ghost" @click="screen = 'detail'">返回</button>
          <button class="m-btn primary" :disabled="!editable" @click="submit">结束验货</button>
        </footer>
      </div>

      <!-- ========== 屏5 结果 ========== -->
      <div v-else-if="screen === 'result' && result" class="m-page m-result">
        <div class="m-res-body">
          <div class="m-res-ico" :class="result.verdict.ok ? 'ok' : 'ng'">
            {{ result.verdict.ok ? '✓' : '✕' }}
          </div>
          <div class="m-res-title">{{ result.verdict.ok ? '检验合格 · 已放行' : '检验不合格 · 已冻结' }}</div>
          <div class="m-res-sub">{{ order.no }} · {{ order.productCode }}</div>

          <div class="m-res-card">
            <div class="m-kv"><span>抽检 / 不良</span><b>{{ result.order.actualSampleQty }} / {{ result.verdict.badUnits }}</b></div>
            <div class="m-kv"><span>良率</span><b>{{ result.order.rate }}</b></div>
            <div class="m-kv"><span>判定依据</span><b class="small">{{ result.verdict.reason }}</b></div>
            <div v-if="resultSkippedText" class="m-kv">
              <span>未完成项</span>
              <b class="m-warn-b">{{ resultSkippedText }}</b>
            </div>
            <template v-if="result.exception">
              <div class="m-kv"><span>异常单号</span><b class="mono ng-txt">{{ result.exception.no }}</b></div>
              <div class="m-kv col"><span>异常描述</span><b class="small">{{ result.exception.desc }}</b></div>
              <div class="m-kv"><span>库存动作</span><b class="ng-txt">冻结 · 移入隔离区</b></div>
            </template>
            <template v-else>
              <div class="m-kv"><span>库存动作</span><b class="ok-txt">放行 · 可领用结算</b></div>
            </template>
          </div>

          <div class="m-res-note">数据已同步到 PC 端，异常台账可继续处置</div>
        </div>
        <footer class="m-foot2">
          <button class="m-btn ghost" @click="backToList">返回列表</button>
          <button v-if="result.exception" class="m-btn primary" @click="router.push('/quality/exceptions')">去处置</button>
          <button v-else class="m-btn primary" @click="backToList">完成</button>
        </footer>
      </div>

      <div v-else-if="screen !== 'list'" class="m-page">
        <div class="m-empty">
          <div class="m-empty-ico">!</div>
          检验单不存在
          <button class="m-btn ghost" style="margin-top:12px" @click="backToList">返回列表</button>
        </div>
      </div>
    </PhoneShell>

    <!-- 演示辅助：一行小按钮，窄屏隐藏 -->
    <div class="m-demo-bar">
      <span class="m-demo-t">演示辅助</span>
      <button class="m-demo-btn bad" @click="fillDemo('bad')">填入超差数据（接触电阻 7.8）</button>
      <button class="m-demo-btn" @click="fillDemo('good')">填入全合格数据</button>
      <button class="m-demo-btn plain" @click="resetOrder">清空本单录入</button>
    </div>
  </div>
</template>

<style scoped>
.m-stage {
  display: flex; flex-direction: column; align-items: center; gap: 16px;
}
.m-stage :deep(.m-pad) { width: 390px; height: 760px; }
.m-stage :deep(.m-screen) { display: flex; flex-direction: column; overflow: hidden; }

/* 演示辅助条 */
.m-demo-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; }
.m-demo-t { font-size: 11px; color: #94a3b8; }
.m-demo-btn {
  height: 30px; padding: 0 12px; border: 1px solid #dfe6ec; background: #fff; border-radius: 4px;
  font-size: 12px; color: #475569;
}
.m-demo-btn.bad { border-color: #f3c2c2; color: #b91c1c; background: #fdf6f6; }
.m-demo-btn.plain { color: #94a3b8; }

.m-page { flex: 1; min-height: 0; display: flex; flex-direction: column; background: #f2f5f7; }
.m-scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }

/* 头部 */
.m-hd { background: linear-gradient(135deg, #0f766e, #14a89c); color: #fff; padding: 10px 12px 12px; flex: 0 0 auto; }
.m-hd-top { display: flex; align-items: baseline; gap: 8px; }
.m-hd-t { font-size: 16px; font-weight: 600; letter-spacing: .5px; }
.m-hd-date { margin-left: auto; font-size: 11px; opacity: .85; }
.m-hd-sub { font-size: 11px; opacity: .85; margin-top: 3px; }
.m-search {
  margin-top: 10px; background: rgba(255,255,255,.92); border-radius: 16px;
  display: flex; align-items: center; gap: 7px; padding: 6px 12px; color: #94a3b8;
}
.m-search input { flex: 1; border: 0; outline: none; background: transparent; font-size: 12px; color: #1e293b; min-width: 0; }
.m-seg { display: flex; margin-top: 10px; background: rgba(255,255,255,.16); border-radius: 6px; padding: 3px; }
.m-seg button {
  flex: 1; border: 0; background: transparent; color: rgba(255,255,255,.85);
  font-size: 12px; padding: 6px 0; border-radius: 4px;
}
.m-seg button b { font-weight: 600; }
.m-seg button.on { background: #fff; color: #0f766e; font-weight: 600; }

/* 列表 */
.m-list { padding: 10px 10px 16px; }
.m-card { background: #fff; border-radius: 8px; padding: 11px 12px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-card:active { background: #f7fbfa; }
.m-card-top { display: flex; align-items: center; gap: 8px; }
.m-card-no { font-size: 12.5px; font-weight: 600; color: #0f766e; }
.m-badge { margin-left: auto; font-size: 10px; padding: 1px 6px; border-radius: 3px; }
.m-badge.wait { background: #fff4e5; color: #b45309; }
.m-badge.doing { background: #eef4ff; color: #1d4ed8; }
.m-badge.ok { background: #eaf6ee; color: #15803d; }
.m-badge.ng { background: #fdecec; color: #b91c1c; }
.m-card-p { font-size: 11.5px; color: #334155; margin-top: 6px; font-family: Consolas, monospace; }
.m-card-name { font-size: 12.5px; color: #1e293b; margin-top: 2px; line-height: 1.45; }
.m-card-row { font-size: 11px; color: #64748b; margin-top: 4px; }
.m-dotsep { margin: 0 5px; color: #cbd5e1; }
.m-card-foot { display: flex; align-items: center; font-size: 10.5px; color: #94a3b8; margin-top: 7px; padding-top: 7px; border-top: 1px dashed #eef2f6; }
.m-rate { margin-left: auto; color: #15803d; }
.m-rate.low { color: #b45309; }
.m-rate.doing { color: #1d4ed8; }

.m-empty { padding: 70px 20px; text-align: center; color: #a8b3bf; font-size: 12px; }
.m-empty-ico { font-size: 30px; color: #cfd8e2; margin-bottom: 8px; }
.m-foot { flex: 0 0 auto; text-align: center; font-size: 11.5px; color: #0f766e; padding: 10px; background: #fff; border-top: 1px solid #eef2f6; }

/* 详情 */
.m-nav { display: flex; align-items: center; height: 40px; padding: 0 8px; background: #fff; border-bottom: 1px solid #eef2f6; flex: 0 0 auto; }
.m-nav-back { width: 26px; height: 26px; border: 0; background: none; font-size: 18px; color: #475569; line-height: 1; }
.m-nav-t { flex: 1; text-align: center; font-size: 13px; font-weight: 600; color: #1e293b; }
.m-nav-r { font-size: 10px; color: #94a3b8; min-width: 54px; text-align: right; }

.m-hero { background: linear-gradient(135deg, #12857c, #16b3a5); color: #fff; padding: 12px 14px; display: flex; align-items: flex-start; flex: 0 0 auto; }
.m-hero-l { flex: 1; min-width: 0; }
.m-hero-st { font-size: 11px; display: inline-block; background: rgba(255,255,255,.2); padding: 1px 7px; border-radius: 3px; }
.m-hero-p { font-size: 13px; font-weight: 600; margin-top: 7px; font-family: Consolas, monospace; }
.m-hero-s { font-size: 11px; opacity: .9; margin-top: 2px; }
.m-hero-r { text-align: right; }
.m-hero-n { font-size: 22px; font-weight: 700; line-height: 1; }
.m-hero-nl { font-size: 10px; opacity: .8; }
.m-hero-tag { font-size: 10px; margin-top: 7px; background: rgba(255,255,255,.18); display: inline-block; padding: 1px 6px; border-radius: 3px; }

.m-tabs { display: flex; background: #fff; border-bottom: 1px solid #eef2f6; flex: 0 0 auto; }
.m-tabs button { flex: 1; border: 0; background: none; padding: 10px 0 9px; font-size: 12.5px; color: #64748b; position: relative; }
.m-tabs button.on { color: #0f766e; font-weight: 600; }
.m-tabs button.on::after { content: ''; position: absolute; left: 50%; transform: translateX(-50%); bottom: 0; width: 26px; height: 2px; background: #0f766e; border-radius: 2px; }
.m-tab-n { font-style: normal; font-size: 9px; background: #dc2626; color: #fff; border-radius: 8px; padding: 0 4px; vertical-align: 2px; }

.m-ro { background: #fff8ec; color: #b45309; font-size: 11px; padding: 7px 12px; border-bottom: 1px solid #f6e3c5; }
.m-skip { background: #fff8ec; color: #b45309; font-size: 11px; padding: 7px 12px; border-bottom: 1px solid #f6e3c5; }

/* 信息 tab */
.m-info { padding: 10px; }
.m-info-card { background: #fff; border-radius: 8px; padding: 11px 12px; margin-bottom: 9px; }
.m-info-t { font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 8px; display: flex; align-items: center; }
.m-info-t::before { content: ''; width: 3px; height: 11px; background: #0f766e; border-radius: 2px; margin-right: 6px; }
.m-kv { display: flex; align-items: flex-start; gap: 10px; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #f1f5f8; }
.m-kv:last-child { border-bottom: 0; }
.m-kv > span:first-child { color: #94a3b8; flex: 0 0 84px; }
.m-kv b { font-weight: 600; color: #1e293b; text-align: right; flex: 1; }
.m-kv.col b { text-align: left; font-weight: 500; line-height: 1.6; }
.m-kv b.small { font-size: 11.5px; font-weight: 500; line-height: 1.65; }
.m-step { display: flex; align-items: center; gap: 0; margin-left: auto; border: 1px solid #dfe6ec; border-radius: 4px; overflow: hidden; }
.m-step button { width: 26px; height: 24px; border: 0; background: #f8fafc; color: #475569; font-size: 14px; line-height: 1; }
.m-step button:disabled { opacity: .4; }
.m-step b { min-width: 34px; text-align: center; font-size: 12px; }

/* 底栏 */
.m-foot2 { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #fff; border-top: 1px solid #e8edf2; }
.m-progress { font-size: 11.5px; color: #64748b; }
.m-progress b { color: #0f766e; }
.m-btn { height: 34px; padding: 0 14px; border-radius: 5px; font-size: 12.5px; border: 1px solid #dfe6ec; background: #fff; color: #475569; }
.m-btn.primary { margin-left: auto; background: #0f766e; border-color: #0f766e; color: #fff; font-weight: 600; min-width: 108px; }
.m-btn.primary:disabled { opacity: .5; }
.m-btn.ghost { color: #475569; }
.m-btn.wide { width: 100%; margin-bottom: 9px; }

/* 总结 */
.m-verdict-b { font-size: 14px; }
.m-verdict-b.ok { color: #16a34a; }
.m-verdict-b.ng { color: #dc2626; }
.m-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 9px; }
.m-tile { background: #fff; border-radius: 8px; padding: 9px 4px; text-align: center; }
.m-tile span { display: block; font-size: 10px; color: #94a3b8; }
.m-tile b { font-size: 16px; color: #1e293b; }
.m-sel {
  width: 100%; border: 1px solid #dfe6ec; border-radius: 5px; padding: 6px 8px;
  font-size: 12px; background: #fff; color: #334155; resize: vertical;
}
.m-sel:disabled { background: #f8fafc; color: #94a3b8; }
.m-seg { display: flex; gap: 4px; flex-wrap: wrap; }
.m-seg button {
  padding: 4px 9px; border: 1px solid #dfe6ec; border-radius: 4px;
  background: #fff; font-size: 11px; color: #475569;
}
.m-seg button.on { border-color: #0f766e; color: #0f766e; background: #f0faf8; }
.m-seg button:disabled { opacity: .4; }
.m-def-table { font-size: 12px; }
.m-def-th, .m-def-tr { display: grid; grid-template-columns: 1fr 62px 76px; align-items: center; padding: 5px 0; }
.m-def-th { font-size: 10px; color: #94a3b8; border-bottom: 1px solid #f1f5f8; text-align: right; }
.m-def-th span:first-child { text-align: left; }
.m-def-tr { border-bottom: 1px dashed #f1f5f8; }
.m-def-tr > span:not(:first-child) { text-align: right; }
.m-def-name { display: flex; align-items: center; gap: 6px; color: #334155; }
.m-def-name i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
.m-def-name em { font-style: normal; font-size: 9.5px; color: #b6c0cb; }
.m-aql { margin-top: 8px; font-size: 11px; color: #64748b; }
.m-advice { border-radius: 6px; padding: 9px 10px; font-size: 11.5px; line-height: 1.7; }
.m-advice.ok { background: #f2fbf5; border: 1px solid #bfe3cb; color: #15803d; }
.m-advice.ng { background: #fdf3f3; border: 1px solid #f3c2c2; color: #b91c1c; }
.m-pv-row { display: flex; align-items: center; gap: 8px; font-size: 11.5px; padding: 6px 0; border-bottom: 1px dashed #f1f5f8; }
.m-pv-n { flex: 1; color: #475569; }
.m-pv-v { width: 66px; text-align: right; color: #1e293b; }
.m-pv-s { width: 44px; text-align: center; font-size: 10px; border-radius: 2px; padding: 1px 0; }
.m-pv-s.pass { background: #eaf6ee; color: #15803d; }
.m-pv-s.fail { background: #fdecec; color: #b91c1c; }
.m-pv-s.pending { background: #fff4e5; color: #b45309; }
.m-pv-s.na { background: #f1f5f9; color: #64748b; }
.m-pv-s.none { background: #f8fafc; color: #cbd5e1; }

/* 结果 */
.m-result { background: #fff; }
.m-res-body { flex: 1; overflow: auto; padding: 34px 16px 16px; text-align: center; }
.m-res-ico { width: 62px; height: 62px; border-radius: 50%; display: grid; place-items: center; font-size: 30px; color: #fff; margin: 0 auto 14px; }
.m-res-ico.ok { background: #16a34a; }
.m-res-ico.ng { background: #dc2626; }
.m-res-title { font-size: 16px; font-weight: 600; color: #1e293b; }
.m-res-sub { font-size: 11.5px; color: #94a3b8; margin-top: 5px; }
.m-res-card { background: #f8fafb; border-radius: 8px; padding: 10px 12px; margin-top: 18px; text-align: left; }
.m-res-note { font-size: 11px; color: #a8b3bf; margin-top: 14px; }
.m-warn-b { color: #b45309; }

/* 侧栏 */
.m-saved { font-style: normal; color: #16a34a; font-size: 10.5px; margin-left: 6px; }

/* 窄屏：壳消失，铺满整屏（真机打开就是这个形态） */
@media (max-width: 640px) {
  .m-stage { gap: 0; }
  .m-demo-bar { display: none; }
  .m-stage :deep(.m-pad) {
    width: 100%; height: calc(100vh - 46px); height: calc(100dvh - 46px);
    border-radius: 0; padding: 0; box-shadow: none; background: #fff;
  }
  .m-stage :deep(.m-pad .screen) { border-radius: 0; }
  .m-stage :deep(.m-pad .notch) { display: none; }
  .m-stage :deep(.m-statusbar) { display: none; }
}
</style>
