<script setup>
/* 手机壳容器：把 PAD 竖屏作业放在笔记本投影上，左右对照更有说服力 */
</script>

<template>
  <div class="pad-wrap">
    <div class="pad">
      <div class="notch" />
      <div class="screen">
        <div class="pad-bar">
          <span class="logo" style="width:18px;height:18px;border-radius:4px;background:rgba(255,255,255,.2);display:grid;place-items:center;font-size:11px">Q</span>
          <b style="font-size:13px">现场作业 · PAD</b>
          <span style="flex:1" />
          <slot name="right" />
        </div>
        <div class="pad-body">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>
