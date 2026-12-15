<script setup>
import { computed, ref } from 'vue'
import { DEFECT_CATS } from '../../domain/judge.js'

const props = defineProps({
  defects: { type: Array, default: () => [] },
  items: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
})

const adding = ref(false)
const form = ref({ category: 'major', desc: '', affectedQty: 1, itemCode: '' })

const summary = computed(() => DEFECT_CATS.map(c => {
  const list = props.defects.filter(x => x.category === c.key)
  return { ...c, records: list.length, affected: list.reduce((n, x) => n + (Number(x.affectedQty) || 0), 0) }
}))

const totalAffected = computed(() => props.defects
  .filter(x => x.category !== 'cosmetic')
  .reduce((n, x) => n + (Number(x.affectedQty) || 0), 0))

function cat (key) {
  return DEFECT_CATS.find(c => c.key === key) || { label: '', color: '#94a3b8' }
}

function open () {
  if (props.disabled) return
  adding.value = true
  form.value = { category: 'major', desc: '', affectedQty: 1, itemCode: '' }
}

function save () {
  if (!form.value.desc.trim()) return
  props.defects.push({
    id: 'DF' + Date.now().toString(36),
    category: form.value.category,
    desc: form.value.desc.trim(),
    qty: 1,
    affectedQty: Number(form.value.affectedQty) || 1,
    itemCode: form.value.itemCode
  })
  adding.value = false
}

function del (i) {
  props.defects.splice(i, 1)
}
</script>

<template>
  <div class="m-def">
    <div class="m-def-sum">
      <div v-for="c in summary" :key="c.key" class="m-def-cell">
        <span class="m-def-dot" :style="{ background: c.color }" />
        <div class="m-def-k">{{ c.label }}</div>
        <div class="m-def-v">{{ c.records }}<small> 条</small></div>
        <div class="m-def-a">{{ c.affected }} 件</div>
      </div>
    </div>

    <div class="m-def-bar">
      <span>不良产品数 <b>{{ totalAffected }}</b> 件（不含建议性）</span>
      <button v-if="!disabled" class="m-def-add" @click="open">+ 添加缺点</button>
    </div>

    <div v-if="!defects.length" class="m-def-empty">
      还没有缺点记录<br>
      <span>判 NG 的项目建议在这里登记，提交流程会自动汇总</span>
    </div>

    <div v-for="(x, i) in defects" :key="x.id || i" class="m-def-item">
      <span class="m-def-dot" :style="{ background: cat(x.category).color }" />
      <div class="m-def-main">
        <div class="m-def-desc">{{ x.desc }}</div>
        <div class="m-def-meta">
          {{ cat(x.category).label }} · {{ cat(x.category).en }}
          <template v-if="x.itemCode"> · {{ x.itemCode }}</template>
          · 影响 {{ x.affectedQty }} 件
        </div>
      </div>
      <button v-if="!disabled" class="m-def-del" @click="del(i)">×</button>
    </div>

    <!-- 新增表单 -->
    <div v-if="adding" class="m-def-form">
      <div class="m-form-t">新增缺点</div>
      <div class="m-cats">
        <button
          v-for="c in DEFECT_CATS" :key="c.key"
          class="m-cat" :class="{ on: form.category === c.key }"
          :style="form.category === c.key ? { borderColor: c.color, color: c.color, background: c.color + '14' } : {}"
          @click="form.category = c.key"
        >{{ c.label }}</button>
      </div>
      <input v-model="form.desc" class="m-inp" placeholder="缺点描述，如：接触电阻超差，实测 7.8mΩ">
      <div class="m-form-row">
        <span>受影响数量</span>
        <input v-model.number="form.affectedQty" class="m-inp num" type="number" min="1">
        <span class="m-unit">件</span>
      </div>
      <select v-model="form.itemCode" class="m-inp">
        <option value="">不关联检验项</option>
        <option v-for="t in items" :key="t.code" :value="t.code">{{ t.name }}</option>
      </select>
      <div class="m-form-btns">
        <button class="m-btn ghost" @click="adding = false">取消</button>
        <button class="m-btn primary" :disabled="!form.desc.trim()" @click="save">保存缺点</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.m-def { padding: 10px 0 14px; }
.m-def-sum { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 0 10px 10px; }
.m-def-cell { background: #fff; border: 1px solid #eef2f6; border-radius: 6px; padding: 8px 6px; text-align: center; }
.m-def-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
.m-def-k { font-size: 10.5px; color: #64748b; margin-top: 3px; }
.m-def-v { font-size: 16px; font-weight: 700; color: #1e293b; line-height: 1.2; }
.m-def-v small { font-size: 10px; font-weight: 400; color: #94a3b8; }
.m-def-a { font-size: 10px; color: #a8b3bf; }

.m-def-bar {
  display: flex; align-items: center; gap: 8px; padding: 8px 12px;
  background: #f7fafb; border-top: 1px solid #eef2f6; border-bottom: 1px solid #eef2f6;
  font-size: 11.5px; color: #475569;
}
.m-def-bar b { color: #dc2626; }
.m-def-add {
  margin-left: auto; border: 1px solid #0f766e; color: #0f766e; background: #fff;
  border-radius: 14px; font-size: 11px; padding: 3px 10px;
}

.m-def-empty { padding: 34px 20px; text-align: center; font-size: 12px; color: #94a3b8; line-height: 1.9; }
.m-def-empty span { font-size: 11px; color: #b6c0cb; }

.m-def-item {
  display: flex; align-items: flex-start; gap: 8px; background: #fff;
  padding: 10px 12px; border-bottom: 1px solid #f1f5f8;
}
.m-def-item .m-def-dot { margin-top: 5px; }
.m-def-main { flex: 1; min-width: 0; }
.m-def-desc { font-size: 12.5px; color: #1e293b; line-height: 1.5; }
.m-def-meta { font-size: 10.5px; color: #94a3b8; margin-top: 3px; }
.m-def-del { border: 0; background: none; color: #b6c0cb; font-size: 16px; line-height: 1; padding: 0 2px; }

.m-def-form { background: #fff; margin: 10px; border: 1px solid #e2e8ef; border-radius: 6px; padding: 10px; }
.m-form-t { font-size: 12.5px; font-weight: 600; margin-bottom: 8px; }
.m-cats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-bottom: 8px; }
.m-cat {
  border: 1px solid #dfe6ec; background: #fbfcfd; border-radius: 4px; font-size: 11px;
  padding: 6px 0; color: #64748b;
}
.m-inp {
  width: 100%; border: 1px solid #dfe6ec; border-radius: 4px; padding: 7px 9px;
  font-size: 12px; font-family: inherit; background: #fbfcfd; outline: none; margin-bottom: 7px;
  color: #1e293b;
}
.m-inp.num { width: 80px; text-align: center; }
.m-form-row { display: flex; align-items: center; gap: 7px; font-size: 11.5px; color: #64748b; margin-bottom: 7px; }
.m-unit { font-size: 11px; color: #94a3b8; }
.m-form-btns { display: grid; grid-template-columns: 1fr 1.6fr; gap: 7px; margin-top: 4px; }
.m-btn { height: 34px; border-radius: 4px; font-size: 12.5px; border: 1px solid #dfe6ec; background: #fff; color: #475569; }
.m-btn.primary { background: #0f766e; border-color: #0f766e; color: #fff; }
.m-btn.primary:disabled { opacity: .45; }
</style>
