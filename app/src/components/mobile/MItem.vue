<script setup>
import { computed, ref } from 'vue'
import { judge, stateOf, STATES } from '../../domain/judge.js'

const props = defineProps({
  item: { type: Object, required: true },
  val: { type: Object, required: true },
  index: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  disabled: { type: Boolean, default: false },
  saved: { type: Boolean, default: false }
})
const emit = defineEmits(['prev', 'next', 'back'])

const fileRef = ref(null)

const cur = computed(() => stateOf(props.item, props.val.value, props.val.state))
const live = computed(() => judge(props.item, props.val.value))
const isNum = computed(() => props.item.type === 'num')
const needPhoto = computed(() => !!props.item.photo)
const photoMissing = computed(() => needPhoto.value && !(props.val.photos || []).length)
const canPass = computed(() => !isNum.value || props.val.value !== '')

function setValue (e) {
  props.val.value = e.target.value
  /* 手输了新数就回到自动判定，别让旧的「待定」粘住 */
  props.val.state = null
}

function setState (key) {
  if (props.disabled) return
  if (key === 'pass') {
    if (!canPass.value) return
    if (photoMissing.value) return
    props.val.state = 'pass'
    if (props.item.type === 'bool') props.val.value = 'OK'
  } else if (key === 'fail') {
    props.val.state = 'fail'
    if (props.item.type === 'bool') props.val.value = 'NG'
  } else {
    props.val.state = key
  }
}

function pickPhoto (e) {
  const f = e.target.files && e.target.files[0]
  if (!f) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      const max = 620
      const sc = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * sc)
      c.height = Math.round(img.height * sc)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      push(c.toDataURL('image/jpeg', 0.62))
    }
    img.src = reader.result
  }
  reader.readAsDataURL(f)
  e.target.value = ''
}

function samplePhoto () {
  const c = document.createElement('canvas')
  c.width = 360
  c.height = 240
  const g = c.getContext('2d')
  const grd = g.createLinearGradient(0, 0, 360, 240)
  grd.addColorStop(0, '#e3f1ef')
  grd.addColorStop(1, '#c9e0dd')
  g.fillStyle = grd
  g.fillRect(0, 0, 360, 240)
  g.strokeStyle = '#9fc4c0'
  g.lineWidth = 2
  g.strokeRect(14, 14, 332, 212)
  g.fillStyle = '#0f766e'
  g.font = 'bold 20px "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  g.fillText(props.item.name, 180, 110)
  g.fillStyle = '#5b7a77'
  g.font = '13px "Microsoft YaHei", sans-serif'
  g.fillText('现场照片 · 示例', 180, 138)
  push(c.toDataURL('image/jpeg', 0.7))
}

function push (url) {
  if (!Array.isArray(props.val.photos)) props.val.photos = []
  props.val.photos.push(url)
  props.val.photo = true
}

function delPhoto (i) {
  props.val.photos.splice(i, 1)
  props.val.photo = props.val.photos.length > 0
}

function onKey (e) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (props.index < props.total - 1) emit('next')
    else emit('back')
  }
}
</script>

