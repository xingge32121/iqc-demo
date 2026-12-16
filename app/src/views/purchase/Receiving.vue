<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'

const d = useDemo()
const route = useRoute()
const router = useRouter()

const tab = ref('全部')
const rows = computed(() => d.receivingExceptions)
const counts = computed(() => ({
  all: rows.value.length,
  pending: rows.value.filter(r => r.exceptionStatus === '待处理').length,
  transferred: rows.value.filter(r => r.exceptionStatus === '已转待检').length,
  conceded: rows.value.filter(r => r.exceptionStatus === '让步接收').length,
  returned: rows.value.filter(r => r.exceptionStatus === '已退货').length
}))
const view = computed(() => (tab.value === '全部' ? rows.value : rows.value.filter(r => r.exceptionStatus === tab.value)))

const stCls = s => (s === '待处理' ? 'b-ng' : s === '已转待检' ? 'b-ok' : s === '让步接收' ? 'b-info' : 'b-gray')
const unitOf = (l) => (d.productsByCode[l.productCode] || {}).unit || l.unit || ''

function openDelivery (r) {
  router.push({ path: '/purchase/match', query: { no: r.deliveryNo } })
}

/* ---------- 处理弹窗 ---------- */
const dlg = ref(false)
const cur = ref(null)
const pForm = reactive({ action: '已转待检', remark: '', handler: '' })
const ACTIONS = [
  { value: '已转待检', label: '转待检（回到匹配池）' },
  { value: '让步接收', label: '让步接收（转待检并标记）' },
  { value: '已退货', label: '退货（不再参与匹配）' }
]
function openProcess (row) {
  cur.value = row
  pForm.action = '已转待检'
  pForm.remark = ''
  pForm.handler = d.currentUser
  dlg.value = true
}
/* 操作列：统一进「···」 */
function rowActions (row) {
  if (row.exceptionStatus !== '待处理' || !d.can('exception.dispose')) return []
  return [{ key: 'process', label: '处理', icon: 'EditPen' }]
}
function confirmProcess () {
  if (!pForm.remark.trim()) return ElMessage.warning('请填写处理说明')
  d.resolveException(cur.value.deliveryNo, cur.value.ln, pForm.action, pForm.remark.trim(), pForm.handler)
  ElMessage.success('已处理：' + pForm.action)
  dlg.value = false
}

/* 从匹配详情「去处理」带参数进来：直接打开对应行的处理弹窗 */
onMounted(() => {
  const { no, ln } = route.query
  if (!no) return
  const row = rows.value.find(r => r.deliveryNo === no && (!ln || r.ln === +ln) && r.exceptionStatus === '待处理')
  if (row) openProcess(row)
})
</script>

<template>
  <div class="page-head">
    <h2>收货异常</h2>
    <span class="desc">仓库收货时发现的问题明细（缺数 / 破损 / 受潮…），处理后才能进入匹配</span>
    <span class="spacer" />
    <el-radio-group v-model="tab" size="small">
      <el-radio-button value="全部">全部 {{ counts.all }}</el-radio-button>
      <el-radio-button value="待处理">待处理 {{ counts.pending }}</el-radio-button>
      <el-radio-button value="已转待检">已转待检 {{ counts.transferred }}</el-radio-button>
      <el-radio-button value="让步接收">让步接收 {{ counts.conceded }}</el-radio-button>
      <el-radio-button value="已退货">已退货 {{ counts.returned }}</el-radio-button>
    </el-radio-group>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="view" size="small">
        <el-table-column label="异常单号" width="120">
          <template #default="{ row }"><span class="mono tiny">{{ row.exceptionNo }}</span></template>
        </el-table-column>
        <el-table-column label="收货单号" width="120">
          <template #default="{ row }">
            <span class="mono tiny link" @click="openDelivery(row)">{{ row.deliveryNo }}</span>
          </template>
        </el-table-column>
        <el-table-column label="行" width="40">
          <template #default="{ row }">{{ row.ln }}</template>
        </el-table-column>
        <el-table-column label="品名" min-width="220">
          <template #default="{ row }">
            <div>{{ row.rawName }}</div>
            <div class="tiny muted2">
              {{ row.spec || '无规格' }} · 送 {{ row.sentQty }} / 实收 {{ row.qty }}{{ unitOf(row) }}
            </div>
            <div v-if="row.lot" class="tiny muted2 mono">LOT {{ row.lot }}</div>
          </template>
        </el-table-column>
        <el-table-column label="异常说明" width="84">
          <template #default="{ row }"><span class="b b-ng">{{ row.abnormal }}</span></template>
        </el-table-column>
        <el-table-column label="异常描述" width="140" show-overflow-tooltip>
          <template #default="{ row }"><span class="tiny">{{ row.abnormalDesc || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="存放标识" width="82">
          <template #default="{ row }"><span class="mono tiny">{{ row.storeTag }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }"><span class="b" :class="stCls(row.exceptionStatus)">{{ row.exceptionStatus }}</span></template>
        </el-table-column>
        <el-table-column label="处理记录" min-width="170">
          <template #default="{ row }">
            <template v-if="row.exceptionRemark || row.exceptionAt">
              <div class="tiny">{{ row.exceptionRemark || '—' }}</div>
              <div class="tiny muted2">{{ row.exceptionHandler || '' }} {{ row.exceptionAt || '' }}</div>
            </template>
            <span v-else class="muted2 tiny">—</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="86" fixed="right">
          <template #default="{ row }">
            <RowActions :actions="rowActions(row)" @command="openProcess(row)" />
          </template>
        </el-table-column>
        <template #empty><div class="center muted" style="padding:30px">没有收货异常</div></template>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    异常行挂独立异常单号，正常行仍走原收货单的待检标识；转待检后该行重新进入到货匹配。
  </div>

  <el-dialog v-model="dlg" title="处理收货异常" width="430px">
    <template v-if="cur">
      <div class="ex-sum">
        <div class="row-flex">
          <span class="mono">{{ cur.exceptionNo }}</span>
          <span class="tiny muted2">{{ cur.deliveryNo }} · 第 {{ cur.ln }} 行</span>
        </div>
        <div style="margin-top:4px">{{ cur.rawName }}</div>
        <div class="tiny muted2">
          {{ cur.spec || '无规格' }} · 送 {{ cur.sentQty }} / 实收 {{ cur.qty }}{{ unitOf(cur) }} · {{ cur.storeTag }}
        </div>
        <div class="tiny ng-txt" style="margin-top:4px">
          异常：{{ cur.abnormal }}<template v-if="cur.abnormalDesc">（{{ cur.abnormalDesc }}）</template>
        </div>
      </div>
      <div class="tiny muted2" style="margin:10px 0 4px">处理方式</div>
      <el-select v-model="pForm.action" style="width:100%">
        <el-option v-for="a in ACTIONS" :key="a.value" :label="a.label" :value="a.value" />
      </el-select>
      <div class="tiny muted2" style="margin:10px 0 4px">处理说明（必填）</div>
      <el-input v-model="pForm.remark" type="textarea" :rows="2" placeholder="如：破损外箱已更换，数量清点无误" />
      <div class="tiny muted2" style="margin:10px 0 4px">处理人</div>
      <el-input v-model="pForm.handler" />
    </template>
    <template #footer>
      <el-button size="small" @click="dlg = false">取消</el-button>
      <el-button size="small" type="primary" @click="confirmProcess">确认处理</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.ex-sum {
  background: #f7fafc; border-radius: 6px; padding: 8px 10px;
}
</style>
