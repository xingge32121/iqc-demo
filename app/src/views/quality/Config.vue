<script setup>
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import RowActions from '../../components/RowActions.vue'

const d = useDemo()

const GROUPS = ['外观检查', '尺寸检查', '电气性能', '机械性能', '标识与包装']

/* ---------------- 分类树 ---------------- */
function buildTree (parentId = null) {
  return d.categories
    .filter(c => c.parentId === parentId)
    .sort((a, b) => a.sort - b.sort)
    .map(c => {
      const kids = buildTree(c.id)
      return { ...c, children: kids.length ? kids : undefined }
    })
}
const tree = computed(() => buildTree(null))

function eff (cat) {
  const own = d.plans.find(p => p.categoryId === cat.id)
  const p = d.planFor(cat.id)
  return {
    own,
    items: p.items,
    version: p.version,
    inherited: p.from && p.from !== cat.id,
    fromName: p.from ? (d.categories.find(c => c.id === p.from) || {}).name : '',
    source: own ? own.source : 'none',
    iqc: own ? own.iqc : true,
    oqc: own ? own.oqc : true
  }
}

const rowClass = ({ row }) => {
  const e = eff(row)
  return e.own ? '' : 'child-row'
}

/* ---------------- 配置抽屉 ---------------- */
const drawer = ref(false)
const editing = ref(null)
const form = reactive({ source: 'explicit', items: [], iqc: true, oqc: true })

function openConfig (cat) {
  editing.value = cat
  const e = eff(cat)
  form.source = e.source === 'none' ? 'explicit' : e.source
  form.items = e.own ? [...e.own.items] : [...e.items.map(i => i.code)]
  form.iqc = e.iqc
  form.oqc = e.oqc
  drawer.value = true
}

const inheritedItems = computed(() => {
  if (!editing.value) return []
  const cat = editing.value
  const parent = d.categories.find(c => c.id === cat.parentId)
  if (!parent) return []
  return d.planFor(parent.id).items
})

function saveConfig () {
  const target = editing.value.id
  const patch = {
    source: form.source,
    items: form.source === 'inherit' ? [] : [...form.items],
    iqc: form.iqc,
    oqc: form.oqc
  }
  const plan = d.savePlan(target, patch)
  drawer.value = false
  ElMessage.success(`${editing.value.name} 的方案已保存，版本升级到 v${plan.version}（只影响之后开出的检验单）`)
}

/* ---------------- 检验项（只读引用，维护在「检验项目库」页） ---------------- */
const groupsOf = (g) => d.itemTemplates.filter(t => t.group === g)
</script>