<template>
  <div class="m-sheet">
    <div class="m-sheet-h">
      <button class="m-iconbtn" @click="emit('back')">←</button>
      <span class="m-sheet-title">{{ item.name }}</span>
      <button class="m-iconbtn" :disabled="index === 0" @click="emit('prev')">‹</button>
      <span class="m-sheet-idx">{{ index + 1 }}/{{ total }}</span>
      <button class="m-iconbtn" :disabled="index >= total - 1" @click="emit('next')">›</button>
    </div>

    <div class="m-sheet-body">
      <div class="m-sheet-card">
        <div class="m-sheet-name">
          {{ item.name }}
          <b class="m-sev" :class="item.severity">{{ item.severity }}</b>
          <span class="m-sheet-way">{{ item.way }}</span>
        </div>
        <div class="m-sheet-std">
          判定标准：<b>{{ item.std }}</b>
          <span v-if="item.unit" class="muted2">（{{ item.unit }}）</span>
        </div>
        <div class="m-sheet-code">{{ item.code }} · {{ item.group }}</div>
      </div>

      <!-- 实测值 -->
      <div class="m-sheet-block">
        <div class="m-block-t">实测值 <span v-if="saved" class="m-saved">✓ 已自动保存</span></div>
        <div v-if="isNum" class="m-num">
          <input
            class="m-num-in" :value="val.value" inputmode="decimal"
            :placeholder="`${item.min ?? ''} ~ ${item.max ?? ''}`"
            :disabled="disabled" @input="setValue" @keyup="onKey"
          >
          <span class="m-num-unit">{{ item.unit }}</span>
        </div>
        <div v-else class="m-bool">
          <button class="m-bool-btn ok" :class="{ on: cur === 'pass' }" :disabled="disabled || photoMissing" @click="setState('pass')">合格</button>
          <button class="m-bool-btn ng" :class="{ on: cur === 'fail' }" :disabled="disabled" @click="setState('fail')">不合格</button>
        </div>
        <div v-if="live.ok === false" class="m-sheet-ng">
          <template v-if="isNum">⚠ 超差：{{ val.value }}{{ item.unit }} 不在 {{ item.std }} 范围内</template>
          <template v-else>⚠ 判定不合格，请填写评论说明现象</template>
        </div>
        <div v-else-if="live.ok === true" class="m-sheet-ok">✓ 合格</div>
        <div v-if="photoMissing" class="m-sheet-warn">
          该项必须拍照留证，拍照前不能判「合格」
        </div>
      </div>

      <!-- 备注 -->
      <div class="m-sheet-block">
        <div class="m-block-t">评论</div>
        <textarea
          v-model="val.comment" class="m-textarea" maxlength="1000"
          placeholder="填写实测情况、复测次数、异常现象…" :disabled="disabled"
        />
        <div class="m-count">{{ (val.comment || '').length }}/1000</div>
      </div>

      <!-- 图片 -->
      <div class="m-sheet-block">
        <div class="m-block-t">
          图片备注
          <span class="m-block-sub">{{ (val.photos || []).length }} 张</span>
        </div>
        <div class="m-photos">
          <div v-for="(p, i) in (val.photos || [])" :key="i" class="m-photo">
            <img :src="p" alt="">
            <button v-if="!disabled" class="m-photo-del" @click="delPhoto(i)">×</button>
          </div>
          <button v-if="!disabled" class="m-photo-add" @click="fileRef.click()">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M3 8.5h3l1.5-2h9L18 8.5h3v10H3z" stroke-linejoin="round" />
              <circle cx="12" cy="13" r="3.2" />
            </svg>
            <span>拍照</span>
          </button>
        </div>
        <div v-if="!disabled" class="m-photo-tip">
          手机上点「拍照」直接调相机；演示可点
          <button class="m-linkbtn" @click="samplePhoto">用示例图</button>
        </div>
        <input ref="fileRef" type="file" accept="image/*" capture="environment" style="display:none" @change="pickPhoto">
      </div>
    </div>

    <!-- 四态操作条 -->
    <div class="m-states">
      <button
        v-for="s in STATES" :key="s.key"
        class="m-state-btn" :class="[s.cls, { on: cur === s.key }]"
        :disabled="disabled || (s.key === 'pass' && (!canPass || photoMissing))"
        @click="setState(s.key)"
      >
        <span class="m-state-cn">{{ s.label }}</span>
        <span class="m-state-en">{{ s.en }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.m-sheet { display: flex; flex-direction: column; height: 100%; background: #f2f5f7; }
.m-sheet-h {
  display: flex; align-items: center; gap: 4px; padding: 6px 8px;
  background: #fff; border-bottom: 1px solid #e8edf2;
}
.m-iconbtn {
  width: 28px; height: 28px; border: 0; background: none; font-size: 18px; color: #64748b;
  border-radius: 4px; line-height: 1;
}
.m-iconbtn:disabled { opacity: .3; }
.m-sheet-title { flex: 1; text-align: center; font-size: 13px; font-weight: 600; }
.m-sheet-idx { font-size: 11px; color: #94a3b8; margin: 0 2px; }

.m-sheet-body { flex: 1; overflow: auto; padding: 10px; }
.m-sheet-card { background: #fff; border-radius: 6px; padding: 11px 12px; margin-bottom: 9px; }
.m-sheet-name { font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.m-sheet-way { margin-left: auto; font-size: 11px; font-weight: 400; color: #94a3b8; }
.m-sheet-std { font-size: 12px; color: #475569; margin-top: 6px; }
.m-sheet-code { font-size: 10.5px; color: #a8b3bf; margin-top: 4px; }

.m-sheet-block { background: #fff; border-radius: 6px; padding: 10px 12px; margin-bottom: 9px; }
.m-block-t { font-size: 12px; color: #64748b; margin-bottom: 8px; display: flex; align-items: center; gap: 6px; }
.m-block-sub { margin-left: auto; font-size: 11px; color: #a8b3bf; }
.m-saved { margin-left: auto; font-size: 10.5px; color: #16a34a; }

.m-num { display: flex; align-items: center; gap: 8px; border: 1px solid #dfe6ec; border-radius: 6px; padding: 0 10px; background: #fbfcfd; }
.m-num-in {
  flex: 1; border: 0; background: transparent; outline: none;
  font-size: 24px; font-weight: 700; color: #0f766e; padding: 8px 0; width: 100%;
  font-family: "JetBrains Mono", Consolas, monospace;
}
.m-num-unit { font-size: 12px; color: #94a3b8; }

.m-bool { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.m-bool-btn {
  height: 44px; border-radius: 6px; border: 1px solid #dfe6ec; background: #fbfcfd;
  font-size: 14px; color: #475569;
}
.m-bool-btn.ok.on { background: #16a34a; border-color: #16a34a; color: #fff; }
.m-bool-btn.ng.on { background: #dc2626; border-color: #dc2626; color: #fff; }
.m-bool-btn:disabled { opacity: .45; }

.m-sheet-ok { font-size: 12px; color: #16a34a; margin-top: 8px; }
.m-sheet-ng { font-size: 12px; color: #dc2626; margin-top: 8px; line-height: 1.6; }
.m-sheet-warn { font-size: 11.5px; color: #b45309; background: #fff8ec; border-radius: 4px; padding: 6px 8px; margin-top: 8px; }

.m-textarea {
  width: 100%; min-height: 70px; border: 1px solid #dfe6ec; border-radius: 6px;
  padding: 8px 10px; font-size: 12.5px; font-family: inherit; resize: vertical; outline: none;
  background: #fbfcfd; color: #1e293b;
}
.m-count { text-align: right; font-size: 10.5px; color: #b6c0cb; margin-top: 3px; }

.m-photos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
.m-photo { position: relative; aspect-ratio: 1; border-radius: 5px; overflow: hidden; background: #eef2f6; }
.m-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.m-photo-del {
  position: absolute; top: 2px; right: 2px; width: 16px; height: 16px; border-radius: 50%;
  border: 0; background: rgba(15,23,42,.6); color: #fff; font-size: 12px; line-height: 1; padding: 0;
}
.m-photo-add {
  aspect-ratio: 1; border: 1px dashed #cfd8e2; border-radius: 5px; background: #fbfcfd;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  font-size: 10.5px; color: #8b98a6;
}
.m-photo-tip { font-size: 10.5px; color: #a8b3bf; margin-top: 7px; }

.m-states { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; border-top: 1px solid #e2e8ef; background: #fff; }
.m-state-btn {
  border: 0; background: #fff; padding: 9px 0 8px; display: flex; flex-direction: column;
  align-items: center; gap: 2px; border-right: 1px solid #f1f5f8;
}
.m-state-btn:last-child { border-right: 0; }
.m-state-cn { font-size: 13px; font-weight: 600; color: #64748b; }
.m-state-en { font-size: 9.5px; color: #a8b3bf; }
.m-state-btn.on.pass { background: #eaf6ee; }
.m-state-btn.on.pass .m-state-cn { color: #15803d; }
.m-state-btn.on.fail { background: #fdecec; }
.m-state-btn.on.fail .m-state-cn { color: #b91c1c; }
.m-state-btn.on.pending { background: #fff4e5; }
.m-state-btn.on.pending .m-state-cn { color: #b45309; }
.m-state-btn.on.na { background: #f1f5f9; }
.m-state-btn.on.na .m-state-cn { color: #475569; }
.m-state-btn:disabled { opacity: .38; }

.m-linkbtn { border: 0; background: none; color: #0f766e; font-size: 10.5px; padding: 0; }
</style>
