<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDemo, RECEIVERS } from '../../store/demo.js'
import DeliveryNote from '../../components/DeliveryNote.vue'
import PadFrame from '../../components/PadFrame.vue'

const d = useDemo()
const router = useRouter()
const padMode = ref('pc')

const form = reactive({
  /* 仓库只照抄纸单：往来单位名称手填，不认主数据；来源类型默认供应商送货 */
  sourceType: '供应商送货',
  sourceName: '',
  sourceDocNo: '',
  noteDate: d.meta.date,
  receiveAt: d.meta.now,
  receiver: d.currentUser,
  warehouse: '东莞仓',
  packingStatus: '正常',
  storeTag: '',
  photos: { note: '', goods: '', packing: '' },
  contact: '张伟',
  phone: '13700008888',
  buyerOrg: '仁昊伟业',
  addr: '东莞市长安镇长安街88号',
  lines: [
    { rawName: '', spec: '', desc: '', brand: '', sentQty: 0, qty: 0, unit: '个', price: 0, taxRate: 13, packing: '纸箱', pkgUnit: '箱', pkgCount: 1, perPackage: 0, packingStatus: '正常', abnormal: '无', abnormalDesc: '', pkgGroups: [] }
  ]
})

/* 提交时才亮红，平时卡片保持干净 */
const showErr = ref(false)

/* 明细详情弹窗：列表只显示摘要，弹窗里改，点「完成」才写回 */
const lineDialog = ref(false)
const lineIndex = ref(0)
const lineDraft = ref(null)
function openLine (i) {
  lineIndex.value = i
  lineDraft.value = JSON.parse(JSON.stringify(form.lines[i]))
  lineDialog.value = true
}
function saveLine () {
  if (lineDraft.value) {
    if (!(lineDraft.value.rawName || '').trim()) {
      ElMessage.warning('品名必填')
      return
    }
    /* 有分箱明细时，件数和实收数量以分组合计为准 */
    applyGroups(lineDraft.value)
    Object.assign(form.lines[lineIndex.value], lineDraft.value)
  }
  lineDialog.value = false
}

/* 分箱明细一变，实收件数和实收数量立即跟着算，不用等「完成」 */
watch(
  () => (lineDraft.value && lineDraft.value.pkgGroups ? JSON.stringify(lineDraft.value.pkgGroups) : ''),
  () => { if (lineDraft.value) applyGroups(lineDraft.value) }
)

/* 收起时提示这一行还填了哪些次要字段 */
function extraHint (l) {
  const s = []
  if (l.sentQty && l.sentQty !== l.qty) s.push('送 ' + l.sentQty + (l.abnormal === '无' ? ' → 缺数' : ''))
  if (l.packing && l.packing !== '纸箱') s.push(l.packing)
  if ((l.pkgCount || 1) > 1 || (l.pkgUnit && l.pkgUnit !== '箱')) s.push((l.pkgCount || 1) + (l.pkgUnit || '箱'))
  if (l.packingStatus && l.packingStatus !== '正常') s.push('外包装' + l.packingStatus)
  if (l.abnormal && l.abnormal !== '无') s.push('异常' + l.abnormal)
  return s.join(' · ')
}

/* 实收 ≠ 送货时自动预选「缺数」，用户可以改成别的 */
watch(
  () => form.lines.map(l => `${l.sentQty}/${l.qty}`).join('|'),
  () => {
    form.lines.forEach(l => {
      if ((!l.abnormal || l.abnormal === '无') && +l.sentQty && +l.sentQty !== +l.qty) l.abnormal = '缺数'
      else if (l.abnormal === '缺数' && +l.sentQty === +l.qty) l.abnormal = '无'
    })
  }
)

/* 批次 LOT：进表单就按当前业务日期自动带号（和收货单号同一套「日期 + 流水」逻辑） */
let lotSeq = 0
const lotPrefixOf = () => (form.receiveAt || d.meta.now).slice(2, 10).replace(/-/g, '')
function initLotSeq () {
  const prefix = lotPrefixOf()
  lotSeq = d.deliveries.reduce((n, dv) => n + (dv.lines || []).filter(l => String(l.lot || '').startsWith(prefix)).length, 0)
}
function assignLot (l) {
  lotSeq += 1
  l.lot = lotPrefixOf() + String(lotSeq).padStart(4, '0')
}
initLotSeq()
form.lines.forEach(assignLot)
watch(() => (form.receiveAt || '').slice(0, 10), () => {
  initLotSeq()
  form.lines.forEach(assignLot)
})

