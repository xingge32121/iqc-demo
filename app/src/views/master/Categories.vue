<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'

const d = useDemo()
const syncing = ref(false)

function buildTree (parentId = null, depth = 0) {
  return d.categories
    .filter(c => c.parentId === parentId)
    .sort((a, b) => a.sort - b.sort)
    .map(c => {
      const kids = buildTree(c.id, depth + 1)
      return { ...c, children: kids.length ? kids : undefined }
    })
}
const tree = computed(() => buildTree())
const total = computed(() => d.products.length)

async function sync () {
  syncing.value = true
  await d.syncMaster()
  syncing.value = false
  ElMessage.success('产品类目已同步（来源：ERP 商品分类）')
}
</script>

<template>
  <div class="page-head">
    <h2>产品类目</h2>
    <span class="desc">四级类目树来自 ERP；检验方案挂在类目上，产品自动继承</span>
    <span class="spacer" />
    <el-input placeholder="搜索类目" size="small" style="width:180px" disabled />
    <el-button size="small" :loading="syncing" @click="sync"><el-icon><Refresh /></el-icon> 同步 ERP</el-button>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table
        :data="tree" size="small" row-key="id" default-expand-all
        :tree-props="{ children: 'children' }"
      >
        <el-table-column label="分类名称" min-width="240">
          <template #default="{ row }">
            <span style="font-weight:500">{{ row.name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="nameEn" label="英文名称" min-width="300" />
        <el-table-column prop="productCount" label="产品数量" width="90" align="right" />
        <el-table-column label="层级" width="66" align="center">
          <template #default="{ row }">
            <span class="chip gray">L{{ row.level }}</span>
          </template>
        </el-table-column>
        <el-table-column label="检验方案" width="180">
          <template #default="{ row }">
            <template v-if="d.planFor(row.id).items.length">
              <span class="b b-ok">已绑定 {{ d.planFor(row.id).items.length }} 项</span>
              <span class="tiny muted2" style="margin-left:4px">v{{ d.planFor(row.id).version }}</span>
            </template>
            <span v-else class="tiny muted2">继承上级 / 未配置</span>
          </template>
        </el-table-column>
        <el-table-column prop="sort" label="排序" width="66" align="right" />
        <el-table-column label="状态" width="76" align="center">
          <template #default="{ row }"><span class="b b-ok">{{ row.status }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="88">
          <template #default>
            <RowActions :actions="[{ key: 'attr', label: '关联属性组', icon: 'SetUp' }]" />
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    当前 {{ total }} 个料号挂在 {{ d.categories.length }} 个类目下。类目一动，检验方案跟着动 —— 这就是"配置而不是写死表单"的意思。
  </div>
</template>
