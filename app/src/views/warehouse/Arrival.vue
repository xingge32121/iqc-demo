<script setup>
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import DeliveryNote from '../../components/DeliveryNote.vue'
import PhoneShell from '../../components/mobile/PhoneShell.vue'

const d = useDemo()
const router = useRouter()
const padMode = ref(window.innerWidth < 640 ? 'pad' : 'pc')

const makeLine = () => ({
  rawName: '', spec: '', desc: '', brand: '', sentQty: 0, qty: 0, unit: '个',
  price: 0, taxRate: 13, packing: '纸箱', pkgUnit: '箱', pkgCount: 1, perPackage: 0,
  packingStatus: '正常', abnormal: '无', abnormalDesc: '',
  pkgGroups: [], countSegs: [], counted: false, photos: []
})
const form = reactive({
  /* 仓库只照抄纸单：往来单位名称手填，不认主数据；来源类型默认供应商送货 */
  sourceType: '供应商送货',
  sourceName: '',
  sourceDocNo: '',
  noteDate: d.meta.date,
  receiveAt: d.meta.now,
  receiver: '',
  warehouse: '',
  zoneCode: '',
  binCode: '',
  packingStatus: '正常',
  storeTag: '',
  photos: { note: '', goods: '', packing: '' },
  lines: [makeLine()]
})

/* 提交时才亮红，平时卡片保持干净 */
const showErr = ref(false)

/* ---- 草稿：现场录一半刷新也不丢，照片随行一起存本机 ---- */
const DRAFT_KEY = 'qms-arrival-draft-v1'
const draftSavedAt = ref('')
const draftError = ref('')
let draftTimer = null
function readDraft () {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const obj = JSON.parse(raw)
    return obj && Array.isArray(obj.lines) && obj.lines.length ? obj : null
  } catch (e) { return null }
}
function saveDraft () {
  try {
    const at = new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...form, savedAt: at }))
    draftSavedAt.value = at
    draftError.value = ''
  } catch (e) {
    draftError.value = '本机空间不足，草稿未保存（可减少照片后重试）'
  }
}
function clearDraft () {
  try { localStorage.removeItem(DRAFT_KEY) } catch (e) {}
  draftSavedAt.value = ''
  draftError.value = ''
}
const restoredDraft = readDraft()
if (restoredDraft) {
  Object.keys(form).forEach(k => {
    if (k !== 'lines' && restoredDraft[k] !== undefined) form[k] = restoredDraft[k]
  })
  form.lines = restoredDraft.lines.map(l => ({
    ...makeLine(), ...l,
    photos: Array.isArray(l.photos) ? l.photos : [],
    countSegs: Array.isArray(l.countSegs) ? l.countSegs : [],
    pkgGroups: Array.isArray(l.pkgGroups) ? l.pkgGroups : []
  }))
  draftSavedAt.value = restoredDraft.savedAt || '已恢复'
}

/* ---- 现场三屏：送货单(doc) / 商品盘点(count) / 提交汇总(summary) ---- */
const padScreen = ref('doc')
const countIndex = ref(-1)
const docSheet = ref(false)
const segErr = ref('')
const segOpen = ref(false)
/* PC 对齐手机端：每行分段展开状态 + 提交前汇总弹窗 */
const pcSegOpen = reactive({})
const pcSummaryOpen = ref(false)
function togglePcSegs (l) {
  segsOf(l).forEach(s => { if (s.perBox === undefined) s.perBox = perBoxOf(s) })
  pcSegOpen[l.lot] = !pcSegOpen[l.lot]
}
const activeLine = computed(() => form.lines[countIndex.value] || null)
/* 有有效分段也算已盘：提交时按分段合计收，不再要求先点「保存盘点」 */
const rowCounted = (l) => l.counted || hasSegs(l)
const countedRows = computed(() => form.lines.filter(rowCounted).length)
const countedQty = computed(() => form.lines.reduce((n, l) => n + (rowCounted(l) ? (hasSegs(l) ? segQty(l) : (+l.qty || 0)) : 0), 0))
const totalSent = computed(() => form.lines.reduce((n, l) => n + (+l.sentQty || 0), 0))
const docSummary = computed(() => [form.warehouse, form.receiver, (form.storeTag || '').trim() || autoTag.value].filter(Boolean).join(' · '))
const receiveDate = computed({
  get: () => (form.receiveAt || '').slice(0, 10),
  set: v => { form.receiveAt = `${v || d.meta.date} ${(form.receiveAt || '').slice(11, 16) || '00:00'}` }
})
const receiveTime = computed({
  get: () => (form.receiveAt || '').slice(11, 16),
  set: v => { form.receiveAt = `${(form.receiveAt || d.meta.now).slice(0, 10)} ${v || '00:00'}` }
})
function openCount (i) {
  countIndex.value = i
  segErr.value = ''
  padScreen.value = 'count'
  const l = form.lines[i]
  /* 老草稿补齐 perBox，表格进来就能直接改每箱数量 */
  if (l) segsOf(l).forEach(s => { if (s.perBox === undefined) s.perBox = perBoxOf(s) })
  /* 进盘点页就展开明细/异常，分段表也在里面默认展示 */
  lineAdvanced[i] = true
  segOpen.value = false
}
function backToDoc () { padScreen.value = 'doc' }
watch(padMode, () => { padScreen.value = 'doc'; countIndex.value = -1; docSheet.value = false; segOpen.value = false })
watch(() => form.lines.length, n => {
  if (countIndex.value >= n) countIndex.value = n - 1
  if (countIndex.value < 0) padScreen.value = 'doc'
})
/* 自动存草稿：改动 500ms 后落盘，返回/刷新都能接着录 */
watch(form, () => {
  draftSavedAt.value = ''
  clearTimeout(draftTimer)
  draftTimer = setTimeout(saveDraft, 500)
}, { deep: true })

