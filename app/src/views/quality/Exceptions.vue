<script setup>
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'
import TraceTimeline from '../../components/TraceTimeline.vue'

const d = useDemo()
const tab = ref('待处理')
const drawer = ref(false)
const current = ref(null)
const disposeDialog = ref(false)
const form = reactive({ disposition: '', conclusion: '', measure: '', remark: '' })

const rows = computed(() => d.exceptions.filter(e => {
  if (tab.value === '待处理') return e.conclusion !== '已闭环'
  if (tab.value === '已闭环') return e.conclusion === '已闭环'
  return true
}))

const counts = computed(() => ({
  open: d.exceptions.filter(e => e.conclusion !== '已闭环').length,
  closed: d.exceptions.filter(e => e.conclusion === '已闭环').length,
  all: d.exceptions.length
}))

function open (row) {
  current.value = row
  drawer.value = true
}

function openDispose (row) {
  current.value = row
  drawer.value = false
  form.disposition = row.disposition && row.disposition !== '待定' ? row.disposition : '让步接收'
  form.conclusion = '已闭环'
  form.measure = row.measure && row.measure !== '待定' ? row.measure : ''
  form.remark = row.remark || ''
  disposeDialog.value = true
}

function saveDispose () {
  if (!form.measure) return ElMessage.warning('请填写处理措施，异常闭环必须留痕')
  d.disposeException(current.value.no, { ...form })
  disposeDialog.value = false
  ElMessage.success(`异常 ${current.value.no} 已处置：${form.disposition} / ${form.conclusion}`)
}

const sevCls = s => ({ CR: 'b-ng', MA: 'b-warn', MI: 'b-info' }[s] || 'b-gray')
const concCls = c => (c === '已闭环' ? 'b-ok' : 'b-warn')

/* 操作列：统一进「···」 */
const rowActions = () => (d.can('exception.dispose')
  ? [{ key: 'dispose', label: '处置', icon: 'EditPen' }]
  : [])
</script>

