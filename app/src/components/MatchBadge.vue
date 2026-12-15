<script setup>
import { computed } from 'vue'

const props = defineProps({
  level: { type: String, default: '' },
  status: { type: String, default: '' },
  score: { type: Number, default: null }
})

const lvClass = computed(() => {
  const l = props.level || ''
  if (l.startsWith('L1')) return 'lv lv1'
  if (l.startsWith('L2')) return 'lv lv2'
  if (l.startsWith('L3')) return 'lv lv3'
  if (l.startsWith('L4')) return 'lv lv4'
  return 'lv'
})
const stClass = computed(() => {
  if (props.status === '已匹配') return 'b b-ok'
  if (props.status === '需确认') return 'b b-warn'
  if (props.status === '待匹配') return 'b b-ng'
  return 'b b-gray'
})
</script>

<template>
  <span>
    <span v-if="level" :class="lvClass">{{ level }}<span v-if="score !== null" class="tiny"> {{ Math.round(score * 100) }}%</span></span>
    <span v-if="status" :class="stClass" style="margin-left:4px">{{ status }}</span>
  </span>
</template>
