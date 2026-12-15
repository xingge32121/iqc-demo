<script setup>
import { computed } from 'vue'

/* 产品图片：优先真实图片，没有就用离线 SVG 占位图（不引外部资源，断网可用） */
const props = defineProps({
  code: { type: String, default: '' },
  src: { type: String, default: '' },
  size: { type: Number, default: 34 }
})

const COLORS = ['#0f766e', '#7c3aed', '#b45309', '#0369a1', '#be123c', '#4d7c0f']
const color = computed(() => {
  const key = (props.code || '?').split('-')[0]
  const n = [...key].reduce((a, c) => a + c.charCodeAt(0), 0)
  return COLORS[n % COLORS.length]
})
</script>

<template>
  <span
    class="pt"
    :style="{
      width: size + 'px', height: size + 'px',
      background: src ? '#fff' : color + '14',
      borderColor: src ? '#e2e8f0' : color + '33',
      color
    }"
    :title="code"
  >
    <img v-if="src" :src="src" class="pt-img" :alt="code" />
    <svg v-else viewBox="0 0 24 24" width="62%" height="62%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <circle cx="12" cy="12" r="5.2" />
      <path d="M12 6.8V3.6M12 20.4v-3.2M6.8 12H3.6M20.4 12h-3.2" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  </span>
</template>

<style scoped>
.pt {
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid; border-radius: 5px; flex: 0 0 auto; overflow: hidden;
}
.pt-img { width: 100%; height: 100%; object-fit: cover; display: block; }
</style>