/* ---- 商品拍照：可拍多张（实物 / 外箱 / 破损点），支持单张重拍，失败有提示，照片随草稿落盘 ---- */
const photoRef = ref(null)
const photoErr = ref('')
const photoTarget = ref(-1)
const PHOTO_MAX = 6
function addPhoto (l, url) {
  if (!l) return
  if (!Array.isArray(l.photos)) l.photos = []
  if (l.photos.length >= PHOTO_MAX) return ElMessage.warning(`每行最多 ${PHOTO_MAX} 张照片`)
  l.photos.push(url)
  photoErr.value = ''
}
function delPhoto (l, i) {
  l.photos.splice(i, 1)
  photoErr.value = ''
}
function retakePhoto (i) {
  photoTarget.value = i
  photoRef.value && photoRef.value.click()
}
function samplePhoto () {
  const l = activeLine.value
  if (!l) return
  const c = document.createElement('canvas')
  c.width = 480
  c.height = 320
  const g = c.getContext('2d')
  const grd = g.createLinearGradient(0, 0, 480, 320)
  grd.addColorStop(0, '#e9f6f4')
  grd.addColorStop(1, '#cfe7e3')
  g.fillStyle = grd
  g.fillRect(0, 0, 480, 320)
  g.strokeStyle = '#9fc4c0'
  g.lineWidth = 3
  g.strokeRect(16, 16, 448, 288)
  g.textAlign = 'center'
  g.fillStyle = '#0f766e'
  g.font = 'bold 24px "Microsoft YaHei", sans-serif'
  g.fillText(l.rawName || '商品', 240, 150)
  g.fillStyle = '#5b7a77'
  g.font = '15px "Microsoft YaHei", sans-serif'
  g.fillText('现场照片 · 示例', 240, 184)
  addPhoto(l, c.toDataURL('image/jpeg', 0.7))
}
function pickPhoto (e) {
  const f = (e.target.files || [])[0]
  e.target.value = ''
  if (!f || !activeLine.value) return
  const target = activeLine.value
  const slot = photoTarget.value
  photoTarget.value = -1
  const url = URL.createObjectURL(f)
  const img = new Image()
  img.onload = () => {
    try {
      const s = Math.min(1, 720 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * s)
      c.height = Math.round(img.height * s)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      const data = c.toDataURL('image/jpeg', 0.75)
      if (slot >= 0 && slot < (target.photos || []).length) target.photos.splice(slot, 1, data)
      else addPhoto(target, data)
      photoErr.value = ''
    } catch (err) {
      photoErr.value = '照片处理失败，请重拍'
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  img.onerror = () => {
    photoErr.value = '照片读取失败，请重拍'
    URL.revokeObjectURL(url)
  }
  img.src = url
}

/* 收起时提示这一行还填了哪些次要字段 */
function extraHint (l) {
  const s = []
  if (l.sentQty && l.sentQty !== l.qty) s.push('送 ' + l.sentQty + (l.abnormal === '无' ? ' → 缺数' : ''))
  if (l.packing && l.packing !== '纸箱') s.push(l.packing)
  if ((l.pkgCount || 1) > 1 || (l.pkgUnit && l.pkgUnit !== '箱')) s.push((l.pkgCount || 1) + (l.pkgUnit || '箱'))
  if ((l.counted && (l.countSegs || []).length)) s.push('分段 ' + l.countSegs.length + ' 段')
  if ((l.photos || []).length) s.push('照片 ' + l.photos.length + ' 张')
  if (l.packingStatus && l.packingStatus !== '正常') s.push('外包装' + l.packingStatus)
  if (l.abnormal && l.abnormal !== '无') s.push('异常' + l.abnormal)
  return s.join(' · ')
}
/* 手机端每行的「更多明细 / 异常」默认收起，常规收货只看主字段 */
const lineAdvanced = reactive({})
function toggleLineAdvanced (i) { lineAdvanced[i] = !lineAdvanced[i] }
function stepSent (l, delta) {
  l.sentQty = Math.max(0, (+l.sentQty || 0) + delta)
  onSent(l)
}

/* 实收少于送货时自动预选「缺数」；多收不算缺数（可能分批送货），恢复后自动清回「无」 */
watch(
  () => form.lines.map(l => `${l.sentQty}/${l.qty}`).join('|'),
  () => {
    form.lines.forEach(l => {
      const sent = +l.sentQty || 0
      const got = +l.qty || 0
      if ((!l.abnormal || l.abnormal === '无') && sent && got && got < sent) l.abnormal = '缺数'
      else if (l.abnormal === '缺数' && (!sent || got >= sent)) l.abnormal = '无'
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
/* 恢复草稿时保留原来的 LOT，只有全新表单才重新编号 */
if (!restoredDraft) form.lines.forEach(assignLot)
watch(() => (form.receiveAt || '').slice(0, 10), () => {
  initLotSeq()
  form.lines.forEach(assignLot)
})

/* 单位走字典（seed.dicts），PC 和 PAD 共用同一份下拉 */
const UNITS = computed(() => (d.dicts && d.dicts.unit) || ['个', '米', '卷', '千克', '套'])
const PKG_UNITS = computed(() => (d.dicts && d.dicts.pkgUnit) || ['箱', '盒', '袋', '卷'])
const SOURCE_TYPES = ['供应商送货', '客户退货', '其他物料', '待确认']
const isSupplier = computed(() => form.sourceType === '供应商送货')
/* 往来单位 / 对方单号的标签随来源类型变 */
const partyLabel = computed(() => ({
  供应商送货: '供应商', 客户退货: '客户名称', 其他物料: '来料单位', 待确认: '往来单位'
}[form.sourceType] || '供应商'))
const docLabel = '送货单号'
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
  dropSegs(l)
  l.pkgGroups.push({ count: 1, qty: perPackageOf(l) || 0 })
}
/* 直接改实收数量 / 件数时清空分箱明细和分段，避免两边对不上 */
function clearGroups (l) {
  dropSegs(l)
  if (l.pkgGroups && l.pkgGroups.length) l.pkgGroups = []
}
const SITES = computed(() => d.warehouses.filter(w => w.status !== '停用').map(w => w.name))
/* 收货仓库下的库区 / 库位：库位挂在库区下，默认待检区 + 第一个库位，仍可手改 */
const whObj = computed(() => d.warehouses.find(w => w.name === form.warehouse) || null)
const zoneOptions = computed(() => ((whObj.value || {}).zones || []).filter(z => z.status !== '停用'))
const binOptions = computed(() => ((whObj.value || {}).bins || []).filter(b => b.status !== '停用' && b.zoneCode === form.zoneCode))
const zoneName = computed(() => (zoneOptions.value.find(z => z.code === form.zoneCode) || {}).name || '待检区')
function defaultZoneOf (w) {
  const zs = ((w || {}).zones || []).filter(z => z.status !== '停用')
  return (zs.find(z => z.typeCode === 'QC') || zs[0] || {}).code || ''
}
function defaultBinOf (w, zoneCode) {
  const b = ((w || {}).bins || []).find(x => x.status !== '停用' && x.zoneCode === zoneCode)
  return b ? b.code : ''
}
function applyWarehouse (w) {
  if (w) form.warehouse = w.name
  form.zoneCode = defaultZoneOf(w)
  form.binCode = defaultBinOf(w, form.zoneCode)
}
/* 登录人决定默认仓库：仓库员锁定本人仓，其他角色默认东莞仓 */
const loginWarehouseCode = computed(() => {
  const acc = (d.staff || []).find(x => x.name === d.currentUser)
  return (acc && acc.warehouseCode) || ''
})
const warehouseLocked = computed(() => !!loginWarehouseCode.value)
const accountWarehouse = () => d.warehouses.find(w => w.code === loginWarehouseCode.value) ||
  d.warehouses.find(w => w.name === '东莞仓') || d.warehouses[0] || null
/* 收料员 = 所选仓库的仓管，不手选 */
function applyAccount () {
  const w = accountWarehouse()
  form.warehouse = w ? w.name : '东莞仓'
  form.receiver = (w && w.manager) || d.currentUser
  applyWarehouse(w)
}
watch(() => d.currentUser, () => applyAccount())
function onWarehouseChange () {
  applyWarehouse(whObj.value)
  form.receiver = (whObj.value && whObj.value.manager) || d.currentUser
}
function onZoneChange () { form.binCode = defaultBinOf(whObj.value, form.zoneCode) }
/* 初始化：按当前登录人带出仓库 / 库区 / 库位；草稿里已有的不覆盖 */
if (!restoredDraft || !restoredDraft.zoneCode) applyAccount()
const PACK_STATUS = ['正常', '破损', '受潮', '污染', '挤压', '其他']
const PACKINGS = ['纸箱', '纸盒', 'PE袋', '编带卷盘', '吸塑盒']
const ABNORMALS = ['无', '缺数', '破损', '受潮', '污染', '挤压', '其他']

/* ---- 盘点分段：起止箱号 + 每箱数量；本段件数自动算，合计自动累加 ---- */
const segsOf = (l) => (l.countSegs || [])
const segBoxes = (l) => segsOf(l).reduce((n, s) => n + Math.max(0, (+s.to || 0) - (+s.from || 0) + 1), 0)
const segQty = (l) => segsOf(l).reduce((n, s) => n + Math.max(0, +segSubQty(s) || 0), 0)
const hasSegs = (l) => segsOf(l).some(s => (+s.to || 0) >= (+s.from || 0) && segSubQty(s) > 0)
/* 老草稿的段可能只存了 qty，没有 perBox：按箱数反推，保证显示一致 */
const perBoxOf = (s) => {
  if (s.perBox !== undefined && s.perBox !== null) return Math.max(0, +s.perBox || 0)
  const boxes = Math.max(0, (+s.to || 0) - (+s.from || 0) + 1)
  return boxes ? Math.round(((+s.qty || 0) / boxes) * 100) / 100 : 0
}
const segSubQty = (s) => Math.max(0, (+s.to || 0) - (+s.from || 0) + 1) * perBoxOf(s)
/* 实际收货数量：有分段就取分段合计，否则取实收 qty */
const lineReceivedQty = (l) => (l ? (hasSegs(l) ? segQty(l) : (+l.qty || 0)) : 0)
function syncSeg (l, s) {
  s.perBox = perBoxOf(s)
  s.qty = segSubQty(s)
  l.qty = segQty(l)
  segErr.value = ''
}
const diffOf = (l) => (+l.qty || 0) - (+l.sentQty || 0)
/* 当前行已盘数量：分段优先；「一键全收」没有分段时直接读 qty */
const currentCountedQty = computed(() => {
  const l = activeLine.value
  if (!l) return 0
  return hasSegs(l) ? segQty(l) : (l.counted ? (+l.qty || 0) : 0)
})
const liveDiff = computed(() => (activeLine.value ? currentCountedQty.value - (+activeLine.value.sentQty || 0) : 0))
const photoCount = computed(() => form.lines.reduce((n, l) => n + (l.photos || []).length, 0))
function lineStatus (l) {
  if (!l.counted && !hasSegs(l)) return { cls: 'none', text: '未盘' }
  const diff = (hasSegs(l) ? segQty(l) : (+l.qty || 0)) - (+l.sentQty || 0)
  if (!diff) return { cls: 'ok', text: '已盘 ' + (hasSegs(l) ? segQty(l) : (+l.qty || 0)) }
  return { cls: diff < 0 ? 'short' : 'over', text: '差异 ' + (diff > 0 ? '+' : '') + diff }
}
/* 新段：起箱号接着上一段，默认 100 箱一段；每箱数量先按包装换算预填，现场再改 */
function addSeg (l) {
  if (!l.countSegs) l.countSegs = []
  const last = l.countSegs[l.countSegs.length - 1]
  const from = last ? Math.max(1, (+last.to || 0) + 1) : 1
  const to = from + 99
  const per = +l.perPackage || 0
  l.countSegs.push({ from, to, perBox: per, qty: (to - from + 1) * per })
}
function removeSeg (l, i) { l.countSegs.splice(i, 1) }
function dropSegs (l) { l.countSegs = []; l.counted = false }
/* 清空分段后回到「按单收」：数量先按送货数，状态回到未盘 */
function clearCount (l) { dropSegs(l); l.qty = +l.sentQty || 0 }
/* 保存盘点：按每箱数量反算本段件数，过滤无效段、拦重叠，合计自动累加 */
function saveCount () {
  const l = activeLine.value
  if (!l) return
  const raw = segsOf(l)
  if (raw.some(s => (+s.from || 0) > 0 && (+s.to || 0) > 0 && (+s.to || 0) < (+s.from || 0))) {
    segErr.value = '止箱号不能小于起箱号'
    return
  }
  const segs = raw
    .map(s => {
      const from = Math.max(1, +s.from || 1)
      const to = Math.max(1, +s.to || 1)
      const perBox = perBoxOf(s)
      return { from, to, perBox, qty: (to - from + 1) * perBox }
    })
    .filter(s => s.qty > 0)
    .sort((a, b) => a.from - b.from)
  for (let i = 1; i < segs.length; i++) {
    if (segs[i].from <= segs[i - 1].to) {
      segErr.value = `第 ${i + 1} 段与上一段箱号重叠`
      return
    }
  }
  segErr.value = ''
  if (segs.length) {
    l.countSegs = segs
    l.counted = true
    l.qty = segQty(l)
    l.pkgCount = segBoxes(l)
  } else {
    /* 常规场景：没有分段就按送货数接收，不能因为只拍了照片就把行退回未盘 */
    l.countSegs = []
    l.qty = +l.sentQty || 0
    l.counted = true
    ElMessage.success('已按送货数接收')
  }
  backToDoc()
}
function onSent (l) { if (!l.counted) l.qty = +l.sentQty || 0 }

/* 异常行数：有异常说明的行会进异常区，生成收货异常单 */
const abnormalCount = computed(() => form.lines.filter(l => l.abnormal && l.abnormal !== '无').length)
/* PC 分箱明细：按 LOT 在本行下方展开，不弹窗 */
const groupOpen = reactive({})
const toggleGroups = (l) => { groupOpen[l.lot] = !groupOpen[l.lot] }

/* 底部汇总条：行数 / 件数 / 异常行 */
const totalQty = computed(() => form.lines.reduce((n, l) => n + (+l.qty || 0), 0))
/* 提交中锁定按钮，防重复提交 */
const submitting = ref(false)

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
  storeArea: zoneName.value,
  storeBin: form.binCode,
  storeTag: (form.storeTag || '').trim() || autoTag.value,
  supplierText: form.sourceName || '—',
  supplierCode: null,
  supplierNoteNo: form.sourceDocNo,
  sourceType: form.sourceType,
  sourceName: form.sourceName,
  photoAt: form.photos.note,
  photos: { ...form.photos },
  lines: form.lines.map((l, i) => ({
    ...l, ln: i + 1, amount: (l.sentQty || 0) * (l.price || 0)
  }))
}))

function addLine () {
  const l = makeLine()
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
/* 演示：纸单上能读到的每箱装数，识别后直接换算箱数，盘点时可按箱分段 */
const BOX_SPEC = { 'RHT-634-3325-03': 5, 'RHT-634-3538-T-3PE': 6, 'RHT-634-3539-L-4PE': 4, 'XH-254-T': 5, 'GX16-4P': 5 }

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
      const per = BOX_SPEC[l.productCode] || 0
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
        pkgCount: per ? Math.max(1, Math.ceil(q / per)) : 1,
        perPackage: per || q,
        packingStatus: '正常',
        abnormal: '无',
        abnormalDesc: '',
        pkgGroups: [],
        countSegs: [],
        counted: false,
        photos: []
      }
    })
  return new Promise(resolve => {
    setTimeout(() => resolve({
      supplierText: sup.short || sup.name,
      supplierNoteNo: 'DS-2026120907',
      poNo: po ? po.no : '',
      lines
    }), 1400)
  })
}