const UNITS = ['个', '米', '卷', '千克', '套']
const SOURCE_TYPES = ['供应商送货', '客户退货', '其他物料', '待确认']
const isSupplier = computed(() => form.sourceType === '供应商送货')
/* 往来单位 / 对方单号的标签随来源类型变 */
const partyLabel = computed(() => ({
  供应商送货: '供应商', 客户退货: '客户名称', 其他物料: '来料单位', 待确认: '往来单位'
}[form.sourceType] || '供应商'))
const docLabel = '送货单号'
const PKG_UNITS = ['箱', '盒', '袋', '卷']
const PKG_UNIT_OF = { 纸箱: '箱', 纸盒: '盒', PE袋: '袋', 编带卷盘: '卷', 吸塑盒: '盒' }
/* 换包装方式时给一个默认包装单位，用户仍可手动改 */
function onPacking (l) {
  l.pkgUnit = PKG_UNIT_OF[l.packing] || '箱'
}
const pkgUnitOf = (l) => l.pkgUnit || '箱'
/* 分箱明细（可选）：同一行可能前几箱装满、后面几箱不满 */
const pkgGroupsOf = (l) => (l.pkgGroups || []).filter(g => (+g.count || 0) > 0 && (+g.qty || 0) > 0)
const groupTotals = (l) => pkgGroupsOf(l).reduce((t, g) => ({
  count: t.count + (+g.count || 0),
  qty: t.qty + (+g.count || 0) * (+g.qty || 0)
}), { count: 0, qty: 0 })
/* 弹窗里用短版：分组明细下方已经列了，这里只给合计，避免太长 */
const packConvShort = (l) => {
  const gs = pkgGroupsOf(l)
  if (!gs.length) return `1 ${pkgUnitOf(l)} ${perPackageOf(l)}`
  const t = groupTotals(l)
  return `${t.count} ${pkgUnitOf(l)} · 合计 ${t.qty} 个`
}
function applyGroups (l) {
  const t = groupTotals(l)
  if (t.count) { l.pkgCount = t.count; l.qty = t.qty }
}
function addGroup (l) {
  if (!l.pkgGroups) l.pkgGroups = []
  l.pkgGroups.push({ count: 1, qty: perPackageOf(l) || 0 })
}
/* 直接改实收数量 / 件数时清空分箱明细，避免两边对不上 */
function clearGroups (l) {
  if (l.pkgGroups && l.pkgGroups.length) l.pkgGroups = []
}
const SITES = ['东莞仓', '武汉仓']
const PACK_STATUS = ['正常', '破损', '受潮', '污染', '挤压', '其他']
const PACKINGS = ['纸箱', '纸盒', 'PE袋', '编带卷盘', '吸塑盒']
const ABNORMALS = ['无', '缺数', '破损', '受潮', '污染', '挤压', '其他']

/* 异常行数：有异常说明的行会进异常区，生成收货异常单 */
const abnormalCount = computed(() => form.lines.filter(l => l.abnormal && l.abnormal !== '无').length)
/* PC 分箱明细：按 LOT 在本行下方展开，不弹窗 */
const groupOpen = reactive({})
const toggleGroups = (l) => { groupOpen[l.lot] = !groupOpen[l.lot] }

/* 底部汇总条：行数 / 件数 / 异常行 */
const totalQty = computed(() => form.lines.reduce((n, l) => n + (+l.qty || 0), 0))
/* 提交中锁定按钮，防重复提交 */
const submitting = ref(false)

/* 收料员候选：当前登录人始终在列表里（默认选中他） */
const receiverOptions = computed(() => [...new Set([d.currentUser, ...RECEIVERS])])

/* 待检标识：默认按当天第 N 张收货单自动编号（待检101、102…），现场可改成实卡号 */
const autoTag = computed(() => {
  const date = (form.receiveAt || d.meta.now).slice(0, 10)
  const n = d.deliveries.filter(x => x.date === date).length
  return '待检' + String(101 + n)
})

/* 供应商名称：关键词检索主数据，但仍允许自由填写（认领是采购的事） */
function querySupplier (q, cb) {
  const k = (q || '').trim()
  cb(d.suppliers
    .filter(s => !k || s.name.includes(k) || (s.short || '').includes(k))
    .slice(0, 8)
    .map(s => ({ value: s.name, short: s.short || '' })))
}

const preview = computed(() => ({
  no: d.nextDeliveryNo(),
  date: (form.receiveAt || d.meta.now).slice(0, 10),
  noteDate: form.noteDate,
  receiveAt: form.receiveAt,
  receiver: form.receiver,
  warehouse: form.warehouse,
  packingStatus: form.packingStatus,
  storeArea: '待检区',
  storeTag: (form.storeTag || '').trim() || autoTag.value,
  supplierText: form.sourceName || '—',
  supplierCode: null,
  supplierNoteNo: form.sourceDocNo,
  sourceType: form.sourceType,
  sourceName: form.sourceName,
  contact: form.contact,
  phone: form.phone,
  buyerOrg: form.buyerOrg,
  addr: form.addr,
  photoAt: form.photos.note,
  photos: { ...form.photos },
  lines: form.lines.map((l, i) => ({
    ...l, ln: i + 1, amount: (l.sentQty || 0) * (l.price || 0)
  }))
}))

function addLine () {
  const l = { rawName: '', spec: '', desc: '', brand: '', sentQty: 0, qty: 0, unit: '个', price: 0, taxRate: 13, packing: '纸箱', pkgUnit: '箱', pkgCount: 1, perPackage: 0, packingStatus: '正常', abnormal: '无', abnormalDesc: '', pkgGroups: [] }
  assignLot(l)
  form.lines.push(l)
}
function delLine (i) { form.lines.splice(i, 1) }

/* 演示版拍照留痕：只记时间戳，不上传真图（时间用演示业务时钟，保持全站日期一致） */
function markPhoto (kind = 'note') {
  form.photos[kind] = d.meta.now
}
/* PC 端一个按钮记齐三处留痕位 */
const allPhotos = computed(() => !!(form.photos.note && form.photos.goods && form.photos.packing))
function markAllPhotos () {
  markPhoto('note')
  markPhoto('goods')
  markPhoto('packing')
}

/* ---- PAD：拍照 → 模拟识别 → 回填 ----
   以后接真 OCR，只需要把这个函数换成上传照片调接口，返回同样的结构 */
const parsing = ref(false)

/* 供应商口径的品名（纸单上是供应商自己的叫法，不一定等于我们的产品名） */
const SUPPLIER_NAMES = {
  'RHT-634-3325-03': 'M12-3P A扣金属母插头 屏蔽',
  'RHT-634-3538-T-3PE': 'M12公头 焊接直式',
  'RHT-634-3539-L-4PE': 'M12母头组装插头 焊接 屏蔽'
}

