<script setup>
/* 手机壳：宽屏演示用；窄屏（真机）由 CSS 自动铺满，壳和侧栏隐藏 */
defineProps({
  label: { type: String, default: '现场作业 · 手机' }
})
</script>

<template>
  <div class="pad m-pad">
    <div class="notch" />
    <div class="screen m-screen">
      <div class="m-statusbar">
        <span class="m-sb-time">9:41</span>
        <span class="m-sb-right">
          <span class="m-sb-sig"><i /><i /><i /><i /></span>
          <span class="m-sb-5g">5G</span>
          <span class="m-sb-bat"><i /></span>
        </span>
      </div>
      <slot />
    </div>
  </div>
</template>