async function shootAndParse () {
  if (parsing.value) return
  parsing.value = true
  photoErr.value = ''
  try {
    const data = await parseDeliveryPhoto()
    form.sourceType = '供应商送货'
    form.sourceName = data.supplierText
    form.sourceDocNo = data.supplierNoteNo
    form.photos.note = d.meta.now
    form.lines = data.lines.map(l => ({ ...l }))
    form.lines.forEach(assignLot)
    padScreen.value = 'doc'
    countIndex.value = -1
    segOpen.value = false
    const total = data.lines.reduce((n, l) => n + l.qty, 0)
    ElMessage.success(`已识别：${data.lines.length} 行 / ${total} 件，请逐行盘点`)
  } catch (e) {
    photoErr.value = '识别失败，请重拍送货单'
    ElMessage.error('识别失败，请重拍')
  } finally {
    parsing.value = false
  }
}

/* 演示：大批量到货（1000 件 / 200 箱），走专用采购单 PO2612090008，避免和已有到货撞单 */
function loadBulkDemo () {
  const p = d.productsByCode['GX16-4P'] || {}
  const po = d.purchaseOrders.find(x => x.no === 'PO2612090008')
  const price = po && po.lines[0] ? po.lines[0].price : 0
  form.sourceType = '供应商送货'
  form.sourceName = 'Elecbee'
  form.sourceDocNo = 'EB-2026120921'
  form.receiveAt = d.meta.now
  form.photos.note = d.meta.now
  form.lines = [{
    rawName: p.name || 'GX16-4P 圆形航空插头',
    spec: 'GX16-4P',
    desc: '',
    brand: p.brand || 'Elecbee',
    sentQty: 1000,
    qty: 1000,
    unit: p.unit || '个',
    price,
    taxRate: 13,
    packing: '纸箱',
    pkgUnit: '箱',
    pkgCount: 200,
    perPackage: 5,
    packingStatus: '正常',
    abnormal: '无',
    abnormalDesc: '',
    pkgGroups: [],
    countSegs: [],
    counted: false,
    photos: []
  }]
  form.lines.forEach(assignLot)
  padScreen.value = 'doc'
  countIndex.value = -1
  segOpen.value = false
  ElMessage.success('已载入大批量示例：1000 件 / 200 箱')
}

function validateForm () {
  showErr.value = true
  if (isSupplier.value && !(form.sourceName || '').trim()) {
    ElMessage.warning('请填写送货单上的供应商名称')
    return false
  }
  const bad = form.lines.findIndex(l => !l.rawName || !l.qty)
  if (bad >= 0) {
    ElMessage.warning(`第 ${bad + 1} 行：品名和数量必填`)
    return false
  }
  const badBoxes = form.lines.findIndex(l => hasSegs(l) && segBoxes(l) !== (+l.pkgCount || 0))
  if (badBoxes >= 0) {
    const l = form.lines[badBoxes]
    ElMessage.warning(`第 ${badBoxes + 1} 行：实收件数 ${l.pkgCount} 与分段箱数 ${segBoxes(l)} 不一致`)
    return false
  }
  const badAbn = form.lines.findIndex(l => l.abnormal === '其他' && !(l.abnormalDesc || '').trim())
  if (badAbn >= 0) {
    ElMessage.warning(`第 ${badAbn + 1} 行：异常说明选了「其他」，请填写异常描述`)
    return false
  }
  return true
}

/* 手机端提交前先过汇总页；未盘行二次确认后按送货数接收 */
async function goSummary () {
  if (submitting.value) return
  if (!validateForm()) return
  const left = form.lines.length - countedRows.value
  if (left > 0) {
    try {
      await ElMessageBox.confirm(
        `还有 ${left} 行未盘点，提交时将按送货数接收。要继续吗？`,
        '还有未盘点行',
        { confirmButtonText: '继续汇总', cancelButtonText: '返回盘点', type: 'warning' }
      )
    } catch (e) { return }
  }
  padScreen.value = 'summary'
}

/* PC 端提交前汇总：复用同一套校验，未盘行同样二次确认 */
async function goPcSummary () {
  if (submitting.value) return
  if (!validateForm()) return
  const left = form.lines.length - countedRows.value
  if (left > 0) {
    try {
      await ElMessageBox.confirm(
        `还有 ${left} 行未盘点，提交时将按送货数接收。要继续吗？`,
        '还有未盘点行',
        { confirmButtonText: '继续汇总', cancelButtonText: '返回修改', type: 'warning' }
      )
    } catch (e) { return }
  }
  pcSummaryOpen.value = true
}
function confirmPcSubmit () {
  pcSummaryOpen.value = false
  submit()
}

function submit () {
  if (submitting.value) return
  if (!validateForm()) {
    if (padScreen.value === 'summary') padScreen.value = 'doc'
    return
  }
  /* 送货数量没填就按实收数量算（纸单上通常一致）；没保存的分段只是草稿，不入库 */
  /* 有有效分段的行按分段合计收，段明细一并入库（不依赖是否点过「保存盘点」） */
  const lines = form.lines.map(l => {
    const segs = (l.countSegs || [])
      .filter(s => (+s.to || 0) >= (+s.from || 0) && segSubQty(s) > 0)
      .map(s => ({ from: Math.max(1, +s.from || 1), to: Math.max(1, +s.to || 1), perBox: perBoxOf(s), qty: segSubQty(s) }))
    if (!segs.length) return { ...l, sentQty: l.sentQty || l.qty, countSegs: [] }
    return {
      ...l,
      sentQty: l.sentQty || l.qty,
      counted: true,
      countSegs: segs,
      qty: segs.reduce((n, s) => n + s.qty, 0),
      pkgCount: segs.reduce((n, s) => n + Math.max(0, s.to - s.from + 1), 0)
    }
  })
  submitting.value = true
  const { delivery } = d.registerArrival({ ...form, lines })
  clearDraft()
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
  clearDraft()
  Object.keys(lineAdvanced).forEach(k => delete lineAdvanced[k])
  Object.keys(pcSegOpen).forEach(k => delete pcSegOpen[k])
  form.lines = [makeLine()]
  padScreen.value = 'doc'
  countIndex.value = -1
  segOpen.value = false
  pcSummaryOpen.value = false
  photoErr.value = ''
  /* 库区 / 库位回到当前登录人仓库的默认值 */
  applyAccount()
  initLotSeq()
  form.lines.forEach(assignLot)
}

/* 包装换算：实收数量 ÷ 件数 */
function perPackageOf (l) {
  const n = Number(l.pkgCount) || 0
  return n ? Math.round((Number(l.qty) || 0) / n) : 0
}
/* 价格口径：登记阶段仓库不填价，单价 / 税率由采购匹配订单时带回（见 demo.js matchLineSplit） */

/* 手机键盘弹起时，把当前输入框顶回可视区，避免被底部操作条遮住 */
function keepFocusVisible (e) {
  const el = e.target
  if (!el || !el.matches || !el.matches('.m-scroll input, .m-scroll select, .m-scroll textarea')) return
  const box = el.closest('.m-scroll')
  if (!box) return
  setTimeout(() => {
    const er = el.getBoundingClientRect()
    const br = box.getBoundingClientRect()
    const bottom = br.bottom - 10
    const top = br.top + 10
    if (er.bottom > bottom) box.scrollTop += er.bottom - bottom
    else if (er.top < top) box.scrollTop -= top - er.top
  }, 80)
}
onMounted(() => document.addEventListener('focusin', keepFocusVisible))
onBeforeUnmount(() => {
  document.removeEventListener('focusin', keepFocusVisible)
  clearTimeout(draftTimer)
})
</script>

