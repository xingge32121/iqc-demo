<script setup>
import { computed } from 'vue'
import { stateOf, STATES } from '../../domain/judge.js'

const props = defineProps({
  items: { type: Array, default: () => [] },
  vals: { type: Object, default: () => ({}) },
  folded: { type: Object, default: () => ({}) },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['open'])

const groups = computed(() => {
  const map = new Map()
  props.items.forEach(t => {
    if (!map.has(t.group)) map.set(t.group, [])
    map.get(t.group).push(t)
  })
  return [...map.entries()].map(([group, list], i) => ({
    group,
    list,
    total: list.length,
    done: list.filter(t => st(t)).length,
    open: !props.folded[group] && (i === 0 || !!props.folded['__all__'])
  }))
})

function st (t) {
  const v = props.vals[t.code]
  if (!v) return null
  return stateOf(t, v.value, v.state)
}
function meta (k) {
  return STATES.find(s => s.key === k) || { cls: '', label: '' }
}
function photosOf (code) {
  const v = props.vals[code]
  return (v && v.photos && v.photos.length) || (v && v.photo) || 0
}
function toggle (group) {
  props.folded[group] = !props.folded[group]
}
function expandAll () {
  const allOpen = groups.value.every(g => g.open)
  Object.keys(props.folded).forEach(k => delete props.folded[k])
  if (!allOpen) props.folded['__all__'] = true
}
</script>

<template>
  <div class="m-hint">
    <span>点击项目录入实测值，<b>长按相机可调相册</b></span>
    <button class="m-linkbtn" @click="expandAll">展开全部</button>
  </div>

  <div class="m-group" v-for="g in groups" :key="g.group">
    <button class="m-group-h" @click="toggle(g.group)">
      <span class="m-caret" :class="{ open: g.open }">▸</span>
      <b>{{ g.group }}</b>
      <span class="m-group-n">({{ g.total }})</span>
      <span class="m-group-bar"><i :style="{ width: (g.done / g.total * 100) + '%' }" /></span>
      <span class="m-group-done">{{ g.done }}/{{ g.total }}</span>
    </button>

    <div v-if="g.open" class="m-group-b">
      <button
        v-for="t in g.list" :key="t.code"
        class="m-row" :class="[st(t) || '', { ro: disabled }]"
        @click="emit('open', t.code)"
      >
        <span class="m-dot" :class="st(t) || 'none'">
          <template v-if="st(t) === 'pass'">✓</template>
          <template v-else-if="st(t) === 'fail'">✕</template>
          <template v-else-if="st(t) === 'pending'">◐</template>
          <template v-else-if="st(t) === 'na'">⊘</template>
        </span>
        <span class="m-row-main">
          <span class="m-row-name">
            {{ t.name }}
            <b class="m-sev" :class="t.severity">{{ t.severity }}</b>
            <em v-if="st(t)" class="m-state-txt" :class="st(t)">{{ meta(st(t)).label }}</em>
          </span>
          <span class="m-row-std">{{ t.std }}<i v-if="t.unit"> · {{ t.unit }}</i></span>
        </span>
        <span v-if="t.photo" class="m-cam" :class="{ done: photosOf(t.code) }" title="必须拍照">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M3 8.5h3l1.5-2h9L18 8.5h3v10H3z" stroke-linejoin="round" />
            <circle cx="12" cy="13" r="3.2" />
          </svg>
          <i v-if="!photosOf(t.code)" class="m-cam-req">!</i>
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.m-hint {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 7px 12px; font-size: 11px; color: #b45309;
  background: #fff8ec; border-bottom: 1px solid #f6e3c5;
}
.m-hint b { font-weight: 600; }
.m-linkbtn { border: 0; background: none; color: #0f766e; font-size: 11px; padding: 0; }

.m-group { background: #fff; border-bottom: 1px solid #eef2f6; }
.m-group-h {
  width: 100%; display: flex; align-items: center; gap: 6px;
  padding: 12px 12px; background: #fff; border: 0; text-align: left;
  font-size: 13px; color: #1e293b;
}
.m-group-h b { font-weight: 600; }
.m-group-n { color: #94a3b8; font-size: 11px; }
.m-caret { color: #94a3b8; font-size: 10px; transition: transform .15s; }
.m-caret.open { transform: rotate(90deg); }
.m-group-bar { flex: 1; height: 4px; border-radius: 3px; background: #eef2f6; overflow: hidden; margin: 0 6px; }
.m-group-bar i { display: block; height: 100%; background: #0f766e; border-radius: 3px; transition: width .2s; }
.m-group-done { font-size: 11px; color: #64748b; min-width: 26px; text-align: right; }
.m-group-b { background: #fbfcfd; border-top: 1px solid #f1f5f8; }

.m-row {
  width: 100%; display: flex; align-items: center; gap: 8px;
  padding: 11px 12px; background: #fff; border: 0; border-bottom: 1px solid #f1f5f8;
  text-align: left;
}
.m-row:last-child { border-bottom: 0; }
.m-row:active { background: #f2f7f6; }
.m-row.ro { opacity: .92; }
.m-row.fail { background: #fff7f7; }
.m-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.m-row-name { font-size: 13px; color: #1e293b; display: flex; align-items: center; gap: 5px; }
.m-row-std { font-size: 11px; color: #94a3b8; }
.m-row-std i { font-style: normal; }
.m-state-txt { font-style: normal; font-size: 10px; padding: 0 5px; line-height: 15px; border-radius: 2px; }
.m-state-txt.pass { color: #15803d; background: #eaf6ee; }
.m-state-txt.fail { color: #b91c1c; background: #fdecec; }
.m-state-txt.pending { color: #b45309; background: #fff4e5; }
.m-state-txt.na { color: #64748b; background: #f1f5f9; }

.m-sev {
  font-size: 9px; font-weight: 700; padding: 0 4px; line-height: 14px; border-radius: 2px;
  color: #fff; background: #94a3b8;
}
.m-sev.CR { background: #dc2626; }
.m-sev.MA { background: #ea580c; }
.m-sev.MI { background: #f59e0b; }

.m-dot {
  width: 20px; height: 20px; flex: 0 0 20px; border-radius: 50%;
  display: grid; place-items: center; font-size: 11px; font-weight: 700;
  border: 1.5px solid #d8e0e8; color: transparent; background: #fff;
}
.m-dot.pass { border-color: #16a34a; background: #16a34a; color: #fff; }
.m-dot.fail { border-color: #dc2626; background: #dc2626; color: #fff; }
.m-dot.pending { border-color: #f59e0b; background: #fef3e2; color: #b45309; }
.m-dot.na { border-color: #cbd5e1; background: #f1f5f9; color: #64748b; }

.m-cam { position: relative; width: 26px; height: 26px; display: grid; place-items: center; color: #c3ccd6; }
.m-cam.done { color: #0f766e; }
.m-cam-req {
  position: absolute; top: -1px; right: -1px; width: 12px; height: 12px; border-radius: 50%;
  background: #dc2626; color: #fff; font-size: 9px; font-style: normal; line-height: 12px; text-align: center;
}
</style>