/* 识别出来的就是「第一家供应商的第一张采购订单」的未到货明细 */
function parseDeliveryPhoto () {
  const typed = (form.sourceName || '').trim()
  const sup0 = typed ? d.suppliers.find(s => s.name.includes(typed) || (s.short || '').includes(typed)) : null
  const po = (sup0 && d.purchaseOrders.find(p => p.supplierCode === sup0.code && p.lines.some(l => (l.arrivedQty || 0) < l.qty))) ||
    d.purchaseOrders.find(p => p.lines.some(l => (l.arrivedQty || 0) < l.qty)) ||
    d.purchaseOrders[0]
  const sup = d.suppliers.find(s => s.code === (po ? po.supplierCode : '') ) ||
    d.suppliers.find(s => s.code === (sup0 ? sup0.code : '')) ||
    d.suppliers[0]
  const lines = (po ? po.lines : [])
    .filter(l => (l.arrivedQty || 0) < l.qty)
    .map(l => {
      const p = d.productsByCode[l.productCode] || {}
      const alias = d.aliases.find(a => a.supplierCode === sup.code && a.productCode === l.productCode)
      const q = l.qty - (l.arrivedQty || 0)
      return {
        rawName: SUPPLIER_NAMES[l.productCode] || (alias && alias.rawName) || p.name || l.productCode,
        spec: l.productCode,
        desc: '',
        brand: p.brand || '',
        sentQty: q,
        qty: q,
        unit: p.unit || '个',
        price: l.price || 0,
        taxRate: 13,
        packing: '纸箱',
        pkgUnit: '箱',
        pkgCount: 1,
        perPackage: q,
        packingStatus: '正常',
        abnormal: '无',
        abnormalDesc: '',
        pkgGroups: []
      }
    })
  return new Promise(resolve => {
    setTimeout(() => resolve({
      supplierText: sup.short || sup.name,
      supplierNoteNo: 'DS-2026120907',
      contact: '张伟',
      phone: '13700008888',
      poNo: po ? po.no : '',
      lines
    }), 1400)
  })
}

async function shootAndParse () {
  if (parsing.value) return
  parsing.value = true
  const data = await parseDeliveryPhoto()
  form.sourceType = '供应商送货'
  form.sourceName = data.supplierText
  form.sourceDocNo = data.supplierNoteNo
  form.contact = data.contact
  form.phone = data.phone
  form.photos.note = d.meta.now
  form.lines = data.lines.map(l => ({ ...l }))
  form.lines.forEach(assignLot)
  const total = data.lines.reduce((n, l) => n + l.qty, 0)
  parsing.value = false
  ElMessage.success(`已识别：${data.lines.length} 行 / ${total} 件，请核对后提交`)
}

function submit () {
  if (submitting.value) return
  showErr.value = true
  if (isSupplier.value && !(form.sourceName || '').trim()) return ElMessage.warning('请填写送货单上的供应商名称')
  const bad = form.lines.findIndex(l => !l.rawName || !l.qty)
  if (bad >= 0) return ElMessage.warning(`第 ${bad + 1} 行：品名和实收数量必填`)
  const badAbn = form.lines.findIndex(l => l.abnormal === '其他' && !(l.abnormalDesc || '').trim())
  if (badAbn >= 0) return ElMessage.warning(`第 ${badAbn + 1} 行：异常说明选了「其他」，请填写异常描述`)
  /* 送货数量没填就按实收数量算（纸单上通常一致） */
  const lines = form.lines.map(l => ({ ...l, sentQty: l.sentQty || l.qty }))
  submitting.value = true
  const { delivery } = d.registerArrival({ ...form, lines })
  showErr.value = false
  if (isSupplier.value) {
    ElMessage.success(`送货单 ${delivery.no} 已登记，进入待匹配池`)
    router.push({ path: '/purchase/match', query: { no: delivery.no } })
  } else if (form.sourceType === '待确认') {
    ElMessage.success(`收货单 ${delivery.no} 已登记，等待采购确认来源`)
    resetForm()
  } else {
    ElMessage.success(`收货单 ${delivery.no} 已登记（${form.sourceType}，无需匹配）`)
    resetForm()
  }
}

function resetForm () {
  submitting.value = false
  showErr.value = false
  form.lines = [
    { rawName: '', spec: '', desc: '', brand: '', sentQty: 0, qty: 0, unit: '个', price: 0, taxRate: 13, packing: '纸箱', pkgUnit: '箱', pkgCount: 1, perPackage: 0, packingStatus: '正常', abnormal: '无', abnormalDesc: '', pkgGroups: [] }
  ]
  initLotSeq()
  form.lines.forEach(assignLot)
}

/* 包装换算：实收数量 ÷ 件数 */
function perPackageOf (l) {
  const n = Number(l.pkgCount) || 0
  return n ? Math.round((Number(l.qty) || 0) / n) : 0
}
/* 价格口径：登记阶段仓库不填价，单价 / 税率由采购匹配订单时带回（见 demo.js matchLineSplit） */
</script>