<template>
  <div class="page-head">
    <h2>到货登记</h2>
    <span class="desc">仓库只照抄纸单，不判断料号 —— 匹配是采购的事</span>
    <span class="spacer" />
    <el-button size="small" @click="router.push('/warehouse/arrival')">← 登记列表</el-button>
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
                <el-select v-model="form.warehouse" style="width:100%" :disabled="warehouseLocked" @change="onWarehouseChange">
                  <el-option v-for="w in SITES" :key="w" :label="w" :value="w" />
                </el-select>
                <div v-if="warehouseLocked" class="tiny muted2" style="line-height:1.5;margin-top:2px">收货仓库随登录人锁定</div>
              </el-form-item>
              <el-form-item label="库区">
                <el-select v-model="form.zoneCode" style="width:100%" @change="onZoneChange">
                  <el-option v-for="z in zoneOptions" :key="z.code" :label="z.name" :value="z.code" />
                </el-select>
              </el-form-item>
              <el-form-item label="库位">
                <el-select v-model="form.binCode" style="width:100%" placeholder="选择库位" filterable>
                  <el-option v-for="b in binOptions" :key="b.code" :label="`${b.code} · ${b.name}`" :value="b.code" />
                </el-select>
              </el-form-item>
              <el-form-item label="收料员">
                <div class="row-flex" style="width:100%">
                  <span class="small">{{ form.receiver }}</span>
                  <span class="tiny muted2">（随登录人带出）</span>
                </div>
              </el-form-item>
              <el-form-item label="外包装情况">
                <el-select v-model="form.packingStatus" style="width:100%">
                  <el-option v-for="p in PACK_STATUS" :key="p" :label="p" :value="p" />
                </el-select>
              </el-form-item>
              <el-form-item label="存放标识">
                <div class="row-flex" style="gap:6px;width:100%">
                  <el-input v-model="form.storeTag" :placeholder="autoTag + '（自动）'" style="flex:1" />
                  <el-button link type="primary" @click="form.storeTag = ''">自动</el-button>
                </div>
                <div v-if="abnormalCount" class="tiny warn-txt" style="line-height:1.5;margin-top:2px">
                  异常 {{ abnormalCount }} 行 → 异常区，提交后生成收货异常单
                </div>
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
                <span class="pc-tag">送货单数量</span>
                <el-input-number v-model="l.sentQty" size="small" :min="0" :controls="false" class="pc-qty" />
                <span class="pc-tag">实际收货数量</span>
                <el-input-number :model-value="lineReceivedQty(l)" size="small" :controls="false" class="pc-qty" disabled />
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
                <button class="pc-group-btn" :class="{ on: hasSegs(l) }" @click.prevent="togglePcSegs(l)">
                  {{ hasSegs(l) ? `分段 ${l.countSegs.length} 段 · ${segQty(l)}${l.unit || '个'}` : '分段清点' }}
                </button>
                <el-button link type="danger" size="small" class="pl-del" @click="delLine(i)">
                  <el-icon><Delete /></el-icon>
                </el-button>
              </div>
              <div v-if="hasSegs(l) && segBoxes(l) !== (+l.pkgCount || 0)" class="tiny warn-txt" style="padding:2px 4px">
                实收件数 {{ l.pkgCount }} 与分段箱数 {{ segBoxes(l) }} 不一致
              </div>
              <div v-if="pcSegOpen[l.lot]" class="pc-segs-edit">
                <div class="pc-segs-head">
                  <span class="tiny muted2">起箱号 / 止箱号 / 每箱数量 / 本段件数</span>
                  <span style="flex:1" />
                  <button class="pl-link" @click.prevent="addSeg(l)">＋ 添加一段</button>
                  <button v-if="(l.countSegs || []).length" class="pl-link" @click.prevent="clearCount(l)">清空</button>
                  <button class="pl-link" @click.prevent="pcSegOpen[l.lot] = false">收起</button>
                </div>
                <div v-if="(l.countSegs || []).length" class="pc-segs-grid">
                  <div v-for="(s, si) in l.countSegs" :key="si" class="pc-segs-row">
                    <el-input-number v-model="s.from" size="small" :min="1" :controls="false" @change="syncSeg(l, s)" />
                    <el-input-number v-model="s.to" size="small" :min="1" :controls="false" @change="syncSeg(l, s)" />
                    <el-input-number v-model="s.perBox" size="small" :min="0" :controls="false" @change="syncSeg(l, s)" />
                    <span class="pc-segs-sub">{{ segSubQty(s) }}</span>
                    <button class="pl-link" @click.prevent="removeSeg(l, si)">删除</button>
                  </div>
                </div>
                <div v-else class="tiny muted2" style="padding:6px 4px">还没有分段，点「＋ 添加一段」按箱号区间清点。</div>
                <div class="tiny muted2" style="padding:2px 4px">本段件数 =（止箱号 − 起箱号 + 1）× 每箱数量，各段相加 = 实际收货数量；实收件数必须等于分段箱数。</div>
                <div v-if="segErr" class="tiny warn-txt" style="padding:2px 4px">{{ segErr }}</div>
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
            <el-button size="small" type="primary" :loading="submitting" :disabled="!d.can('arrival.create')" @click="goPcSummary">
              <el-icon><Van /></el-icon> 提交到货登记
            </el-button>
          </div>
          <div v-if="!d.can('arrival.create')" class="tiny warn-txt" style="margin-top:6px">
            当前角色「{{ d.role === 'purchase' ? '采购员' : d.role }}」无登记权限 —— 切到「仓库员」再试。
          </div>
        </div>
      </div>
  </div>

  <!-- PAD 现场：屏A 送货单 / 屏B 商品盘点 -->
  <div v-else class="arrival-stage">
    <PhoneShell label="现场作业 · 收货">
      <div class="m-page">
        <!-- 屏 A：送货单 -->
        <template v-if="padScreen === 'doc'">
          <div class="m-nav">
            <div class="m-nav-t left">
              <b>到货登记</b>
              <span>{{ preview.no }}</span>
            </div>
            <span class="m-prog2">已盘 {{ countedRows }}/{{ form.lines.length }}<i v-if="draftSavedAt"> · 草稿 {{ draftSavedAt }}</i></span>
          </div>

          <div class="m-scroll">
            <div class="m-shotcard" :class="{ done: !!form.photos.note }">
              <button class="m-shot-main" :disabled="parsing" @click="shootAndParse">
                <span class="m-shot-ico">{{ parsing ? '…' : form.photos.note ? '✓' : '📷' }}</span>
                <span class="m-shot-t">{{ parsing ? '识别中…' : form.photos.note ? '已识别送货单' : '拍照识别送货单' }}</span>
                <span class="m-shot-s">{{ form.photos.note ? (form.sourceDocNo || preview.no) : '自动带出供应商 / 单号 / 品名数量' }}</span>
                <span v-if="form.photos.note && !parsing" class="m-shot-act">重拍</span>
              </button>
              <button class="m-demo-link" :disabled="parsing" @click="loadBulkDemo">演示：大批量到货（1000 件 / 200 箱）</button>
              <div v-if="photoErr" class="m-alert">{{ photoErr }}</div>
            </div>

            <button class="m-docrow" @click="docSheet = true">
              <span class="m-docrow-i">单</span>
              <span class="m-docrow-b">
                <b>{{ form.sourceName || '未填供应商' }}</b>
                <small>{{ docSummary }}</small>
              </span>
              <span class="m-docrow-more">展开 ›</span>
            </button>
            <div v-if="showErr && isSupplier && !(form.sourceName || '').trim()" class="m-alert">请先填写送货单上的供应商名称</div>

            <div class="m-sec-t"><b>送货商品</b><span>{{ form.lines.length }} 行</span></div>
            <div v-for="(l, i) in form.lines" :key="i" class="m-item">
              <div class="m-item-h">
                <span class="m-no">{{ i + 1 }}</span>
                <b>商品 {{ i + 1 }}</b>
                <span class="m-chip" :class="lineStatus(l).cls">{{ lineStatus(l).text }}</span>
                <button class="m-x" @click="delLine(i)">✕</button>
              </div>
              <label class="m-field">
                <span>品名（照抄送货单）</span>
                <input v-model="l.rawName" class="m-in" :class="{ bad: showErr && !l.rawName }" placeholder="供应商写的商品名称" />
              </label>
              <div class="m-row">
                <label class="m-field">
                  <span>料号</span>
                  <input v-model="l.spec" class="m-in" placeholder="纸单上的料号（选填）" />
                </label>
                <label class="m-field w-sent">
                  <span>实际收货数量</span>
                  <div class="m-qty">
                    <input :value="lineReceivedQty(l)" class="m-in" disabled />
                    <select v-model="l.unit" class="m-unit" :aria-label="`第 ${i + 1} 行单位`">
                      <option v-for="u in UNITS" :key="u" :value="u">{{ u }}</option>
                      <option v-if="l.unit && !UNITS.includes(l.unit)" :value="l.unit">{{ l.unit }}</option>
                    </select>
                  </div>
                </label>
              </div>
              <button class="m-countbtn" :class="{ done: l.counted }" @click="openCount(i)">
                <span>{{ l.counted ? '已盘 ' + l.qty + ' ' + (l.unit || '个') : '未盘 · 按单收 ' + (+l.sentQty || 0) + ' ' + (l.unit || '个') }}</span>
                <b>{{ l.counted ? '继续盘点 ›' : '去盘点 ›' }}</b>
              </button>
              <div class="m-qtyview">
                <span>送货单数量 <b>{{ l.sentQty || 0 }} {{ l.unit || '个' }}</b></span>
                <span>实时数量 <b>{{ l.counted ? (l.qty || 0) : 0 }} {{ l.unit || '个' }}</b></span>
              </div>
            </div>
            <div v-if="showErr && form.lines.some(l => !l.rawName)" class="m-alert">每行都要填品名</div>

            <button class="m-addline" @click="addLine">＋ 加一行商品</button>
            <div v-if="!d.can('arrival.create')" class="m-alert">当前角色无登记权限 —— 切到「仓库员」再试</div>
            <div class="m-tip">未盘的行按送货数收；少收会自动标「缺数」并生成收货异常。改动会自动存草稿。</div>
            <div v-if="draftError" class="m-alert">{{ draftError }}</div>
          </div>

          <div class="m-foot2">
            <span class="m-foot-info">送 {{ totalSent }} · 已盘 {{ countedQty }} · {{ form.lines.length }} 行</span>
            <button class="m-btn primary" :disabled="!d.can('arrival.create') || submitting" @click="goSummary">
              {{ submitting ? '处理中…' : '下一步：汇总 ›' }}
            </button>
          </div>

          <!-- 单据信息：折叠摘要点开是底部抽屉，不占手机首屏 -->
          <div v-if="docSheet" class="m-mask" @click.self="docSheet = false">
            <div class="m-sheet">
              <div class="m-sheet-h">
                <b>单据信息</b>
                <button class="m-sheet-x" @click="docSheet = false">✕</button>
              </div>
              <div class="m-sheet-b">
                <div class="m-field">
                  <span>来源类型</span>
                  <div class="m-opts">
                    <button v-for="t in SOURCE_TYPES" :key="t" :class="{ on: form.sourceType === t }" @click="form.sourceType = t">{{ t }}</button>
                  </div>
                </div>
                <label class="m-field">
                  <span>{{ partyLabel }}</span>
                  <input v-model="form.sourceName" class="m-in" list="arrival-suppliers" :placeholder="'照抄纸单上的' + partyLabel" />
                  <datalist id="arrival-suppliers">
                    <option v-for="s in d.suppliers" :key="s.code" :value="s.name" />
                  </datalist>
                </label>
                <label class="m-field">
                  <span>{{ docLabel }}（选填）</span>
                  <input v-model="form.sourceDocNo" class="m-in" placeholder="纸质单编号" />
                </label>
                <div class="m-row">
                  <label class="m-field">
                    <span>送货单日期</span>
                    <input v-model="form.noteDate" type="date" class="m-in" />
                  </label>
                  <label class="m-field">
                    <span>收货时间</span>
                    <div class="m-duo">
                      <input v-model="receiveDate" type="date" class="m-in" />
                      <input v-model="receiveTime" type="time" class="m-in" />
                    </div>
                  </label>
                </div>
                <div class="m-row">
                  <label class="m-field">
                    <span>收货仓库</span>
                    <select v-model="form.warehouse" class="m-in" :disabled="warehouseLocked" @change="onWarehouseChange">
                      <option v-for="w in SITES" :key="w" :value="w">{{ w }}</option>
                    </select>
                  </label>
                  <label class="m-field">
                    <span>收料员</span>
                    <input :value="form.receiver" class="m-in" disabled />
                  </label>
                </div>
                <div class="m-row">
                  <label class="m-field">
                    <span>库区</span>
                    <select v-model="form.zoneCode" class="m-in" @change="onZoneChange">
                      <option v-for="z in zoneOptions" :key="z.code" :value="z.code">{{ z.name }}</option>
                    </select>
                  </label>
                  <label class="m-field">
                    <span>库位</span>
                    <select v-model="form.binCode" class="m-in">
                      <option v-for="b in binOptions" :key="b.code" :value="b.code">{{ b.code }} · {{ b.name }}</option>
                    </select>
                  </label>
                </div>
                <div class="m-row">
                  <label class="m-field">
                    <span>外包装情况</span>
                    <select v-model="form.packingStatus" class="m-in">
                      <option v-for="p in PACK_STATUS" :key="p" :value="p">{{ p }}</option>
                    </select>
                  </label>
                  <div class="m-field">
                    <span>存放标识</span>
                    <div class="m-duo">
                      <input v-model="form.storeTag" class="m-in" :placeholder="autoTag + '（自动）'" />
                      <button class="m-mini" @click.prevent="form.storeTag = ''">自动</button>
                    </div>
                  </div>
                </div>
                <label class="m-field">
                  <span>收货单号（自动生成）</span>
                  <input :value="preview.no" class="m-in" disabled />
                </label>
                <div v-if="abnormalCount" class="m-alert">异常 {{ abnormalCount }} 行 → 提交后生成收货异常单</div>
              </div>
              <div class="m-sheet-f">
                <button class="m-btn primary wide" @click="docSheet = false">完成</button>
              </div>
            </div>
          </div>
        </template>

        <!-- 屏 C：提交前汇总 -->
        <template v-else-if="padScreen === 'summary'">
          <div class="m-nav">
            <button class="m-back" @click="backToDoc">‹ 修改</button>
            <div class="m-nav-t">
              <b>提交前汇总</b>
              <span>{{ preview.no }}</span>
            </div>
            <span class="m-chip" :class="abnormalCount ? 'short' : 'ok'">{{ abnormalCount ? '异常 ' + abnormalCount + ' 行' : '无异常' }}</span>
          </div>

          <div class="m-scroll">
            <div v-if="countedRows < form.lines.length" class="m-sum-warn">
              还有 {{ form.lines.length - countedRows }} 行未盘，提交时将按送货数接收。
            </div>
            <div class="m-sum-hero">
              <b>{{ totalSent }} {{ (form.lines[0] && form.lines[0].unit) || '个' }}</b>
              <span>送货总数 · 实收 {{ totalQty }}</span>
            </div>
            <div class="m-sum-tiles">
              <div><span>明细</span><b>{{ form.lines.length }} 行</b></div>
              <div><span>已盘</span><b>{{ countedRows }} 行</b></div>
              <div><span>照片</span><b>{{ photoCount }} 张</b></div>
              <div><span>异常</span><b :class="abnormalCount ? 'ng-txt' : ''">{{ abnormalCount }} 行</b></div>
            </div>

            <div class="m-sum-card">
              <div class="m-sum-t">收货信息</div>
              <div class="m-sum-kv"><span>供应商</span><b>{{ form.sourceName || '—' }}</b></div>
              <div class="m-sum-kv"><span>仓库 / 标识</span><b>{{ docSummary }}</b></div>
              <div class="m-sum-kv"><span>送货单号</span><b>{{ form.sourceDocNo || '—' }}</b></div>
            </div>

            <div class="m-sum-card">
              <div class="m-sum-t">逐行确认</div>
              <div v-for="(l, i) in form.lines" :key="i" class="m-sum-line">
                <span class="m-no">{{ i + 1 }}</span>
                <div class="m-sum-line-b">
                  <b>{{ l.rawName || '未填品名' }}</b>
                  <small>{{ l.spec || '无料号' }} · 送货单数量 {{ l.sentQty }} / 实时数量 {{ l.qty }} {{ l.unit }}</small>
                </div>
                <span class="m-chip" :class="lineStatus(l).cls">{{ l.counted ? lineStatus(l).text : '未盘 · 按单收' }}</span>
              </div>
            </div>
            <div v-if="draftError" class="m-alert">{{ draftError }}</div>
            <div class="m-tip">确认后登记收货单；供应商送货会进入待匹配池。</div>
          </div>

          <div class="m-foot2">
            <button class="m-btn ghost" @click="backToDoc">返回修改</button>
            <button class="m-btn primary" :disabled="!d.can('arrival.create') || submitting" @click="submit">
              {{ submitting ? '提交中…' : '确认提交' }}
            </button>
          </div>
        </template>

        <!-- 屏 B：商品盘点 -->
        <template v-else-if="activeLine">
          <div class="m-nav">
            <button class="m-back" @click="backToDoc">‹ 送货单</button>
            <div class="m-nav-t">
              <b>商品盘点</b>
              <span>第 {{ countIndex + 1 }} / {{ form.lines.length }} 行</span>
            </div>
            <span class="m-chip" :class="lineStatus(activeLine).cls">{{ lineStatus(activeLine).text }}</span>
          </div>

          <div class="m-scroll">
            <div class="m-hero">
              <div class="m-hero-b">
                <b>{{ activeLine.rawName || '未填品名' }}</b>
                <span class="m-hero-code">{{ activeLine.spec || '未填料号' }}</span>
                <span class="m-hero-pkg">包装 {{ activeLine.pkgCount || 1 }}{{ pkgUnitOf(activeLine) }} · 每{{ pkgUnitOf(activeLine) }} {{ activeLine.perPackage || perPackageOf(activeLine) || '—' }} {{ activeLine.unit || '个' }}</span>
              </div>
            </div>

            <div class="m-advcard">
              <button class="m-adv-btn" :aria-expanded="!!lineAdvanced[countIndex]" @click="toggleLineAdvanced(countIndex)">
                <span>更多明细 / 异常</span>
                <b>{{ lineAdvanced[countIndex] ? '收起' : (extraHint(activeLine) || '展开') }}</b>
              </button>
              <div v-if="lineAdvanced[countIndex]" class="m-adv">
                <div class="m-row">
                  <label class="m-field">
                    <span>送货单数量</span>
                    <input v-model.number="activeLine.sentQty" type="number" inputmode="numeric" enterkeyhint="done" min="0" class="m-in" @change="onSent(activeLine)" />
                  </label>
                  <label class="m-field">
                    <span>实时数量（实收）</span>
                    <input :value="lineReceivedQty(activeLine)" class="m-in q" disabled />
                  </label>
                </div>
                <label class="m-field">
                  <span>包装方式</span>
                  <select v-model="activeLine.packing" class="m-in" @change="onPacking(activeLine)">
                    <option v-for="p in PACKINGS" :key="p" :value="p">{{ p }}</option>
                  </select>
                </label>
                <div class="m-row">
                  <label class="m-field">
                    <span>实收件数（{{ pkgUnitOf(activeLine) }}）</span>
                    <input v-model.number="activeLine.pkgCount" type="number" inputmode="numeric" enterkeyhint="done" min="1" class="m-in" @change="clearGroups(activeLine)" />
                  </label>
                  <label class="m-field">
                    <span>包装单位</span>
                    <select v-model="activeLine.pkgUnit" class="m-in">
                      <option v-for="u in PKG_UNITS" :key="u" :value="u">{{ u }}</option>
                    </select>
                  </label>
                </div>
                <div v-if="hasSegs(activeLine) && segBoxes(activeLine) !== (+activeLine.pkgCount || 0)" class="m-alert">
                  实收件数 {{ activeLine.pkgCount }} 与分段箱数 {{ segBoxes(activeLine) }} 不一致，提交前请改成相同
                </div>
                <div class="m-segblock">
                  <div class="m-sec-t">
                    <b>分段清点</b><span>填起止箱号 + 每箱数量</span>
                    <button v-if="(activeLine.countSegs || []).length" class="m-link" @click="clearCount(activeLine)">清空</button>
                  </div>
                  <div v-if="(activeLine.countSegs || []).length" class="m-seg-tb">
                    <div class="m-seg-th">
                      <span>起箱号</span><span>止箱号</span><span>每箱数量</span><span>本段件数</span><i />
                    </div>
                    <div v-for="(s, si) in activeLine.countSegs" :key="si" class="m-seg-tr">
                      <input v-model.number="s.from" type="number" inputmode="numeric" enterkeyhint="next" min="1" class="m-in" :aria-label="`第 ${si + 1} 段起箱号`" @change="syncSeg(activeLine, s)" />
                      <input v-model.number="s.to" type="number" inputmode="numeric" enterkeyhint="next" min="1" class="m-in" :aria-label="`第 ${si + 1} 段止箱号`" @change="syncSeg(activeLine, s)" />
                      <input v-model.number="s.perBox" type="number" inputmode="numeric" enterkeyhint="done" min="0" class="m-in q" :aria-label="`第 ${si + 1} 段每箱数量`" @change="syncSeg(activeLine, s)" />
                      <span class="m-seg-sub">{{ segSubQty(s) }}</span>
                      <button class="m-x" :aria-label="`删除第 ${si + 1} 段`" @click="removeSeg(activeLine, si)">✕</button>
                    </div>
                  </div>
                  <div v-else class="m-seg-empty">还没分段。点「添加一段」按箱号区间清点。</div>
                  <div v-if="segErr" class="m-alert">{{ segErr }}</div>
                  <button class="m-addseg" @click="addSeg(activeLine)">＋ 添加一段</button>
                  <div class="m-tip" style="padding:8px 0 0">本段件数 =（止箱号 − 起箱号 + 1）× 每箱数量，各段加总就是合计收货数量。</div>
                </div>
                <div class="m-row">
                  <label class="m-field">
                    <span>外包装情况</span>
                    <select v-model="activeLine.packingStatus" class="m-in">
                      <option v-for="p in PACK_STATUS" :key="p" :value="p">{{ p }}</option>
                    </select>
                  </label>
                  <label class="m-field">
                    <span>异常说明</span>
                    <select v-model="activeLine.abnormal" class="m-in">
                      <option v-for="a in ABNORMALS" :key="a" :value="a">{{ a }}</option>
                    </select>
                  </label>
                </div>
                <label v-if="activeLine.abnormal !== '无'" class="m-field">
                  <span>异常描述{{ activeLine.abnormal === '其他' ? '（必填）' : '（选填）' }}</span>
                  <input v-model="activeLine.abnormalDesc" class="m-in" :class="{ bad: showErr && activeLine.abnormal === '其他' && !activeLine.abnormalDesc }" placeholder="写清楚破损 / 缺数情况" />
                </label>
                <div class="m-adv-lot">批次 LOT {{ activeLine.lot }}</div>
              </div>
            </div>

            <div class="m-photocard">
              <div class="m-sec-t">
                <b>现场照片</b>
                <span>已拍 {{ (activeLine.photos || []).length }}/{{ PHOTO_MAX }} · 建议至少 1 张</span>
                <button v-if="(activeLine.photos || []).length" class="m-link" @click="activeLine.photos = []">清空</button>
              </div>
              <div class="m-photos">
                <div v-for="(p, i) in activeLine.photos" :key="i" class="m-photo">
                  <img :src="p" alt="现场照片" />
                  <button class="m-photo-re" :aria-label="`重拍第 ${i + 1} 张照片`" @click="retakePhoto(i)">重拍</button>
                  <button class="m-photo-x" :aria-label="`删除第 ${i + 1} 张照片`" @click="delPhoto(activeLine, i)">×</button>
                </div>
                <button v-if="(activeLine.photos || []).length < PHOTO_MAX" class="m-photo-add" @click="photoTarget = -1; photoRef.click()">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6">
                    <path d="M3 8.5h3l1.5-2h9L18 8.5h3v10H3z" stroke-linejoin="round" />
                    <circle cx="12" cy="13" r="3.2" />
                  </svg>
                  <span>拍照</span>
                </button>
              </div>
              <div v-if="photoErr" class="m-alert">{{ photoErr }}</div>
              <div v-if="(activeLine.photos || []).length < PHOTO_MAX" class="m-photo-tip">
                照片自动存草稿 · 实物 / 外箱 / 破损点　演示可点 <button class="m-link" @click="samplePhoto">用示例图</button>
              </div>
              <input ref="photoRef" type="file" accept="image/*" capture="environment" style="display:none" @change="pickPhoto" />
            </div>

            <div class="m-totalcard">
              <div class="m-total-top">
                <div class="m-total-num">
                  <span>合计</span>
                  <b>{{ currentCountedQty }}</b>
                  <em>{{ activeLine.unit || '个' }}</em>
                </div>
                <span class="m-chip big" :class="!currentCountedQty ? 'none' : liveDiff < 0 ? 'short' : liveDiff > 0 ? 'over' : 'ok'">
                  {{ !currentCountedQty ? '未开始清点' : liveDiff === 0 ? '与送货数一致' : '差异 ' + (liveDiff > 0 ? '+' : '') + liveDiff }}
                </span>
              </div>
              <div class="m-total-sub">
                送货 {{ activeLine.sentQty || 0 }} {{ activeLine.unit || '个' }}
                <span v-if="hasSegs(activeLine)"> · 覆盖 {{ segBoxes(activeLine) }} {{ pkgUnitOf(activeLine) }}</span>
                <span v-else-if="activeLine.counted"> · 已按送货数接收</span>
              </div>
            </div>

          </div>

          <div class="m-foot2">
            <span class="m-foot-info">送 {{ activeLine.sentQty || 0 }} · 盘 {{ currentCountedQty }}</span>
            <button class="m-btn primary" @click="saveCount">保存盘点</button>
          </div>
        </template>
      </div>
    </PhoneShell>

    <div class="arrival-side">
      <div class="panel">
        <div class="panel-h"><b>手机 / PAD / PC 端说明</b></div>
        <div class="panel-b small muted" style="line-height:2">
          三步走：<b>送货单页照抄品名 / 规格型号</b>（卡片显示实际收货数量）→ <b>逐行盘点</b>（弹窗里填送货单数量，拍照会自动带出）→ <b>提交前汇总</b>。<br />
          在「更多明细 / 异常」里填<b>起箱号 / 止箱号 / 每箱数量</b>，本段件数自动算，各段相加就是合计收货数量；<b>实收件数必须等于分段箱数，不等不让提交</b>。<br />
          包装 / 批次 / 异常字段和分段清点都在<b>商品盘点页「更多明细 / 异常」</b>，进页默认展开，去盘点一次就能录完；改动 500ms 自动存草稿，返回或刷新都能接着录。<br />
          未盘行在汇总前二次确认后按送货数收；少收自动标「缺数」，提交后进入到货匹配并生成收货异常。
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

  <el-dialog v-model="pcSummaryOpen" title="提交前汇总" width="760px" append-to-body>
    <div v-if="countedRows < form.lines.length" class="tiny warn-txt" style="margin-bottom:8px">
      还有 {{ form.lines.length - countedRows }} 行未盘点，提交时将按送货数接收。
    </div>
    <div class="pc-sum-stats">
      <span>明细 <b>{{ form.lines.length }} 行</b></span>
      <span>已盘 <b>{{ countedRows }} 行</b></span>
      <span>送货总数 <b>{{ totalSent }}</b></span>
      <span>实际收货 <b>{{ totalQty }}</b></span>
      <span>照片 <b>{{ photoCount }} 张</b></span>
      <span>异常 <b>{{ abnormalCount }} 行</b></span>
    </div>
    <el-table :data="form.lines" size="small" border style="width:100%">
      <el-table-column type="index" label="#" width="46" />
      <el-table-column prop="rawName" label="品名" min-width="110" />
      <el-table-column prop="spec" label="规格型号" min-width="100" />
      <el-table-column label="送货单数量" width="100">
        <template #default="{ row }">{{ row.sentQty }} {{ row.unit }}</template>
      </el-table-column>
      <el-table-column label="实际收货数量" width="110">
        <template #default="{ row }">{{ lineReceivedQty(row) }} {{ row.unit }}</template>
      </el-table-column>
      <el-table-column label="分段" min-width="150">
        <template #default="{ row }">
          {{ hasSegs(row) ? `${row.countSegs.length} 段 / ${segBoxes(row)}${pkgUnitOf(row)}` : (row.counted ? '按单收' : '未盘 · 按单收') }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110">
        <template #default="{ row }">
          <span class="m-chip" :class="lineStatus(row).cls">{{ row.counted ? lineStatus(row).text : '未盘 · 按单收' }}</span>
        </template>
      </el-table-column>
    </el-table>
    <template #footer>
      <el-button @click="pcSummaryOpen = false">返回修改</el-button>
      <el-button type="primary" :loading="submitting" :disabled="!d.can('arrival.create')" @click="confirmPcSubmit">确认提交</el-button>
    </template>
  </el-dialog>

</template>

<style scoped>
.pl-no {
  flex: 0 0 16px; text-align: center; font-size: 11px; color: #94a3b8;
  font-variant-numeric: tabular-nums;
}
.pl-del { padding: 0 2px; flex: 0 0 auto; }
.pl-hint { font-size: 10px; color: #d98080; margin-top: 3px; }
.pl-link {
  height: 18px; padding: 0; border: 0; background: none;
  font-size: 11px; line-height: 18px; color: #0f766e; white-space: nowrap;
}
/* PC 端：表单三列、凭证栏固定、明细卡片两列 */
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
.pc-segs-edit { border: 1px solid #e6eaef; border-top: 0; border-radius: 0 0 6px 6px; padding: 6px 10px 8px 34px; background: #fafbfc; margin-top: -1px; }
.pc-segs-head, .pc-segs-row { display: flex; align-items: center; gap: 5px; }
.pc-segs-head { margin-bottom: 5px; }
.pc-segs-row { margin-bottom: 4px; }
.pc-segs-grid :deep(.el-input-number) { flex: 0 0 92px; }
.pc-segs-sub { flex: 0 0 92px; text-align: right; font-size: 11px; font-weight: 600; color: #0f766e; font-variant-numeric: tabular-nums; }
.pc-sum-stats { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 10px; font-size: 12px; color: #64748b; }
.pc-sum-stats b { color: #1e293b; margin-left: 3px; font-variant-numeric: tabular-nums; }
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
.pkg-row { display: flex; align-items: center; gap: 5px; margin-bottom: 4px; }
.pl-lb {
  display: block; font-size: 10px; line-height: 1.2; color: #94a3b8; margin-bottom: 3px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pl-num :deep(.el-input__inner) { text-align: right; font-variant-numeric: tabular-nums; }

/* 拍照留痕位 */
.shot {
  display: flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px;
  border: 1px dashed #cfd8e2; border-radius: 5px; background: #fbfcfd; font-size: 12px; color: #64748b;
}
.shot.on { border-style: solid; border-color: #86c5a5; background: #f2fbf5; color: #15803d; }
.shot-st { font-size: 10px; color: #a8b3bf; }
.shot.on .shot-st { color: #15803d; }

/* PC 明细下方的分段只读条（PAD 盘点的结果） */
.pc-segs {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 5px 8px 5px 34px; margin-top: -2px;
  background: #f6fbfa; border: 1px solid #ddefeb; border-top: 0; border-radius: 0 0 6px 6px;
  font-size: 10.5px; color: #0f766e;
}
.pc-segs-l { color: #64748b; }

/* ---- PAD 现场：屏A 送货单 / 屏B 商品盘点 ---- */
.arrival-stage { display: grid; grid-template-columns: 390px minmax(0, 1fr); gap: 20px; align-items: start; justify-items: center; }
.arrival-stage :deep(.m-pad) { width: 390px; height: 760px; }
.arrival-stage :deep(.m-screen) { display: flex; flex-direction: column; overflow: hidden; }
.arrival-side { width: 100%; display: flex; flex-direction: column; gap: 12px; }
.arrival-side .panel { width: 100%; }

.m-page { flex: 1; min-height: 0; display: flex; flex-direction: column; background: #f2f5f7; position: relative; }
.m-scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 10px 14px; }

.m-nav { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 9px 12px; background: linear-gradient(135deg, #12857c, #16b3a5); color: #fff; }
.m-nav-t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; text-align: center; }
.m-nav-t.left { text-align: left; }
.m-nav-t b { font-size: 15px; font-weight: 600; }
.m-nav-t span { font-size: 10.5px; opacity: .82; }
.m-back { border: 0; background: rgba(255,255,255,.16); color: #fff; height: 26px; padding: 0 8px; border-radius: 4px; font-size: 11.5px; }
.m-prog2 { font-size: 11px; background: rgba(255,255,255,.18); border-radius: 10px; padding: 3px 9px; white-space: nowrap; }
.m-prog2 i { font-style: normal; color: #d7f5ee; margin-left: 4px; }

/* 拍照识别卡 */
.m-shotcard { background: #fff; border-radius: 9px; padding: 8px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-shot-main {
  width: 100%; border: 1px dashed #b9ddd6; background: #f6faf9; border-radius: 7px;
  padding: 10px 12px; display: flex; align-items: center; gap: 9px; text-align: left;
}
.m-shotcard.done .m-shot-main { border-style: solid; border-color: #b7e0c3; background: #f4fbf6; }
.m-shot-ico { width: 30px; height: 30px; border-radius: 50%; background: #e7f4f1; display: grid; place-items: center; font-size: 15px; flex: 0 0 auto; }
.m-shotcard.done .m-shot-ico { background: #e6f6ea; color: #15803d; }
.m-shot-t { display: block; font-size: 12.5px; font-weight: 600; color: #1e293b; }
.m-shot-s { display: block; font-size: 10px; color: #94a3b8; margin-top: 1px; }
.m-shot-act { margin-left: auto; font-size: 10.5px; color: #0f766e; border: 1px solid #b9ddd6; border-radius: 10px; padding: 2px 8px; flex: 0 0 auto; }
.m-demo-link { display: block; margin: 7px auto 0; border: 0; background: none; font-size: 10px; color: #a8b3bf; text-decoration: underline; }

/* 单据折叠摘要 */
.m-docrow { width: 100%; display: flex; align-items: center; gap: 9px; background: #fff; border: 0; border-radius: 9px; padding: 10px 11px; margin-bottom: 10px; text-align: left; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-docrow-i { width: 30px; height: 30px; border-radius: 7px; background: #eaf6f3; color: #0f766e; font-size: 12px; font-weight: 600; display: grid; place-items: center; flex: 0 0 auto; }
.m-docrow-b { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.m-docrow-b b { font-size: 12.5px; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.m-docrow-b small { font-size: 10px; color: #94a3b8; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.m-docrow-more { font-size: 10.5px; color: #0f766e; flex: 0 0 auto; }

.m-sec-t { display: flex; align-items: baseline; gap: 6px; padding: 2px 2px 7px; }
.m-sec-t b { font-size: 12px; color: #334155; }
.m-sec-t span { font-size: 10px; color: #94a3b8; margin-left: auto; }
.m-sec-t .m-link { margin-left: auto; }

/* 商品卡 */
.m-item { background: #fff; border-radius: 9px; padding: 10px 11px; margin-bottom: 8px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-item-h { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }
.m-item-h b { font-size: 12.5px; color: #1e293b; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.m-no { flex: 0 0 18px; height: 18px; border-radius: 50%; background: #f1f5f9; color: #64748b; font-size: 10px; display: grid; place-items: center; }
.m-item-h .m-chip { margin-left: auto; }
.m-x { border: 0; background: none; color: #cbd5e1; font-size: 12px; padding: 0 2px; flex: 0 0 auto; }
.m-x:active { color: #b91c1c; }
.m-field { display: block; min-width: 0; margin-bottom: 7px; }
.m-field > span { display: block; font-size: 10px; color: #94a3b8; margin-bottom: 3px; }
.m-in {
  width: 100%; min-width: 0; height: 32px; border: 1px solid #dfe6ec; border-radius: 5px;
  padding: 0 8px; font-size: 12.5px; color: #1e293b; background: #fff; outline: none;
  -webkit-appearance: none; appearance: none;
}
.m-in:focus { border-color: #0f766e; box-shadow: 0 0 0 2px rgba(15,118,110,.1); }
.m-in:disabled { background: #f8fafc; color: #94a3b8; }
.m-in.bad { border-color: #e08b8b; background: #fdf6f6; }
input[type="number"].m-in::-webkit-outer-spin-button,
input[type="number"].m-in::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
input[type="number"].m-in { -moz-appearance: textfield; }
.m-row { display: flex; gap: 7px; }
.m-row > .m-field { flex: 1; }
.m-row > .w-sent { flex: 0 0 178px; }
.m-qty { display: flex; align-items: center; gap: 3px; }
.m-qty .m-in { flex: 1; width: auto; min-width: 0; font-weight: 600; text-align: center; padding: 0 2px; }
.m-step-btn {
  flex: 0 0 24px; height: 32px; border: 1px solid #dfe6ec; border-radius: 5px;
  background: #f8fafc; color: #475569; font-size: 15px; line-height: 1; padding: 0;
}
.m-step-btn:active { background: #eaf6f3; color: #0f766e; border-color: #b9ddd6; }
.m-unit {
  flex: 0 0 48px; height: 32px; border: 1px solid #dfe6ec; border-radius: 5px;
  background: #fff; color: #334155; font-size: 12px; padding: 0 2px 0 4px;
}
.m-adv-btn {
  width: 100%; min-height: 30px; margin-top: 6px; border: 0; border-top: 1px dashed #eef2f6;
  background: none; display: flex; align-items: center; gap: 6px; padding: 7px 0 0;
  font-size: 10.5px; color: #94a3b8; text-align: left;
}
.m-adv-btn b { margin-left: auto; font-size: 10.5px; color: #0f766e; font-weight: 600; max-width: 62%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.m-adv { margin-top: 6px; padding: 9px 10px 3px; border-radius: 6px; background: #f8fafc; }
.m-adv .m-field { margin-bottom: 6px; }
.m-adv .m-in.q { font-weight: 600; color: #0f766e; }
.m-adv-lot { font-size: 9.5px; color: #a8b3bf; padding: 2px 0 4px; }
.m-advcard { background: #fff; border-radius: 9px; padding: 8px 11px 10px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-advcard .m-adv-btn { border-top: 0; margin-top: 0; padding-top: 0; }
.m-advcard .m-adv { margin-top: 4px; }

.m-chip { font-size: 9.5px; padding: 1px 7px; border-radius: 9px; white-space: nowrap; flex: 0 0 auto; }
.m-chip.none { background: #f1f5f9; color: #94a3b8; }
.m-chip.ok { background: #eaf6ee; color: #15803d; }
.m-chip.short { background: #fdecec; color: #b91c1c; }
.m-chip.over { background: #fff4e5; color: #b45309; }
.m-chip.big { font-size: 10.5px; padding: 3px 9px; }

.m-countbtn {
  width: 100%; height: 34px; border: 1px solid #cde9e3; border-radius: 6px; background: #f6fbfa;
  display: flex; align-items: center; gap: 6px; padding: 0 10px; font-size: 11px; color: #64748b;
}
.m-countbtn b { margin-left: auto; font-size: 11.5px; color: #0f766e; font-weight: 600; }
.m-countbtn.done { background: #f7f9fb; border-color: #e2e8f0; }
.m-qtyview { display: flex; gap: 8px; margin-top: 6px; font-size: 10px; color: #94a3b8; }
.m-qtyview span { flex: 1; }
.m-qtyview b { color: #1e293b; font-variant-numeric: tabular-nums; }

.m-addline { width: 100%; height: 34px; border: 1px dashed #cfd8e2; border-radius: 7px; background: #fbfcfd; color: #64748b; font-size: 12px; margin: 2px 0 8px; }
.m-tip { font-size: 9.5px; line-height: 1.6; color: #a8b3bf; padding: 0 2px 6px; }
.m-alert { background: #fdf3f3; border: 1px solid #f3c2c2; color: #b91c1c; border-radius: 5px; padding: 6px 9px; font-size: 10.5px; margin-bottom: 8px; }

/* 底栏 */
.m-foot2 { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px)); background: #fff; border-top: 1px solid #e8edf2; }
.m-foot-info { font-size: 10.5px; color: #64748b; }
.m-btn { height: 34px; padding: 0 14px; border-radius: 5px; font-size: 12.5px; border: 1px solid #dfe6ec; background: #fff; color: #475569; }
.m-btn.primary { margin-left: auto; background: #0f766e; border-color: #0f766e; color: #fff; font-weight: 600; min-width: 104px; }
.m-btn.primary:disabled { opacity: .5; }
.m-btn.ghost { color: #475569; }
.m-btn.wide { width: 100%; margin-left: 0; }
.ng-txt { color: #b91c1c; }

/* 单据抽屉 */
.m-mask { position: absolute; inset: 0; background: rgba(15,23,42,.42); z-index: 30; display: flex; align-items: flex-end; }
.m-sheet { width: 100%; max-height: 86%; background: #fff; border-radius: 14px 14px 0 0; display: flex; flex-direction: column; animation: mUp .18s ease-out; }
@keyframes mUp { from { transform: translateY(18px); opacity: .7; } to { transform: none; opacity: 1; } }
.m-sheet-h { flex: 0 0 auto; display: flex; align-items: center; padding: 12px 14px 8px; }
.m-sheet-h b { font-size: 14px; }
.m-sheet-x { margin-left: auto; border: 0; background: none; font-size: 14px; color: #94a3b8; }
.m-sheet-b { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 14px 10px; }
.m-sheet-f { flex: 0 0 auto; padding: 8px 14px calc(12px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #eef2f6; }
.m-opts { display: flex; gap: 5px; flex-wrap: wrap; }
.m-opts button { border: 1px solid #dfe6ec; background: #fff; border-radius: 14px; height: 27px; padding: 0 11px; font-size: 11px; color: #475569; }
.m-opts button.on { border-color: #0f766e; color: #0f766e; background: #f0faf8; font-weight: 600; }
.m-duo { display: flex; gap: 5px; }
.m-duo .m-in { flex: 1; }
.m-mini { flex: 0 0 auto; border: 1px solid #dfe6ec; background: #f8fafc; border-radius: 5px; height: 32px; padding: 0 8px; font-size: 10.5px; color: #64748b; }

/* 屏 B：盘点 */
.m-hero { display: flex; align-items: center; gap: 11px; background: linear-gradient(135deg, #12857c, #16b3a5); border-radius: 9px; padding: 12px; color: #fff; margin-bottom: 9px; }
.m-photocard { background: #fff; border-radius: 9px; padding: 10px 11px 11px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-photos { display: flex; flex-wrap: wrap; gap: 7px; }
.m-photo { position: relative; width: 56px; height: 56px; border-radius: 7px; overflow: hidden; border: 1px solid #e6eaef; }
.m-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.m-photo-x { position: absolute; top: 0; right: 0; width: 17px; height: 17px; border: 0; border-radius: 0 0 0 7px; background: rgba(15,23,42,.6); color: #fff; font-size: 11px; line-height: 17px; padding: 0; }
.m-photo-re { position: absolute; left: 0; bottom: 0; height: 16px; padding: 0 4px; border: 0; border-radius: 0 7px 0 0; background: rgba(15,118,110,.86); color: #fff; font-size: 9px; line-height: 16px; }
.m-photo-add { width: 56px; height: 56px; border: 1px dashed #cfd8e0; border-radius: 7px; background: #f8fafc; color: #64748b; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 9px; }
.m-photo-tip { font-size: 9.5px; color: #94a3b8; margin-top: 6px; }
.m-photo-tip .m-link { font-size: 9.5px; }
.m-hero-b { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.m-hero-b b { font-size: 13.5px; line-height: 1.35; }
.m-hero-code { font-size: 10.5px; opacity: .85; font-family: Consolas, monospace; margin-top: 2px; }
.m-hero-pkg { font-size: 10px; opacity: .82; margin-top: 4px; }

.m-totalcard { background: #fff; border-radius: 9px; padding: 12px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-total-top { display: flex; align-items: center; gap: 8px; }
.m-total-num { display: flex; align-items: baseline; gap: 5px; }
.m-total-num span { font-size: 11px; color: #64748b; }
.m-total-num b { font-size: 30px; line-height: 1; font-weight: 700; color: #0f766e; font-variant-numeric: tabular-nums; }
.m-total-num em { font-style: normal; font-size: 11px; color: #94a3b8; }
.m-total-top .m-chip { margin-left: auto; }
.m-total-sub { font-size: 10px; color: #94a3b8; margin-top: 6px; }

.m-segblock { margin: 8px -2px 2px; padding-top: 8px; border-top: 1px dashed #e6eaef; }
.m-seg-th, .m-seg-tr { display: grid; grid-template-columns: 1fr 1fr 1fr 58px 18px; gap: 5px; align-items: center; }
.m-seg-th { font-size: 9px; color: #a8b3bf; padding: 3px 0 4px; }
.m-seg-tr { margin-bottom: 5px; }
.m-seg-tr .m-in { height: 30px; padding: 0 5px; font-size: 12px; }
.m-seg-tr .m-in.q { font-weight: 600; color: #0f766e; }
.m-seg-sub { font-size: 11px; font-weight: 600; color: #0f766e; text-align: center; font-variant-numeric: tabular-nums; }
.m-seg-tr .m-x { justify-self: center; }
.m-seg-empty { font-size: 10.5px; color: #a8b3bf; background: #f8fafc; border-radius: 6px; padding: 12px 10px; text-align: center; margin: 4px 0 8px; }
.m-addseg { width: 100%; height: 32px; border: 1px dashed #b9ddd6; border-radius: 6px; background: #f6fbfa; color: #0f766e; font-size: 11.5px; margin-top: 4px; }
.m-link { border: 0; background: none; font-size: 10px; color: #0f766e; padding: 0; }

/* 屏 C：提交前汇总 */
.m-sum-warn { background: #fff8ec; border: 1px solid #f6e3c5; color: #b45309; border-radius: 6px; padding: 8px 10px; font-size: 11px; margin-bottom: 9px; }
.m-sum-hero { background: linear-gradient(135deg, #12857c, #16b3a5); border-radius: 9px; padding: 14px 12px; color: #fff; margin-bottom: 9px; text-align: center; }
.m-sum-hero b { display: block; font-size: 26px; line-height: 1.1; font-variant-numeric: tabular-nums; }
.m-sum-hero span { font-size: 10.5px; opacity: .85; }
.m-sum-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 9px; }
.m-sum-tiles > div { background: #fff; border-radius: 8px; padding: 9px 2px; text-align: center; }
.m-sum-tiles span { display: block; font-size: 9.5px; color: #94a3b8; }
.m-sum-tiles b { font-size: 13px; color: #1e293b; }
.m-sum-card { background: #fff; border-radius: 9px; padding: 10px 11px; margin-bottom: 9px; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
.m-sum-t { font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 7px; }
.m-sum-kv { display: flex; gap: 8px; font-size: 11px; padding: 5px 0; border-bottom: 1px dashed #f1f5f8; }
.m-sum-kv:last-child { border-bottom: 0; }
.m-sum-kv span { flex: 0 0 72px; color: #94a3b8; }
.m-sum-kv b { flex: 1; color: #1e293b; text-align: right; font-weight: 600; }
.m-sum-line { display: flex; align-items: center; gap: 7px; padding: 7px 0; border-bottom: 1px dashed #f1f5f8; }
.m-sum-line:last-child { border-bottom: 0; }
.m-sum-line-b { flex: 1; min-width: 0; }
.m-sum-line-b b { display: block; font-size: 11.5px; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.m-sum-line-b small { display: block; font-size: 9.5px; color: #94a3b8; margin-top: 2px; }

/* 窄屏：侧栏隐藏，手机壳铺满整屏（真机就是这个形态） */
@media (max-width: 900px) {
  .arrival-stage { grid-template-columns: minmax(0, 1fr); justify-items: stretch; }
  .arrival-side { display: none; }
}
@media (max-width: 640px) {
  .arrival-stage { gap: 0; }
  .arrival-stage :deep(.m-pad) {
    width: 100%; height: calc(100vh - 46px); height: calc(100dvh - 46px);
    border-radius: 0; padding: 0; box-shadow: none; background: #fff;
  }
  .arrival-stage :deep(.m-pad .screen) { border-radius: 0; }
  .arrival-stage :deep(.m-pad .notch) { display: none; }
  .arrival-stage :deep(.m-statusbar) { display: none; }
}
</style>
