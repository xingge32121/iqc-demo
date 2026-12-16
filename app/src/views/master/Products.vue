<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'
import ProductThumb from '../../components/ProductThumb.vue'

const d = useDemo()
const kw = ref('')
const syncing = ref(false)

const rows = computed(() => d.products.filter(p => {
  const k = kw.value.trim()
  return !k || p.code.includes(k) || p.name.includes(k) || (p.brand || '').includes(k)
}))

const planOf = code => {
  const p = d.productsByCode[code]
  return d.planFor(p ? p.categoryId : null)
}

async function sync () {
  syncing.value = true
  await d.syncMaster()
  syncing.value = false
  ElMessage.success('产品主数据已同步（来源：ERP 物料档案）')
}
</script>

<template>
  <div class="page-head">
    <h2>产品</h2>
    <span class="desc">料号 + 类目 + 供货供应商，是到货匹配的三个锚点</span>
    <span class="spacer" />
    <el-input v-model="kw" size="small" placeholder="料号 / 名称 / 品牌" style="width:210px" clearable>
      <template #prefix><el-icon><Search /></el-icon></template>
    </el-input>
    <el-button size="small" :loading="syncing" @click="sync"><el-icon><Refresh /></el-icon> 同步 ERP</el-button>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="rows" size="small">
        <el-table-column label="图片" width="64" align="center">
          <template #default="{ row }">
            <ProductThumb :code="row.code" :src="row.image" :size="34" />
          </template>
        </el-table-column>
        <el-table-column label="料号" width="186">
          <template #default="{ row }"><span class="mono">{{ row.code }}</span></template>
        </el-table-column>
        <el-table-column label="产品名称" min-width="290">
          <template #default="{ row }">
            <div>{{ row.name }}</div>
            <div class="tiny muted2">{{ row.nameEn }}</div>
          </template>
        </el-table-column>
        <el-table-column label="分类" min-width="230">
          <template #default="{ row }">
            <span class="tiny">{{ d.categoryPath(row.categoryId) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="unit" label="单位" width="56" align="center" />
        <el-table-column prop="brand" label="品牌" width="88" />
        <el-table-column prop="source" label="来源" width="66" />
        <el-table-column prop="std" label="产品规格" width="80" />
        <el-table-column label="检验方案" width="132">
          <template #default="{ row }">
            <span class="tiny">
              {{ planOf(row.code).items.length }} 项
              <span class="muted2">· v{{ planOf(row.code).version }}</span>
            </span>
          </template>
        </el-table-column>
        <el-table-column label="供货供应商" min-width="190">
          <template #default="{ row }">
            <span v-for="c in row.supplierCodes" :key="c" class="chip" style="margin-right:3px">
              {{ (d.suppliersByCode[c] || {}).short || (d.suppliersByCode[c] || {}).name }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default>
            <RowActions :actions="[
              { key: 'view', label: '查看', icon: 'View' },
              { key: 'edit', label: '编辑', icon: 'Edit' }
            ]" />
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    「供货供应商」这一列很关键：同一个料号可能由 2~3 家供应，到货匹配时只在该供应商的采购订单行里找，避免张冠李戴。
  </div>
</template>