<template>
  <div class="page-head">
    <h2>送货单登记</h2>
    <span class="desc">仓库只照抄送货单，不判断料号 —— 匹配是采购的事</span>
    <span class="spacer" />
    <el-radio-group v-model="padMode" size="small">
      <el-radio-button value="pc">PC 端</el-radio-button>
      <el-radio-button value="pad">PAD 现场</el-radio-button>
    </el-radio-group>
  </div>

  <!-- PC 端 -->
  <div v-if="padMode === 'pc'">
    <div class="panel">
        <div class="panel-h">
          <b>到货登记</b>
          <span class="chip">单号 {{ preview.no }} 自动生成</span>
          <span class="spacer" />
          <span class="tiny muted2">业务日期 {{ d.meta.date }}</span>
        </div>
        <div class="panel-b">
          <el-form label-width="76px" size="small">
            <div class="form-grid">
              <el-form-item label="来源类型">
                <el-select v-model="form.sourceType" style="width:100%">
                  <el-option v-for="t in SOURCE_TYPES" :key="t" :label="t" :value="t" />
                </el-select>
              </el-form-item>
              <el-form-item :label="partyLabel" :required="isSupplier">
                <el-autocomplete
                  v-if="isSupplier"
                  v-model="form.sourceName"
                  :fetch-suggestions="querySupplier"
                  placeholder="输入关键词检索供应商，也可直接手填"
                  style="width:100%"
                />
                <el-input v-else v-model="form.sourceName" :placeholder="'纸单上的' + partyLabel" />
                <div v-if="isSupplier" class="tiny muted2" style="line-height:1.5;margin-top:2px">仓库不用认主数据，采购在「到货匹配」里认领</div>
                <div v-else class="tiny muted2" style="line-height:1.5;margin-top:2px">这类到货不进入匹配，登记后由采购确认处理</div>
              </el-form-item>
              <el-form-item :label="docLabel">
                <el-input v-model="form.sourceDocNo" placeholder="选填，纸单上的编号" />
              </el-form-item>
              <el-form-item label="送货单日期">
                <el-date-picker v-model="form.noteDate" type="date" value-format="YYYY-MM-DD" style="width:100%" />
              </el-form-item>
              <el-form-item label="收货时间">
                <el-date-picker
                  v-model="form.receiveAt" type="datetime"
                  format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" style="width:100%"
                />
              </el-form-item>
              <el-form-item label="收货仓库">
                <el-select v-model="form.warehouse" style="width:100%">
                  <el-option v-for="w in SITES" :key="w" :label="w" :value="w" />
                </el-select>
              </el-form-item>
              <el-form-item label="收料员">
                <el-select v-model="form.receiver" style="width:100%">
                  <el-option v-for="r in receiverOptions" :key="r" :label="r" :value="r" />
                </el-select>
              </el-form-item>
              <el-form-item label="外包装情况">
                <el-select v-model="form.packingStatus" style="width:100%">
                  <el-option v-for="p in PACK_STATUS" :key="p" :label="p" :value="p" />
                </el-select>
              </el-form-item>
              <el-form-item label="存放">
                <div class="row-flex" style="gap:6px;width:100%">
                  <span class="small" style="white-space:nowrap">待检区</span>
                  <el-input v-model="form.storeTag" :placeholder="autoTag + '（自动）'" style="flex:1" />
                  <el-button link type="primary" @click="form.storeTag = ''">自动</el-button>
                </div>
                <div v-if="abnormalCount" class="tiny warn-txt" style="line-height:1.5;margin-top:2px">
                  异常 {{ abnormalCount }} 行 → 异常区，提交后生成收货异常单
                </div>
              </el-form-item>
              <el-form-item label="联系人">
                <el-input v-model="form.contact" />
              </el-form-item>
              <el-form-item label="联系电话">
                <el-input v-model="form.phone" />
              </el-form-item>
              <el-form-item label="购货单位">
                <el-input v-model="form.buyerOrg" />
              </el-form-item>
              <el-form-item label="送货地址" class="span-all">
                <el-input v-model="form.addr" />
              </el-form-item>
            </div>
          </el-form>
        </div>
      </div>

    <div class="panel" style="margin-top:12px">
      <div class="panel-h">
        <b>收货明细</b>
        <span class="spacer" />
        <span class="tiny muted2">实收数量 ÷ 实收件数 = 包装换算</span>
        <el-button size="small" @click="addLine"><el-icon><Plus /></el-icon> 加一行</el-button>
      </div>
      <div class="panel-b">
          <div class="pc-lines">
            <div v-for="(l, i) in form.lines" :key="i" class="pc-line-wrap">
              <div class="pc-line" :class="{ bad: showErr && !l.rawName }">
                <span class="pc-lot mono" title="批次 LOT 自动生成">{{ l.lot }}</span>
                <span class="pl-no">{{ i + 1 }}</span>
                <el-input v-model="l.rawName" size="small" placeholder="品名照抄送货单" class="pc-name" />
                <el-input v-model="l.spec" size="small" placeholder="料号" class="pc-spec" />
                <span class="pc-tag">送</span>
                <el-input-number v-model="l.sentQty" size="small" :min="0" :controls="false" class="pc-qty" />
                <span class="pc-tag">收</span>
                <el-input-number v-model="l.qty" size="small" :min="0" :controls="false" :disabled="(l.pkgGroups || []).length > 0" class="pc-qty" @change="clearGroups(l)" />
                <el-select v-model="l.unit" size="small" class="pc-unit">
                  <el-option v-for="u in UNITS" :key="u" :label="u" :value="u" />
                </el-select>
                <el-select v-model="l.packing" size="small" class="pc-pack-way" @change="onPacking(l)">
                  <el-option v-for="p in PACKINGS" :key="p" :label="p" :value="p" />
                </el-select>
                <el-input-number v-model="l.pkgCount" size="small" :min="1" :controls="false" :disabled="(l.pkgGroups || []).length > 0" class="pc-count" @change="clearGroups(l)" />
                <el-select v-model="l.pkgUnit" size="small" class="pc-pkg-unit">
                  <el-option v-for="u in PKG_UNITS" :key="u" :label="u" :value="u" />
                </el-select>
                <span class="pc-pack">{{ packConvShort(l) }}</span>
                <el-select v-model="l.packingStatus" size="small" class="pc-packst">
                  <el-option v-for="p in PACK_STATUS" :key="p" :label="p" :value="p" />
                </el-select>
                <el-select v-model="l.abnormal" size="small" class="pc-abn">
                  <el-option v-for="a in ABNORMALS" :key="a" :label="a" :value="a" />
                </el-select>
                <el-input
                  v-if="l.abnormal !== '无'"
                  v-model="l.abnormalDesc" size="small" class="pc-abndesc"
                  :placeholder="l.abnormal === '其他' ? '异常描述（必填）' : '异常描述（选填）'"
                />
                <span v-if="showErr && !l.rawName" class="pl-hint">品名必填</span>
                <span style="flex:1" />
                <button class="pc-group-btn" :class="{ on: (l.pkgGroups || []).length }" @click.prevent="toggleGroups(l)">
                  {{ (l.pkgGroups || []).length ? `分箱 ${groupTotals(l).count}${pkgUnitOf(l)} · ${groupTotals(l).qty}` : '分箱' }}
                </button>
                <el-button link type="danger" size="small" class="pl-del" @click="delLine(i)">
                  <el-icon><Delete /></el-icon>
                </el-button>
              </div>
              <div v-if="groupOpen[l.lot]" class="pc-groups">
                <div class="pc-groups-head">
                  <span class="pl-lb" style="margin:0">分箱明细</span>
                  <span class="tiny muted2">组 = 件数 × 每件数量，合计自动写回件数和实收</span>
                  <span style="flex:1" />
                  <button class="pl-link" @click.prevent="addGroup(l)">＋ 加一组</button>
                </div>
                <div v-for="(g, gi) in (l.pkgGroups || [])" :key="gi" class="pkg-row">
                  <el-input-number v-model="g.count" size="small" :min="1" :controls="false" class="pl-num" style="width:62px" @change="applyGroups(l)" />
                  <span class="tiny muted2">{{ pkgUnitOf(l) }} ×</span>
                  <el-input-number v-model="g.qty" size="small" :min="0" :controls="false" class="pl-num" style="width:84px" @change="applyGroups(l)" />
                  <span class="tiny muted2">个</span>
                  <span style="flex:1" />
                  <button class="pl-link" @click.prevent="l.pkgGroups.splice(gi, 1); applyGroups(l)">删除</button>
                </div>
                <div v-if="!(l.pkgGroups || []).length" class="tiny muted2">还没有分组，点「＋ 加一组」</div>
                <div v-else class="tiny muted2">合计 {{ groupTotals(l).count }} {{ pkgUnitOf(l) }} / {{ groupTotals(l).qty }} 个</div>
              </div>
            </div>
          </div>

          <div class="sum-bar">
            <button class="shot" :class="{ on: allPhotos }" @click="markAllPhotos">
              <el-icon><Camera /></el-icon> 拍照留痕
              <span class="shot-st">{{ allPhotos ? '✓ 已留痕' : '未拍' }}</span>
            </button>
            <span class="tiny muted2">演示版只记时间，不上传图片</span>
            <span class="spacer" style="flex:1" />
            <span class="small muted">
              {{ form.lines.length }} 行 · {{ totalQty }} 件
              <span v-if="abnormalCount" class="warn-txt"> · 异常 {{ abnormalCount }} 行</span>
            </span>
            <el-button size="small" @click="resetForm">清空明细</el-button>
            <el-button size="small" type="primary" :loading="submitting" :disabled="!d.can('arrival.create')" @click="submit">
              <el-icon><Van /></el-icon> 提交到货登记
            </el-button>
          </div>
          <div v-if="!d.can('arrival.create')" class="tiny warn-txt" style="margin-top:6px">
            当前角色「{{ d.role === 'purchase' ? '采购员' : d.role }}」无登记权限 —— 切到「仓库员」再试。
          </div>
        </div>
      </div>
  </div>

  <!-- PAD 现场 -->
  <div v-else style="display:grid;grid-template-columns:390px minmax(0,1fr);gap:20px;align-items:start;justify-items:center">
    <PadFrame>
      <template #right><span class="tiny" style="opacity:.85">仓库员</span></template>
      <div class="card" style="background:#fff;border-radius:8px;padding:12px;margin-bottom:10px">
        <el-button
          type="primary" plain
          style="width:100%;margin-bottom:8px"
          :loading="parsing"
          @click="shootAndParse"
        >
          <el-icon v-if="!parsing"><Camera /></el-icon>
          {{ parsing ? '识别中…' : form.photos.note ? '重拍并重新识别' : '拍照留痕 · 自动带出信息' }}
        </el-button>

        <div class="row-flex" style="gap:6px;margin-bottom:8px">
          <div style="flex:1;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">送货单日期</div>
            <el-date-picker v-model="form.noteDate" type="date" size="small" value-format="YYYY-MM-DD" style="width:100%" />
          </div>
          <div style="flex:1.2;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">收货时间</div>
            <el-date-picker
              v-model="form.receiveAt" type="datetime" size="small"
              format="YYYY-MM-DD HH:mm" value-format="YYYY-MM-DD HH:mm" style="width:100%"
            />
          </div>
        </div>

        <div class="row-flex" style="gap:6px;margin-bottom:8px">
          <div style="flex:1;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">收货仓库</div>
            <el-select v-model="form.warehouse" size="small" style="width:100%">
              <el-option v-for="w in SITES" :key="w" :label="w" :value="w" />
            </el-select>
          </div>
          <div style="flex:1.2;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">外包装情况</div>
            <el-select v-model="form.packingStatus" size="small" style="width:100%">
              <el-option v-for="p in PACK_STATUS" :key="p" :label="p" :value="p" />
            </el-select>
          </div>
        </div>

        <div style="margin-bottom:8px">
          <div class="tiny muted2" style="margin-bottom:4px">来源类型</div>
          <el-select v-model="form.sourceType" size="small" style="width:100%">
            <el-option v-for="t in SOURCE_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
        </div>

        <div class="row-flex" style="gap:6px;margin-bottom:8px;align-items:flex-start">
          <div style="flex:1;min-width:0">
            <div class="row-flex pl-label-row">
              <span class="pl-lbl" style="margin-bottom:0">存放标识</span>
              <span style="flex:1" />
              <button class="pl-link" @click.prevent="form.storeTag = ''">↻ 自动编号</button>
            </div>
            <el-input v-model="form.storeTag" size="small" :placeholder="autoTag + '（自动）'">
              <template #prefix><span class="pl-prefix">待检区</span></template>
            </el-input>
          </div>
          <div style="flex:1;min-width:0">
            <div class="pl-lbl">收料员</div>
            <el-select v-model="form.receiver" size="small" style="width:100%">
              <el-option v-for="r in receiverOptions" :key="r" :label="r" :value="r" />
            </el-select>
          </div>
        </div>
        <div v-if="abnormalCount" class="tiny warn-txt" style="margin:-4px 0 8px;padding-left:0">
          异常 {{ abnormalCount }} 行 → 异常区，提交后生成收货异常单
        </div>

        <div class="tiny muted2" style="margin-bottom:4px">{{ partyLabel }}（照抄纸单）</div>
        <el-autocomplete
          v-if="isSupplier"
          v-model="form.sourceName"
          :fetch-suggestions="querySupplier"
          size="small"
          placeholder="输入关键词检索，或直接手填"
          style="width:100%;margin-bottom:8px"
        />
        <el-input
          v-else
          v-model="form.sourceName"
          size="small"
          :placeholder="'纸单上的' + partyLabel"
          style="width:100%;margin-bottom:8px"
        />

        <div class="row-flex" style="gap:6px;margin-bottom:8px">
          <div style="flex:1;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">收货单号（自动生成）</div>
            <el-input :model-value="preview.no" size="small" disabled />
          </div>
          <div style="flex:1;min-width:0">
            <div class="tiny muted2" style="margin-bottom:4px">{{ docLabel }}（选填）</div>
            <el-input v-model="form.sourceDocNo" size="small" placeholder="纸质单编号" />
          </div>
        </div>

        <div class="tiny muted2" style="margin-bottom:4px">送货明细 {{ form.lines.length }} 行</div>
        <div
          v-for="(l, i) in form.lines" :key="i"
          class="pad-line"
          :class="{ bad: showErr && !l.rawName }"
        >
          <div class="pl-head">
            <span class="pl-no">{{ i + 1 }}</span>
            <el-input v-model="l.rawName" size="small" placeholder="品名照抄送货单" class="pl-name" />
            <el-button link type="danger" size="small" class="pl-del" @click="delLine(i)">
              <el-icon><Delete /></el-icon>
            </el-button>
          </div>
          <div v-if="showErr && !l.rawName" class="pl-hint">品名必填</div>

          <div class="pl-main">
            <label class="pl-f pl-f-qty">
              <span class="pl-lb">实收</span>
              <el-input-number v-model="l.qty" size="small" :min="0" :controls="false" class="pl-num" @change="clearGroups(l)" />
            </label>
            <label class="pl-f pl-f-unit">
              <span class="pl-lb">单位</span>
              <el-select v-model="l.unit" size="small">
                <el-option v-for="u in UNITS" :key="u" :label="u" :value="u" />
              </el-select>
            </label>
            <button class="pl-more" @click.prevent="openLine(i)">详情 ›</button>
          </div>

          <div v-if="extraHint(l)" class="pl-summary">{{ extraHint(l) }}</div>
        </div>
        <el-button size="small" style="width:100%;margin-left:0;margin-bottom:8px" @click="addLine">
          <el-icon><Plus /></el-icon> 加一行
        </el-button>
        <el-button type="primary" style="width:100%;margin-left:0;margin-top:6px" :disabled="!d.can('arrival.create')" @click="submit">
          提交到货登记
        </el-button>
        <div class="tiny muted2" style="text-align:center;margin-top:6px">
          {{ isSupplier ? '提交后进入待匹配池，由采购匹配供应商/料号，检验合格后放行入库'
            : form.sourceType === '待确认' ? '提交后等待采购确认来源，不进入匹配'
            : '提交后仅登记，无需匹配（由采购确认处理）' }}
        </div>
      </div>
    </PadFrame>

    <div>
      <div class="panel">
        <div class="panel-h"><b>PAD 端说明</b></div>
        <div class="panel-b small muted" style="line-height:2">
          手机上就是这个界面：<b>填供应商名称 → 扫供应商单号 → 增删明细 → 拍照 → 提交</b>。<br />
          用真机时，USB/蓝牙扫码枪是键盘模拟输入，聚焦到「供应商送货单号」输入框就能直接扫
          （供应商的纸质单一般带条码），<b>不需要装 App、不需要原生开发</b>。<br />
          车间没网也没关系：提交先落本地缓存，联网后自动补传（演示版直接用浏览器存储模拟）。
        </div>
      </div>
      <div class="panel">
        <div class="panel-h"><b>凭证快照</b></div>
        <div class="panel-b" style="padding:10px">
          <DeliveryNote :delivery="preview" compact :show-money="false" />
        </div>
      </div>
    </div>
  </div>

  <!-- PAD 明细详情弹窗：列表只做摘要，点「详情」在这里填 -->
  <el-dialog
    v-model="lineDialog"
    :title="lineDraft ? `第 ${lineIndex + 1} 行 · ${lineDraft.rawName || '新明细'}` : '明细'"
    :width="padMode === 'pc' ? '560px' : '360px'"
    append-to-body
    :class="padMode === 'pc' ? 'arrival-dlg dlg-pc' : 'arrival-dlg'"
  >
    <template v-if="lineDraft">
      <div class="dlg-lot">
        <span class="pl-lb" style="margin:0">批次 LOT</span>
        <span class="mono">{{ lineDraft.lot || '提交后自动生成' }}</span>
        <span v-if="lineDraft.abnormal !== '无'" class="warn-txt">→ 异常区</span>
      </div>
      <div class="dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">品名（必填）</span>
          <el-input v-model="lineDraft.rawName" size="small" placeholder="品名照抄送货单" />
        </label>
      </div>
      <div class="dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">料号（选填）</span>
          <el-input v-model="lineDraft.spec" size="small" placeholder="纸单上的料号" />
        </label>
      </div>
      <div class="pl-grid2 dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">送货数</span>
          <el-input-number v-model="lineDraft.sentQty" size="small" :min="0" :controls="false" class="pl-num" />
        </label>
        <label class="pl-f">
          <span class="pl-lb">包装方式</span>
          <el-select v-model="lineDraft.packing" size="small" @change="onPacking(lineDraft)">
            <el-option v-for="p in PACKINGS" :key="p" :label="p" :value="p" />
          </el-select>
        </label>
      </div>
      <div class="pl-grid3 dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">实收数量</span>
          <el-input-number v-if="!(lineDraft.pkgGroups || []).length" v-model="lineDraft.qty" size="small" :min="0" :controls="false" class="pl-num" />
          <div v-else class="pl-ro mono">{{ lineDraft.qty }}</div>
        </label>
        <label class="pl-f">
          <span class="pl-lb">实收件数</span>
          <el-input-number v-model="lineDraft.pkgCount" size="small" :min="1" :controls="false" class="pl-num" />
        </label>
        <label class="pl-f">
          <span class="pl-lb">包装单位</span>
          <el-select v-model="lineDraft.pkgUnit" size="small">
            <el-option v-for="u in PKG_UNITS" :key="u" :label="u" :value="u" />
          </el-select>
        </label>
      </div>
      <div class="pl-grid2 dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">包装换算（自动）</span>
          <div class="pl-ro mono">{{ packConvShort(lineDraft) }}</div>
        </label>
        <label class="pl-f">
          <span class="pl-lb">外包装</span>
          <el-select v-model="lineDraft.packingStatus" size="small">
            <el-option v-for="p in PACK_STATUS" :key="p" :label="p" :value="p" />
          </el-select>
        </label>
      </div>
      <div class="dlg-grid">
        <div class="row-flex" style="margin-bottom:4px">
          <span class="pl-lb" style="margin:0">分箱明细（可选）</span>
          <span style="flex:1" />
          <button class="pl-link" @click.prevent="addGroup(lineDraft)">＋ 加一组</button>
        </div>
        <div v-for="(g, gi) in (lineDraft.pkgGroups || [])" :key="gi" class="pkg-row">
          <el-input-number v-model="g.count" size="small" :min="1" :controls="false" class="pl-num" style="width:62px" @change="applyGroups(lineDraft)" />
          <span class="tiny muted2">{{ pkgUnitOf(lineDraft) }} ×</span>
          <el-input-number v-model="g.qty" size="small" :min="0" :controls="false" class="pl-num" style="width:84px" @change="applyGroups(lineDraft)" />
          <span class="tiny muted2">个</span>
          <span style="flex:1" />
          <button class="pl-link" @click.prevent="lineDraft.pkgGroups.splice(gi, 1); applyGroups(lineDraft)">删除</button>
        </div>
        <div v-if="(lineDraft.pkgGroups || []).length" class="tiny muted2">
          合计 {{ groupTotals(lineDraft).count }} {{ pkgUnitOf(lineDraft) }} / {{ groupTotals(lineDraft).qty }} 个
        </div>
      </div>
      <div class="pl-grid2 dlg-grid">
        <label class="pl-f">
          <span class="pl-lb">异常说明</span>
          <el-select v-model="lineDraft.abnormal" size="small">
            <el-option v-for="a in ABNORMALS" :key="a" :label="a" :value="a" />
          </el-select>
        </label>
        <label class="pl-f">
          <span class="pl-lb">异常描述</span>
          <el-input v-model="lineDraft.abnormalDesc" size="small" :disabled="lineDraft.abnormal === '无'" :placeholder="lineDraft.abnormal === '其他' ? '必填' : '选填'" />
        </label>
      </div>
    </template>
    <template #footer>
      <el-button size="small" @click="lineDialog = false">取消</el-button>
      <el-button size="small" type="primary" @click="saveLine">完成</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.pad-line {
  border: 1px solid #e6eaef; border-radius: 6px; padding: 6px 8px; margin-bottom: 7px;
  background: #fff;
}
.pad-line.bad { border-color: #f0d6d6; border-left: 2px solid #e08b8b; }
.pl-head { display: flex; align-items: center; gap: 6px; }
.pl-no {
  flex: 0 0 16px; text-align: center; font-size: 11px; color: #94a3b8;
  font-variant-numeric: tabular-nums;
}
.pl-name { flex: 1; min-width: 0; }
.pl-del { padding: 0 2px; flex: 0 0 auto; }
.pl-hint { font-size: 10px; color: #d98080; padding-left: 22px; margin-top: 3px; }
.pl-main { display: flex; align-items: flex-end; gap: 6px; margin-top: 6px; padding-left: 22px; }
.pl-f-qty { flex: 0 0 76px; }
.pl-f-unit { flex: 0 0 62px; }
.pl-more {
  margin-left: auto; height: 26px; padding: 0; border: 0; background: none;
  font-size: 11px; color: #0f766e; white-space: nowrap; align-self: center;
}
.pl-summary {
  margin: 5px 0 0 22px; font-size: 10px; line-height: 1.4; color: #94a3b8;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pl-prefix { font-size: 11px; color: #94a3b8; }
.pl-label-row { height: 18px; align-items: center; margin-bottom: 4px; }
.pl-lbl {
  display: block; height: 18px; line-height: 18px; margin-bottom: 4px;
  font-size: 10px; color: #94a3b8; white-space: nowrap;
}
.pl-link {
  height: 18px; padding: 0; border: 0; background: none;
  font-size: 11px; line-height: 18px; color: #0f766e; white-space: nowrap;
}
.pl-grid2, .pl-grid3 { display: grid; gap: 6px; margin-top: 5px; padding-left: 22px; }
.pl-grid2 { grid-template-columns: 1fr 1.08fr; }
.pl-grid3 { grid-template-columns: 1fr 1fr 1fr; }
.dlg-grid { padding-left: 0; margin-top: 8px; }
/* PC 端：表单三列、凭证栏固定、明细卡片两列、弹窗三列 */
.form-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 16px; }
@media (min-width: 1000px) { .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 1400px) { .form-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1700px) { .form-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.form-grid .span-all { grid-column: 1 / -1; }
/* PC 收货明细：一行货一条，横向铺开（手机才需要竖排卡片） */
.pc-line-wrap { margin-bottom: 6px; }
.pc-line {
  display: flex; align-items: center; flex-wrap: wrap; gap: 5px;
  padding: 5px 8px;
  border: 1px solid #e6eaef; border-radius: 6px; background: #fff;
}
.pc-groups {
  border: 1px solid #e6eaef; border-top: 0; border-radius: 0 0 6px 6px;
  padding: 6px 10px 8px 34px; background: #fafbfc; margin-top: -1px;
}
.pc-groups-head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.pc-group-btn {
  border: 0; background: none; padding: 0 2px; font-size: 11px; color: #94a3b8; white-space: nowrap;
}
.pc-group-btn.on { color: #0f766e; }
.pc-line.bad { border-color: #f0d6d6; border-left: 2px solid #e08b8b; }
.pc-name { flex: 1 1 200px; min-width: 150px; }
.pc-spec { flex: 0 0 122px; }
.pc-qty { flex: 0 0 88px; }
.pc-unit { flex: 0 0 64px; }
.pc-pack-way { flex: 0 0 82px; }
.pc-count { flex: 0 0 60px; }
.pc-pkg-unit { flex: 0 0 62px; }
.pc-packst { flex: 0 0 74px; }
.pc-abn { flex: 0 0 76px; }
.pc-abndesc { flex: 0 0 128px; }
.pc-lot { flex: 0 0 auto; font-size: 10px; color: #94a3b8; }
.pc-tag { font-size: 11px; color: #94a3b8; }
.pc-pack { flex: 0 0 auto; font-size: 10px; color: #94a3b8; white-space: nowrap; }
.pc-line .pl-hint { flex: 0 0 auto; padding-left: 0; margin-top: 0; }
.sum-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.dlg-pc .pl-grid2, .dlg-pc .pl-grid3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pkg-row { display: flex; align-items: center; gap: 5px; margin-bottom: 4px; }
.arrival-dlg :global(.el-dialog__body) { max-height: 60vh; overflow-y: auto; padding-top: 8px; }
.pl-ro {
  height: 24px; line-height: 24px; padding: 0 8px; border: 1px dashed #dfe5ec;
  border-radius: 4px; font-size: 12px; color: #475569; background: #fafbfc;
}
.dlg-lot {
  display: flex; align-items: center; gap: 6px;
  padding: 5px 8px; background: #f7fafc; border-radius: 5px; font-size: 12px;
}
.pl-f { display: block; min-width: 0; }
.pl-lb {
  display: block; font-size: 10px; line-height: 1.2; color: #94a3b8; margin-bottom: 3px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pad-line .el-select, .pad-line .el-input-number, .pad-line .el-input { width: 100%; }
.pl-num :deep(.el-input__inner) { text-align: right; font-variant-numeric: tabular-nums; }

/* 拍照留痕位 */
.shot-row { display: flex; gap: 6px; flex-wrap: wrap; }
.shot {
  display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px;
  border: 1px dashed #cfd8e2; border-radius: 5px; background: #fbfcfd; font-size: 12px; color: #64748b;
}
.shot.on { border-style: solid; border-color: #86c5a5; background: #f2fbf5; color: #15803d; }
.shot-st { font-size: 10px; color: #a8b3bf; }
.shot.on .shot-st { color: #15803d; }
</style>
