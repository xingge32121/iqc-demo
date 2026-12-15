<script setup>
import { reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../store/demo.js'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue'])
const d = useDemo()

const srcPick = reactive({})
watch(() => props.modelValue, v => {
  if (!v) return
  d.pendingSourceConfirm.forEach(dv => { srcPick[dv.no] = srcPick[dv.no] || '供应商送货' })
})

function confirmSource (dv) {
  const t = srcPick[dv.no]
  d.confirmSource(dv.no, t)
  ElMessage.success(t === '供应商送货' ? '已确认为供应商送货，可进入匹配' : '已确认来源：' + t)
  if (!d.pendingSourceConfirm.length) emit('update:modelValue', false)
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="来源待确认"
    width="620px"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="tiny muted2" style="margin-bottom:8px">
      仓库拿不准是供应商来料、客户退货还是其他物料时先登记为「待确认」，由采购在这里确认来源。
    </div>
    <el-table :data="d.pendingSourceConfirm" size="small">
      <el-table-column label="收货单号" width="126">
        <template #default="{ row }"><span class="mono tiny">{{ row.no }}</span></template>
      </el-table-column>
      <el-table-column label="纸单单位" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">{{ row.sourceName || row.supplierText || '—' }}</template>
      </el-table-column>
      <el-table-column prop="receiver" label="收料员" width="70" />
      <el-table-column label="来源类型" width="140">
        <template #default="{ row }">
          <el-select v-model="srcPick[row.no]" size="small">
            <el-option label="供应商送货" value="供应商送货" />
            <el-option label="客户退货" value="客户退货" />
            <el-option label="其他物料" value="其他物料" />
          </el-select>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="76">
        <template #default="{ row }">
          <el-button size="small" type="primary" plain @click="confirmSource(row)">确认</el-button>
        </template>
      </el-table-column>
      <template #empty><div class="center muted" style="padding:24px">没有待确认的来源</div></template>
    </el-table>
  </el-dialog>
</template>
