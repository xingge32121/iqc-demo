<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import DeliveryNote from '../../components/DeliveryNote.vue'
import ProductThumb from '../../components/ProductThumb.vue'
import MatchDialog from '../../components/MatchDialog.vue'
import SourceConfirmDialog from '../../components/SourceConfirmDialog.vue'

const d = useDemo()
const route = useRoute()
const router = useRouter()

const selectedNo = ref(route.query.no || '')
watch(() => route.query.no, v => { selectedNo.value = v || '' })

const list = computed(() => [...d.deliveries]
  .filter(x => (x.sourceType || '供应商送货') === '供应商送货')
  .sort((a, b) => String(b.date).localeCompare(String(a.date))))
const filter = ref('all')
const countOf = (st) => list.value.filter(x => x.status === st).length
const viewList = computed(() => (filter.value === 'all' ? list.value : list.value.filter(x => x.status === filter.value)))

/* 有 ?no= 就是详情，没有就是列表 */
const detail = computed(() => !!route.query.no)
const current = computed(() =>
  d.deliveries.find(x => x.no === selectedNo.value) ||
  d.deliveries.find(x => x.status !== '已匹配') ||
  d.deliveries[0]
)

function openDelivery (dv) {
  router.replace({ path: '/purchase/match', query: { no: dv.no } })
}

function backToList () {
  router.replace('/purchase/match')
}

const matchedCount = (dv) => matchableLines(dv).filter(l => l.matchStatus === '已匹配').length
/* 可匹配的正常行：收货异常待处理、已退货的不参与 */
const matchableLines = (dv) => (dv.lines || []).filter(l => l.exceptionStatus !== '待处理' && l.exceptionStatus !== '已退货')
const blockedLines = (dv) => (dv.lines || []).filter(l => l.exceptionStatus === '待处理')
const supName = (dv) => (d.suppliers.find(s => s.code === dv.supplierCode) || {}).name || dv.supplierText || '未填写'

/* 仓库端登记的收货信息：仓库 · 待检标识 · 收料员 */
const recvPlace = (dv) => [dv.warehouse, dv.storeTag].filter(Boolean).join(' · ')
const recvPackWarn = (dv) => !!dv.packingStatus && dv.packingStatus !== '正常'

/* 包装换算：有分箱明细按分组显示，否则显示平均值 */
const packText = (l) => {
  const gs = (l.pkgGroups || []).filter(g => (+g.count || 0) > 0)
  return gs.length
    ? gs.map(g => `${g.count}${l.pkgUnit || '箱'} ${g.qty}`).join(' / ')
    : `1${l.pkgUnit || '箱'} ${l.perPackage ?? l.qty}`
}
/* PAD 分段盘点结果：只读展示，不参与包装换算 */
const segText = (l) => (l.countSegs || [])
  .filter(s => (+s.to || 0) >= (+s.from || 0) && (+s.qty || 0) > 0)
  .map(s => `${s.from}–${s.to}${l.pkgUnit || '箱'} ${s.qty}`)
  .join(' / ')

const sug = computed(() => (current.value
  ? d.suggestions(current.value.no).filter(r => r.line.exceptionStatus !== '待处理' && r.line.exceptionStatus !== '已退货')
  : []))
const supplier = computed(() => {
  if (!current.value) return null
  return d.suppliers.find(s => s.code === current.value.supplierCode) || null
})
const doneCount = computed(() => (current.value ? matchedCount(current.value) : 0))
const matchableCount = computed(() => (current.value ? matchableLines(current.value).length : 0))

const dialog = ref(false)
const active = ref(null)

function openMatch (row) {
  active.value = row
  dialog.value = true
}

function onMatched (r) {
  const list = r.iqcs || []
  if (!list.length) return ElMessage.warning('没有生成检验单')
  ElMessage.success(list.length > 1
    ? `已拆成 ${list.length} 张检验单：${list.map(x => x.no).join('、')}`
    : `已匹配并生成检验单 ${list[0].no}`)
}

const iqcStatus = (s) => (d.iqcOrders.find(o => o.no === s.iqcNo) || {}).status
const canAdjust = (line) => !!(line.splits && line.splits.length) &&
  line.splits.every(s => {
    const o = d.iqcOrders.find(x => x.no === s.iqcNo)
    return o && o.status === '待检' && !o.draft
  })