<template>
  <div class="page-head">
    <h2>异常台账</h2>
    <span class="desc">IQC 判不合格自动生成 · 处置结论回写批次状态</span>
    <span class="spacer" />
    <el-radio-group v-model="tab" size="small">
      <el-radio-button value="待处理">待处理 {{ counts.open }}</el-radio-button>
      <el-radio-button value="已闭环">已闭环 {{ counts.closed }}</el-radio-button>
      <el-radio-button value="全部">全部 {{ counts.all }}</el-radio-button>
    </el-radio-group>
    <el-button size="small" @click="() => ElMessage.info('演示版：导出为 Excel 的按钮位')">导出</el-button>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="rows" size="small" @row-click="open" style="cursor:pointer">
        <el-table-column type="index" label="序号" width="52" />
        <el-table-column label="异常单号" width="132">
          <template #default="{ row }"><span class="mono link">{{ row.no }}</span></template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="58" />
        <el-table-column prop="date" label="日期" width="94" />
        <el-table-column label="品名" width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ (d.productsByCode[row.productCode] || {}).name }}</template>
        </el-table-column>
        <el-table-column label="料号" width="150">
          <template #default="{ row }"><span class="mono tiny">{{ row.productCode }}</span></template>
        </el-table-column>
        <el-table-column prop="orderNo" label="订单编号" width="132">
          <template #default="{ row }"><span class="mono tiny">{{ row.orderNo }}</span></template>
        </el-table-column>
        <el-table-column prop="orderQty" label="订单数" width="70" align="right" />
        <el-table-column prop="inspQty" label="检验数" width="70" align="right" />
        <el-table-column label="异常数" width="70" align="right">
          <template #default="{ row }"><span class="ng-txt">{{ row.defectQty }}</span></template>
        </el-table-column>
        <el-table-column prop="rate" label="不良率" width="72" align="right" />
        <el-table-column prop="desc" label="异常情况描述" min-width="300" show-overflow-tooltip />
        <el-table-column prop="stage" label="发生阶段" width="90" />
        <el-table-column label="异常属性" width="80">
          <template #default="{ row }"><span class="b" :class="sevCls(row.severity)">{{ row.severity }}</span></template>
        </el-table-column>
        <el-table-column prop="owner" label="责任人" width="76" />
        <el-table-column prop="measure" label="处理措施" width="200" show-overflow-tooltip />
        <el-table-column prop="disposition" label="处理方式" width="92" />
        <el-table-column label="处理结论" width="90">
          <template #default="{ row }"><span class="b" :class="concCls(row.conclusion)">{{ row.conclusion }}</span></template>
        </el-table-column>
        <el-table-column prop="inspector" label="检查人" width="76" />
        <el-table-column label="供应商" width="150" show-overflow-tooltip>
          <template #default="{ row }">
            <span>{{ (d.suppliersByCode[row.supplierCode] || {}).name || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="备注" width="150" show-overflow-tooltip>
          <template #default="{ row }"><span class="tiny muted2">{{ row.remark || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <RowActions :actions="rowActions(row)" @command="openDispose(row)" />
          </template>
        </el-table-column>
        <template #empty>
          <div class="center muted" style="padding:30px">
            暂无数据 —— 到「入库检验」检一条不合格，此处自动生成
          </div>
        </template>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    异常单不是手工填的：检验一判不合格，异常单号、不良率、批次信息、供应商自动带出。这就是"数据一次录入、处处复用"。
  </div>

  <!-- 追溯抽屉 -->
  <el-drawer v-model="drawer" :title="current ? '异常追溯 · ' + current.no : ''" size="620px">
    <template v-if="current">
      <div class="verdict" :class="current.conclusion === '已闭环' ? 'ok' : 'ng'" style="margin-bottom:12px">
        <el-icon><WarningFilled /></el-icon>
        <div style="flex:1">
          <div style="font-weight:600">{{ current.desc }}</div>
          <div class="tiny muted" style="margin-top:3px">
            不良率 {{ current.rate }} · 等级 {{ current.severity }} · 处置 {{ current.disposition }} · {{ current.conclusion }}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-h"><b>全链路追溯</b><span class="spacer" /><span class="tiny muted2">{{ current.source === 'OQC' ? '订单 → 检验 → 异常' : '供应商 → 订单 → 送货 → 检验 → 异常' }}</span></div>
        <div class="panel-b"><TraceTimeline :exception="current" /></div>
      </div>

      <div v-if="d.traceOf(current).delivery" class="panel">
        <div class="panel-h"><b>当时到货的送货单</b></div>
        <div class="panel-b small" style="line-height:1.9">
          <div>收货单号 <span class="mono">{{ d.traceOf(current).delivery.no }}</span> · 供应商单号 {{ d.traceOf(current).delivery.supplierNoteNo || '未填写' }}</div>
          <div>供应商 <b>{{ d.traceOf(current).delivery.supplierText }}</b></div>
          <div>本行货品 <b>{{ (d.productsByCode[current.productCode] || {}).name }}</b></div>
          <div class="tiny muted2" style="margin-top:4px">
            照片：{{ d.traceOf(current).delivery.photo ? '已存档（可点开查看原图）' : '本单未上传照片 —— 演示版用电子单据替代' }}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-h"><b>检验明细</b></div>
        <div class="panel-b flush">
          <el-table :data="(d.traceOf(current).iqc || {}).items || []" size="small">
            <el-table-column prop="name" label="检验项" min-width="140" />
            <el-table-column prop="std" label="标准" min-width="130" />
            <el-table-column prop="value" label="实测" width="88">
              <template #default="{ row }">
                <span :class="row.ok === false ? 'ng-txt' : row.ok ? 'ok-txt' : 'muted2'">{{ row.value || '—' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="判定" width="72">
              <template #default="{ row }">
                <span v-if="row.ok === false" class="b b-ng">NG</span>
                <span v-else-if="row.ok" class="b b-ok">OK</span>
                <span v-else class="muted2">—</span>
              </template>
            </el-table-column>
            <el-table-column prop="severity" label="等级" width="56" align="center" />
          </el-table>
        </div>
      </div>

      <div class="row-flex" v-if="current.conclusion !== '已闭环'">
        <el-button type="primary" :disabled="!d.can('exception.dispose')" @click="openDispose(current)">处置并闭环</el-button>
        <span class="tiny muted2">质量经理及以上角色可处置</span>
      </div>
    </template>
  </el-drawer>

  <!-- 处置弹窗 -->
  <el-dialog v-model="disposeDialog" title="异常处置" width="560px">
    <el-form label-width="86px" size="small">
      <el-form-item label="处理方式">
        <el-radio-group v-model="form.disposition">
          <el-radio-button value="让步接收">让步接收</el-radio-button>
          <el-radio-button value="挑选使用">挑选使用</el-radio-button>
          <el-radio-button value="退货">退货</el-radio-button>
          <el-radio-button value="换货">换货</el-radio-button>
          <el-radio-button value="返工">返工</el-radio-button>
          <el-radio-button value="隔离待处理">隔离待处理</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="处理结论">
        <el-radio-group v-model="form.conclusion">
          <el-radio-button value="已闭环">已闭环</el-radio-button>
          <el-radio-button value="跟进中">跟进中</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="处理措施" required>
        <el-input v-model="form.measure" type="textarea" :rows="3" placeholder="如：供应商 8D 报告已提交，后续 3 批加严检验至 C=0" />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="form.remark" placeholder="选填，如：已通知客户、需补发 2 件" />
      </el-form-item>
    </el-form>
    <div class="tiny muted2">
      处置结论会回写批次状态：退货 → 批次退单；让步接收 → 批次放行但保留标识；挑选使用 → 冻结数量拆分。
    </div>
    <template #footer>
      <el-button @click="disposeDialog = false">取消</el-button>
      <el-button type="primary" @click="saveDispose">确认处置</el-button>
    </template>
  </el-dialog>
</template>
