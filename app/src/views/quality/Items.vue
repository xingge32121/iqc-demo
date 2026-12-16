<script setup>
import { reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'

const d = useDemo()

const GROUPS = ['外观检查', '尺寸检查', '电气性能', '机械性能', '标识与包装']
const openGroups = ref([...GROUPS])

/* ---------------- 检验项 ---------------- */
const itemDialog = ref(false)
const itemForm = reactive({
  name: '', group: '外观检查', type: 'bool', way: '目视', std: '', min: 0, max: 0,
  unit: 'mm', severity: 'MA', photo: false, code: ''
})
const isEdit = ref(false)

function openItem (it) {
  isEdit.value = !!it
  Object.assign(itemForm, it || {
    name: '', group: '外观检查', type: 'bool', way: '目视', std: '', min: 0, max: 0,
    unit: 'mm', severity: 'MA', photo: false, code: ''
  })
  itemDialog.value = true
}

function saveItem () {
  if (!itemForm.name) return ElMessage.warning('检验项名称必填')
  const payload = {
    name: itemForm.name, group: itemForm.group, type: itemForm.type, way: itemForm.way,
    std: itemForm.std, min: +itemForm.min, max: +itemForm.max, unit: itemForm.unit,
    severity: itemForm.severity, photo: itemForm.photo
  }
  if (isEdit.value) {
    d.updateTemplate(itemForm.code, payload)
    ElMessage.success('检验项已更新')
  } else {
    d.addTemplate(payload)
    ElMessage.success('检验项已添加')
  }
  itemDialog.value = false
}

const usedInPlans = (code) => d.plans.filter(p => (p.items || []).includes(code)).length
const groupsOf = (g) => d.itemTemplates.filter(t => t.group === g)

function delItem (it) {
  const n = usedInPlans(it.code)
  if (n) return ElMessage.warning(`已被 ${n} 个分类方案引用，请先到「分类与方案配置」解除绑定`)
  ElMessageBox.confirm(
    `删除检验项 ${it.code} ${it.name}？已开出的检验单是快照，不受影响。`,
    '删除检验项',
    { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
  ).then(() => {
    const r = d.deleteTemplate(it.code)
    if (r.ok) ElMessage.success('已删除')
  }).catch(() => {})
}

/* 操作列：统一进「···」 */
const itemActions = () => (d.can('config.edit')
  ? [{ key: 'edit', label: '编辑', icon: 'Edit' }, { key: 'del', label: '删除', icon: 'Delete', danger: true }]
  : [])
function onItemAction (k, row) {
  if (k === 'edit') openItem(row)
  else if (k === 'del') delItem(row)
}
</script>

<template>
  <div class="page-head">
    <h2>检验项目库</h2>
    <span class="desc">检验项主数据：方式、判定标准、等级、必须拍照/评论/评分；分类方案从这里引用</span>
    <span class="spacer" />
    <span class="tiny muted2">共 {{ d.itemTemplates.length }} 项 · 5 个分组</span>
    <el-button size="small" :disabled="!d.can('config.edit')" @click="openItem(null)">
      <el-icon><Plus /></el-icon> 添加检验项
    </el-button>
  </div>

  <div class="panel">
    <div class="panel-h">
      <b>检验项目库</b>
      <span class="chip gray">{{ d.itemTemplates.length }} 项</span>
      <span class="spacer" />
      <span class="tiny muted2">「被引用」= 有多少个分类方案绑定了它</span>
    </div>
    <div class="panel-b">
      <el-collapse v-model="openGroups">
        <el-collapse-item v-for="g in GROUPS" :key="g" :name="g">
          <template #title>
            <b style="font-size:13px">{{ g }}</b>
            <span class="chip gray" style="margin-left:8px">{{ groupsOf(g).length }} 项</span>
          </template>
          <el-table :data="groupsOf(g)" size="small">
            <el-table-column prop="code" label="编码" width="80">
              <template #default="{ row }"><span class="mono">{{ row.code }}</span></template>
            </el-table-column>
            <el-table-column prop="name" label="检验项" min-width="180" />
            <el-table-column prop="way" label="方式" width="86" />
            <el-table-column prop="std" label="判定标准" min-width="200">
              <template #default="{ row }">{{ row.std }}<span v-if="row.unit && row.type === 'num'" class="muted2">（{{ row.unit }}）</span></template>
            </el-table-column>
            <el-table-column label="等级" width="64" align="center">
              <template #default="{ row }">
                <span class="b" :class="row.severity === 'CR' ? 'b-ng' : row.severity === 'MA' ? 'b-warn' : 'b-info'" style="font-size:10px">{{ row.severity }}</span>
              </template>
            </el-table-column>
            <el-table-column label="必须评论" width="80" align="center">
              <template #default="{ row }"><el-checkbox :model-value="row.comment" size="small" disabled /></template>
            </el-table-column>
            <el-table-column label="必须评分" width="80" align="center">
              <template #default="{ row }"><el-checkbox :model-value="row.score" size="small" disabled /></template>
            </el-table-column>
            <el-table-column label="必须拍照" width="80" align="center">
              <template #default="{ row }"><el-checkbox :model-value="row.photo" size="small" disabled /></template>
            </el-table-column>
            <el-table-column label="被引用" width="70" align="center">
              <template #default="{ row }">
                <span class="tiny" :class="usedInPlans(row.code) ? 'muted' : 'muted2'">{{ usedInPlans(row.code) }} 处</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="108">
              <template #default="{ row }">
                <RowActions :actions="itemActions(row)" @command="k => onItemAction(k, row)" />
              </template>
            </el-table-column>
          </el-table>
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>

  <!-- 检验项编辑 -->
  <el-dialog v-model="itemDialog" :title="isEdit ? '编辑检验项' : '添加检验项'" width="560px">
    <el-form label-width="86px" size="small">
      <el-form-item label="检验项名称" required>
        <el-input v-model="itemForm.name" placeholder="如：插拔力" />
      </el-form-item>
      <el-form-item label="所属分组">
        <el-select v-model="itemForm.group" style="width:100%">
          <el-option v-for="g in GROUPS" :key="g" :label="g" :value="g" />
        </el-select>
      </el-form-item>
      <el-form-item label="检验方式">
        <el-select v-model="itemForm.way" style="width:100%" filterable allow-create>
          <el-option v-for="w in ['目视', '卡尺', '微欧计', '兆欧表', '拉力计', '扭力计', '通止规', '投影仪']" :key="w" :label="w" :value="w" />
        </el-select>
      </el-form-item>
      <el-form-item label="判定类型">
        <el-radio-group v-model="itemForm.type">
          <el-radio-button value="bool">目视/通止（合格/不合格）</el-radio-button>
          <el-radio-button value="num">计量（数值区间）</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="判定标准">
        <el-input v-model="itemForm.std" placeholder="如：15~45N / 8.00±0.10 / 无裂纹" />
      </el-form-item>
      <template v-if="itemForm.type === 'num'">
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
          <el-form-item label="下限"><el-input-number v-model="itemForm.min" controls-position="right" style="width:100%" /></el-form-item>
          <el-form-item label="上限"><el-input-number v-model="itemForm.max" controls-position="right" style="width:100%" /></el-form-item>
          <el-form-item label="单位"><el-input v-model="itemForm.unit" /></el-form-item>
        </div>
      </template>
      <el-form-item label="缺陷等级">
        <el-radio-group v-model="itemForm.severity">
          <el-radio-button value="CR">CR 致命</el-radio-button>
          <el-radio-button value="MA">MA 主要</el-radio-button>
          <el-radio-button value="MI">MI 次要</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="控制项">
        <el-checkbox v-model="itemForm.photo" label="必须拍照" size="small" />
        <el-checkbox :model-value="itemForm.comment" label="必须评论" size="small" @update:model-value="v => itemForm.comment = v" />
        <el-checkbox :model-value="itemForm.score" label="必须评分" size="small" @update:model-value="v => itemForm.score = v" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="itemDialog = false">取消</el-button>
      <el-button type="primary" @click="saveItem">保存</el-button>
    </template>
  </el-dialog>
</template>