const statusCls = s => (s === '已匹配' ? 'b-ok' : s === '部分匹配' ? 'b-warn' : s === '收货异常' ? 'b-ng' : s === '已退货' ? 'b-gray' : 'b-ng')

/* ---------- 来源待确认：采购确认这批货是供应商来料还是客户退货 / 其他物料 ---------- */
const sourceDialog = ref(false)
</script>

<template>
  <div class="page-head">
    <h2>到货匹配</h2>
    <span class="desc">把送货单上的口语品名 + 供应商简称，对成料号 + 采购订单行</span>
    <span class="spacer" />
    <el-button v-if="!detail && d.openReceivingExceptions" size="small" type="danger" plain @click="router.push('/purchase/receiving')">
      收货异常 {{ d.openReceivingExceptions }} →
    </el-button>
    <el-button v-if="!detail && d.pendingSourceConfirm.length" size="small" type="warning" plain @click="sourceDialog = true">
      来源待确认 {{ d.pendingSourceConfirm.length }}
    </el-button>
    <template v-if="detail">
      <el-button size="small" @click="backToList">← 返回列表</el-button>
    </template>
  </div>

  <!-- 到货单列表 -->
  <template v-if="!detail">
    <div class="panel">
      <div class="panel-h">
        <b>到货单列表</b>
        <span class="chip">{{ list.length }} 张</span>
        <span class="spacer" />
        <el-radio-group v-model="filter" size="small">
          <el-radio-button value="all">全部 {{ list.length }}</el-radio-button>
          <el-radio-button value="待匹配">待匹配 {{ countOf('待匹配') }}</el-radio-button>
          <el-radio-button value="收货异常">收货异常 {{ countOf('收货异常') }}</el-radio-button>
          <el-radio-button value="部分匹配">部分匹配 {{ countOf('部分匹配') }}</el-radio-button>
          <el-radio-button value="已匹配">已匹配 {{ countOf('已匹配') }}</el-radio-button>
        </el-radio-group>
      </div>
      <div class="panel-b flush">
        <el-table :data="viewList" size="small" @row-click="openDelivery">
          <el-table-column label="收货单号" width="150">
            <template #default="{ row }">
              <span class="mono link">{{ row.no }}</span>
            </template>
          </el-table-column>
          <el-table-column label="供应商" min-width="220">
            <template #default="{ row }">
              {{ supName(row) }}
              <span v-if="!row.supplierCode" class="chip gray" style="margin-left:4px">手填 · 待认领</span>
            </template>
          </el-table-column>
          <el-table-column label="到货日期" width="110">
            <template #default="{ row }">{{ row.date }}</template>
          </el-table-column>
          <el-table-column label="收货信息" width="190">
            <template #default="{ row }">
              <div class="tiny">{{ recvPlace(row) || '—' }}</div>
              <div class="tiny muted2">
                {{ row.receiver || '—' }}
                <span v-if="row.packingStatus && row.packingStatus !== '正常'" class="warn-txt">· 外包装{{ row.packingStatus }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="明细" width="150">
            <template #default="{ row }">
              {{ row.lines.length }} 行 / {{ row.lines.reduce((n, l) => n + l.qty, 0) }} 件
              <span v-if="blockedLines(row).length" class="b b-ng" style="margin-left:4px">异常 {{ blockedLines(row).length }} 行</span>
            </template>
          </el-table-column>
          <el-table-column label="匹配进度" width="130">
            <template #default="{ row }">
              <el-progress
                :percentage="matchableLines(row).length ? Math.round(matchedCount(row) / matchableLines(row).length * 100) : 0"
                :stroke-width="6"
                :status="row.status === '已匹配' ? 'success' : ''"
              />
              <span class="tiny muted2">{{ matchedCount(row) }}/{{ matchableLines(row).length }} 行</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="96">
            <template #default="{ row }">
              <span class="b" :class="statusCls(row.status)">{{ row.status }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="110" fixed="right">
            <template #default="{ row }">
              <el-button size="small" type="primary" plain @click.stop="openDelivery(row)">
                {{ row.status === '已匹配' ? '查看' : '进入匹配' }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div class="panel-b" style="border-top:1px solid var(--line);background:#fafbfc">
        <div class="tiny muted2">
          仓库登记时只照抄纸单（供应商名称手填），这里由采购认领供应商、料号和采购订单行。点一行进入匹配。
        </div>
      </div>
    </div>
  </template>

  <template v-else-if="current">
    <div class="panel">
      <div class="panel-b" style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
        <div>
          <div class="tiny muted2">收货单号</div>
          <div class="mono" style="font-size:15px;font-weight:600">{{ current.no }}</div>
        </div>
        <div>
          <div class="tiny muted2">供应商</div>
          <div>{{ supplier ? supplier.name : current.supplierText }}
            <span v-if="supplier && supplier.unregistered" class="b b-ng" style="margin-left:4px">未建档</span>
            <span v-else-if="supplier" class="chip" style="margin-left:4px">{{ supplier.level || '未评级' }}</span>
            <span v-else class="chip gray" style="margin-left:4px">手填 · 待采购认领</span>
          </div>
          <div v-if="current.supplierCode" class="tiny muted2">
            已认领{{ current.supplierClaimedAt ? ' · ' + current.supplierClaimedAt : '' }}
          </div>
        </div>
        <div>
          <div class="tiny muted2">供应商送货单号</div>
          <div class="mono">{{ current.supplierNoteNo || '未填写' }}</div>
        </div>
        <div>
          <div class="tiny muted2">收货时间</div>
          <div>{{ current.receiveAt || current.date }}</div>
        </div>
        <div>
          <div class="tiny muted2">收货仓库 / 存放</div>
          <div>{{ current.warehouse || '东莞仓' }} · {{ current.storeArea || '待检区' }} <b class="mono">{{ current.storeTag || '' }}</b></div>
        </div>
        <div v-if="blockedLines(current).length">
          <div class="tiny muted2">收货异常</div>
          <div class="warn-txt">{{ blockedLines(current).map(l => l.storeTag).join('、') }}（{{ blockedLines(current).length }} 行）</div>
        </div>
        <div>
          <div class="tiny muted2">收料员</div>
          <div>{{ current.receiver || '—' }}</div>
        </div>
        <div>
          <div class="tiny muted2">外包装</div>
          <div :class="current.packingStatus && current.packingStatus !== '正常' ? 'warn-txt' : ''">{{ current.packingStatus || '正常' }}</div>
        </div>
        <div>
          <div class="tiny muted2">明细行 / 数量</div>
          <div>{{ current.lines.length }} 行 / {{ current.lines.reduce((n, l) => n + l.qty, 0) }} 件</div>
        </div>
        <div>
          <div class="tiny muted2">匹配进度</div>
          <div>
            <span class="b" :class="statusCls(current.status)">{{ current.status }}</span>
            <span class="tiny muted2" style="margin-left:6px">{{ doneCount }}/{{ matchableCount }}</span>
          </div>
        </div>
        <span style="flex:1" />
        <div v-if="supplier && supplier.unregistered">
          <el-button size="small" type="warning" @click="d.createSupplierFromDelivery(current.no); ElMessage.success('供应商档案已补建')">
            补建供应商档案
          </el-button>
        </div>
        <div v-else-if="doneCount === matchableCount && matchableCount > 0">
          <el-button size="small" type="primary" @click="router.push('/iqc/list')">去检验 →</el-button>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:390px minmax(0,1fr);gap:12px;align-items:start">
      <div class="panel" style="margin:0">
        <div class="panel-h"><b>送货单原样</b><span class="spacer" /><span class="tiny muted2">仓库登记内容</span></div>
        <div class="panel-b" style="padding:10px">
          <DeliveryNote :delivery="current" show-money />
        </div>
      </div>

      <div class="panel" style="margin:0">
        <div class="panel-h">
          <b>逐行匹配</b>
          <span class="spacer" />
          <span class="tiny muted2">手工匹配：先认供应商，再勾采购订单行</span>
        </div>
        <div class="panel-b flush">
          <div v-if="blockedLines(current).length" class="tiny warn-txt" style="padding:6px 10px;background:#fffaf0;border-bottom:1px solid var(--line)">
            {{ blockedLines(current).length }} 行在收货异常（{{ blockedLines(current).map(l => l.storeTag).join('、') }}），处理后才能匹配
            <el-button link type="primary" @click="router.push({ path: '/purchase/receiving', query: { no: current.no, ln: blockedLines(current)[0].ln } })">去处理 →</el-button>
          </div>
          <el-table :data="sug" size="small">
            <el-table-column label="行" width="42">
              <template #default="{ row }">{{ row.line.ln }}</template>
            </el-table-column>
            <el-table-column label="送货单品名" min-width="230">
              <template #default="{ row }">
                <div style="display:flex;gap:8px;align-items:flex-start">
                  <div style="flex:1;min-width:0">
                    <div>{{ row.line.rawName }}</div>
                    <div class="tiny muted2">{{ row.line.spec || '无规格' }} · {{ row.line.qty }}{{ row.line.unit }}
                      <span v-if="row.line.sentQty && row.line.sentQty !== row.line.qty" class="warn-txt">（送 {{ row.line.sentQty }}）</span>
                    </div>
                    <div v-if="row.line.lot" class="tiny muted2 mono">LOT {{ row.line.lot }}</div>
                    <div class="tiny muted2">
                      包装 {{ row.line.pkgCount || 1 }}{{ row.line.pkgUnit || '箱' }}
                      · {{ packText(row.line) }}
                    </div>
                    <div v-if="segText(row.line)" class="tiny muted2">分段 {{ segText(row.line) }}</div>
                  </div>
                  <div v-if="(row.line.photos || []).length" style="flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:2px">
                    <img :src="row.line.photos[0]" alt="现场照片" style="width:44px;height:44px;object-fit:cover;border-radius:6px;border:1px solid var(--line)" />
                    <span class="tiny muted2">{{ row.line.photos.length }} 张</span>
                  </div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="系统产品" min-width="230">
              <template #default="{ row }">
                <template v-if="row.line.productCode">
                  <div style="display:flex;gap:8px;align-items:flex-start">
                    <ProductThumb :code="row.line.productCode" :src="(d.productsByCode[row.line.productCode] || {}).image" :size="36" />
                    <div style="min-width:0">
                      <div class="mono small">{{ row.line.productCode }}</div>
                      <div class="tiny muted2">{{ (d.productsByCode[row.line.productCode] || {}).name || '—' }}</div>
                      <div class="tiny muted2">规格型号 {{ row.line.productCode }}</div>
                    </div>
                  </div>
                </template>
                <span v-else class="muted2 small">未匹配</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="86">
              <template #default="{ row }">
                <span class="b" :class="row.line.matchStatus === '已匹配' ? 'b-ok' : 'b-warn'">
                  {{ row.line.matchStatus === '已匹配' ? '已匹配' : '待匹配' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="已挂订单" width="150">
              <template #default="{ row }">
                <template v-if="row.line.poNo">
                  <span class="mono tiny">{{ row.line.poNo }}</span>
                  <span v-if="row.line.splits && row.line.splits.length > 1" class="b b-info" style="margin-left:4px">拆 {{ row.line.splits.length }}</span>
                  <div v-if="row.line.splits && row.line.splits.length > 1" class="tiny muted2">
                    {{ row.line.splits.map(s => s.poNo.slice(-4) + ' ' + s.qty).join(' / ') }}
                  </div>
                </template>
                <span v-else class="muted2 tiny">—</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="94" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="row.line.matchStatus !== '已匹配'"
                  size="small" type="primary" plain
                  :disabled="!d.can('arrival.match')"
                  @click="openMatch(row)"
                >匹配</el-button>
                <el-button
                  v-else-if="row.line.matchStatus === '已匹配' && canAdjust(row.line)"
                  size="small" text type="primary"
                  :disabled="!d.can('arrival.match')"
                  @click="openMatch(row)"
                >调整</el-button>
                <span v-else class="tiny ok-txt"><el-icon><CircleCheck /></el-icon> 完成</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
        <div class="panel-b" style="border-top:1px solid var(--line);background:#fafbfc">
          <div class="tiny muted2">
            匹配成功后：① 收货数量回写到采购订单行 →「已到货」；② 自动按产品类目方案生成 IQC 检验单。
            <b class="ok-txt">一行货超过单张订单待收时，可在弹窗里勾多行拆开，各生成一张检验单。</b>
          </div>
        </div>
      </div>
    </div>
  </template>

  <div v-else class="panel"><div class="panel-b center muted">找不到这张送货单，<span class="link" @click="backToList">返回列表</span></div></div>

  <!-- 来源待确认：采购确认来源 -->
  <SourceConfirmDialog v-model="sourceDialog" />

  <!-- 匹配弹窗：先认供应商，再手动勾采购订单行 -->
  <MatchDialog
    v-model="dialog"
    :row="active"
    :delivery-no="current ? current.no : ''"
    :supplier-text="current ? (current.supplierText || current.sourceName) : ''"
    @done="onMatched"
  />
</template>