<template>
  <div class="page-head">
    <h2>分类与方案配置</h2>
    <span class="desc">配置驱动检验：改一次方案，下一张检验单就是新的；已开出的单不受影响</span>
    <span class="spacer" />
    <span class="tiny muted2">配置来源：品质部（质量经理可编辑）</span>
    <el-button v-if="!d.can('config.edit')" size="small" type="warning" plain disabled>当前角色只读</el-button>
  </div>

  <!-- 分类 - 方案绑定 -->
  <div class="panel">
    <div class="panel-h">
      <b>产品分类 — 方案绑定</b>
      <span class="chip gray">共 {{ d.categories.length }} 个类目</span>
      <span class="spacer" />
      <span class="tiny muted2">显式绑定优先，未配置则向上继承</span>
    </div>
    <div class="panel-b flush">
      <el-table
        :data="tree" size="small" row-key="id" default-expand-all
        :tree-props="{ children: 'children' }" :row-class-name="rowClass"
      >
        <el-table-column label="分类" min-width="230">
          <template #default="{ row }">
            <span style="font-weight:500">{{ row.name }}</span>
            <span class="tiny muted2" style="margin-left:6px">{{ row.nameEn }}</span>
          </template>
        </el-table-column>
        <el-table-column label="绑定检验项" min-width="330">
          <template #default="{ row }">
            <template v-if="eff(row).items.length">
              <span v-for="it in eff(row).items" :key="it.code" class="chip" style="margin:1px 3px 1px 0">
                {{ it.name }}
              </span>
              <span v-if="eff(row).inherited" class="tiny muted2">（继承「{{ eff(row).fromName }}」）</span>
            </template>
            <span v-else class="tiny muted2">未配置</span>
          </template>
        </el-table-column>
        <el-table-column label="方案来源" width="140">
          <template #default="{ row }">
            <span v-if="eff(row).own && eff(row).source === 'inherit'" class="tiny warn-txt">
              继承「{{ (d.categories.find(c => c.id === row.parentId) || {}).name || '父级' }}」
            </span>
            <span v-else-if="eff(row).inherited" class="tiny warn-txt">继承「{{ eff(row).fromName }}」</span>
            <span v-else-if="eff(row).own" class="small">显式绑定</span>
            <span v-else class="tiny muted2">—</span>
          </template>
        </el-table-column>
        <el-table-column label="启用场景" width="140">
          <template #default="{ row }">
            <span v-if="eff(row).own" class="row-flex" style="gap:10px">
              <span><span class="chip" :class="{ lock: !eff(row).iqc }">IQC</span></span>
              <span><span class="chip" :class="{ lock: !eff(row).oqc }">OQC</span></span>
            </span>
            <span v-else class="tiny muted2">继承</span>
          </template>
        </el-table-column>
        <el-table-column label="版本" width="76">
          <template #default="{ row }">
            <span class="mono small">v{{ eff(row).version || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="产品数" width="72" align="right">
          <template #default="{ row }"><span class="muted">{{ row.productCount }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="82" fixed="right">
          <template #default="{ row }">
            <RowActions :actions="[{ key: 'config', label: '配置', icon: 'SetUp' }]" @command="openConfig(row)" />
          </template>
        </el-table-column>
      </el-table>
    </div>
    <div class="panel-b" style="border-top:1px solid var(--line);background:#fafbfc">
      <div class="tiny muted2">
        灰色行 = 自身未绑定，向上继承。继承行不能直接改，需要先解除继承 —— 这是为了避免同一颗料在两张单上按不同标准检验。
      </div>
    </div>
  </div>

  <!-- 检验项目库已拆到独立菜单「检验项目库」 -->

  <!-- 配置抽屉 -->
  <el-drawer v-model="drawer" :title="editing ? '配置方案 · ' + editing.name : ''" size="620px">
    <template v-if="editing">
      <div class="panel" style="margin-bottom:12px">
        <div class="panel-b">
          <div class="row-flex" style="margin-bottom:10px">
            <span class="small muted" style="width:70px">方案来源</span>
            <el-radio-group v-model="form.source" size="small">
              <el-radio-button value="explicit">显式绑定</el-radio-button>
              <el-radio-button value="inherit">继承父级</el-radio-button>
            </el-radio-group>
            <span v-if="form.source === 'inherit'" class="tiny warn-txt">
              跟随「{{ (d.categories.find(c => c.id === editing.parentId) || {}).name || '无父级' }}」
            </span>
          </div>
          <div class="row-flex">
            <span class="small muted" style="width:70px">启用场景</span>
            <el-checkbox v-model="form.iqc" label="IQC 来料检验" size="small" />
            <el-checkbox v-model="form.oqc" label="OQC 出货检验" size="small" />
          </div>
        </div>
      </div>

      <div v-if="form.source === 'inherit'" class="verdict" style="margin-bottom:10px">
        <div class="tiny">
          继承模式下不能单独修改检验项。当前从父级继承 <b>{{ inheritedItems.length }}</b> 项：
          <span v-for="i in inheritedItems" :key="i.code" class="chip" style="margin:2px 3px 0 0">{{ i.name }}</span>
        </div>
      </div>

      <template v-else>
        <div class="row-flex" style="margin-bottom:8px">
          <b class="small">勾选检验项</b>
          <span class="tiny muted2">已选 {{ form.items.length }} 项</span>
          <span class="spacer" style="flex:1" />
          <span class="tiny muted2">按分组显示，随时可加</span>
        </div>
        <el-checkbox-group v-model="form.items">
          <div v-for="g in GROUPS" :key="g" style="margin-bottom:10px">
            <div class="tiny muted2" style="margin-bottom:5px">{{ g }}</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <el-checkbox v-for="it in groupsOf(g)" :key="it.code" :value="it.code" :label="it.code" size="small" border>
                <span class="small">{{ it.name }}</span>
                <span class="tiny muted2" style="margin-left:4px">{{ it.std }}</span>
              </el-checkbox>
            </div>
          </div>
        </el-checkbox-group>
      </template>

      <div class="tiny muted2" style="margin-top:14px;line-height:1.9">
        保存后：方案版本 +1；已开出的检验单仍按原版本快照执行；下一张由到货匹配生成的检验单自动套用新方案。
      </div>
    </template>
    <template #footer>
      <el-button @click="drawer = false">取消</el-button>
      <el-button type="primary" @click="saveConfig">保存并升级版本</el-button>
    </template>
  </el-drawer>
</template>
