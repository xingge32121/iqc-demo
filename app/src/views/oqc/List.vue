<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDemo } from '../../store/demo.js'

const d = useDemo()
const router = useRouter()

const tab = ref('全部')
const kw = ref('')

const list = computed(() => [...d.oqcOrders].sort((a, b) => String(b.date).localeCompare(String(a.date))))

const rows = computed(() => {
  const k = kw.value.trim()
  return list.value.filter(o => {
    if (tab.value === '待检' && o.status !== '待检') return false
    if (tab.value === '已检' && o.status === '待检') return false
    if (!k) return true
    const p = d.productsByCode[o.productCode] || {}
    return o.no.includes(k) || o.productCode.includes(k) || o.orderNo.includes(k) || (p.name || '').includes(k)
  })
})

const countOf = (t) => {
  if (t === '待检') return d.oqcOrders.filter(o => o.status === '待检').length
  if (t === '已检') return d.oqcOrders.filter(o => o.status !== '待检').length
  return d.oqcOrders.length
}

/* 检验项目：按产品类目方案取分组（只读，不改单据） */
function groupsOf (o) {
  const p = d.productsByCode[o.productCode]
  if (!p) return []
  return [...new Set(d.planFor(p.categoryId).items.map(i => i.group))]
}

function resultCls (r) {
  if (r === '合格') return 'b-ok'
  if (r === '不合格') return 'b-ng'
  return 'b-warn'
}

function open (row) {
  router.push('/oqc/inspect/' + row.no)
}
</script>

<template>
  <div class="page-head">
    <h2>出货检验（OQC）</h2>
    <span class="desc">成品出库前的最后一道检验：按出货订单抽检，合格才放行</span>
    <span class="spacer" />
    <el-input v-model="kw" size="small" clearable placeholder="单号 / 料号 / 订单号 / 品名" style="width:240px" />
  </div>

  <div class="panel">
    <div class="panel-h">
      <b>出货检验单</b>
      <span class="chip gray">{{ d.oqcOrders.length }} 张</span>
      <span class="spacer" />
      <el-radio-group v-model="tab" size="small">
        <el-radio-button value="全部">全部 {{ countOf('全部') }}</el-radio-button>
        <el-radio-button value="待检">待检 {{ countOf('待检') }}</el-radio-button>
        <el-radio-button value="已检">已检 {{ countOf('已检') }}</el-radio-button>
      </el-radio-group>
    </div>
    <div class="panel-b flush">
      <el-table :data="rows" size="small" @row-click="open">
        <el-table-column label="日期" width="100">
          <template #default="{ row }">{{ row.date }}</template>
        </el-table-column>
        <el-table-column label="料号" width="150">
          <template #default="{ row }">
            <span class="mono small">{{ row.productCode }}</span>
            <div class="tiny muted2">{{ (d.productsByCode[row.productCode] || {}).name }}</div>
          </template>
        </el-table-column>
        <el-table-column label="订单号" width="140">
          <template #default="{ row }"><span class="mono small">{{ row.orderNo }}</span></template>
        </el-table-column>
        <el-table-column label="检验人员" width="86" prop="inspector" />
        <el-table-column label="检验项目" width="140">
          <template #default="{ row }">
            <span v-for="g in groupsOf(row)" :key="g" class="chip" style="margin:1px 3px 1px 0;font-size:10px">{{ g.replace('检查', '') }}</span>
            <span v-if="!groupsOf(row).length" class="tiny muted2">未配置</span>
          </template>
        </el-table-column>
        <el-table-column label="来料数" width="76" align="right" prop="qty" />
        <el-table-column label="抽检数" width="76" align="right" prop="sampleQty" />
        <el-table-column label="合格数" width="76" align="right">
          <template #default="{ row }">{{ row.status === '待检' ? '—' : row.okQty }}</template>
        </el-table-column>
        <el-table-column label="良率" width="76" align="right">
          <template #default="{ row }">{{ row.rate }}</template>
        </el-table-column>
        <el-table-column label="检验结果" width="90">
          <template #default="{ row }"><span class="b" :class="resultCls(row.result)">{{ row.result }}</span></template>
        </el-table-column>
        <el-table-column label="检验图纸" width="82">
          <template #default="{ row }">
            <span v-if="row.drawing" class="tiny">{{ row.drawing }}</span>
            <span v-else class="tiny muted2"><el-icon><Document /></el-icon> 图纸</span>
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="110">
          <template #default="{ row }"><span class="tiny muted2">{{ row.remark || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="上级-料号" width="130">
          <template #default="{ row }"><span class="tiny muted">{{ row.parentCode || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="96" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" plain @click.stop="open(row)">
              {{ row.status === '待检' ? '检验' : '查看' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <div class="panel-b" style="border-top:1px solid var(--line);background:#fafbfc">
      <div class="tiny muted2">
        检验过程与来料检验共用同一套判定内核（GB/T 2828.1 抽样 · 四态判定 · 缺点分级）；不合格同样自动生成异常单。
      </div>
    </div>
  </div>
</template>
