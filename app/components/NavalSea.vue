<script setup lang="ts">
// One player's sea: water, the ships we may see, and every shot at it. With `aiming`, squares are buttons.
import { cellsOf, type Sea, SIZE } from '#shared/naval-battle'

const props = defineProps<{
  sea: Sea
  label: string
  aiming?: boolean
  aim?: number | null
  /** the newest shot, when it landed here */
  latest?: number | null
}>()
const emit = defineEmits<{ aim: [cell: number], fire: [cell: number] }>()

const shots = computed(() => new Map(props.sea.shots.map(s => [s.cell, s.hit])))
const sunk = computed(() => new Set(props.sea.ships.filter(s => s.sunk).flatMap(cellsOf)))

const name = (cell: number) => `${'ABCDEFGH'[Math.floor(cell / SIZE)]}${cell % SIZE + 1}`
const cellLabel = (cell: number) => {
  const hit = shots.value.get(cell)
  return `${name(cell)}: ${hit === undefined ? 'not shot' : !hit ? 'miss' : sunk.value.has(cell) ? 'sunk' : 'hit'}`
}
const at = (cell: number) => ({ left: `${cell % SIZE * 100 / SIZE}%`, top: `${Math.floor(cell / SIZE) * 100 / SIZE}%` })

// a mouse can be trusted with one gesture; fingers aim first and then press Fire
const doubleClick = (cell: number) => {
  if (matchMedia('(pointer: fine)').matches) emit('fire', cell)
}
</script>

<template>
  <div class="sea" role="group" :aria-label="label" data-fits>
    <NavalShip v-for="ship in sea.ships" :key="ship.kind" :ship="ship" :sunk="ship.sunk" />
    <slot />
    <span v-for="s in sea.shots" :key="s.cell" class="shot" :class="{ latest: s.cell === latest }" :style="at(s.cell)">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <!-- a hit is a filled burst, a miss an empty ring: never only a colour -->
        <path v-if="s.hit" d="M20 3 L24 13 L34 8 L28 18 L38 22 L27 25 L31 36 L20 29 L9 36 L13 25 L2 22 L12 18 L6 8 L16 13 Z" fill="#f97316" stroke="#7c1d06" stroke-width="2" />
        <circle v-else cx="20" cy="20" r="8" fill="none" stroke="#fff" stroke-width="4" />
      </svg>
    </span>
    <template v-if="aiming">
      <button
        v-for="i in SIZE * SIZE"
        :key="i"
        type="button"
        class="square"
        :class="{ aimed: aim === i - 1 }"
        :style="at(i - 1)"
        :aria-label="cellLabel(i - 1)"
        :aria-pressed="aim === i - 1"
        :disabled="shots.has(i - 1)"
        @click="$emit('aim', i - 1)"
        @dblclick="doubleClick(i - 1)"
      >
        <svg v-if="aim === i - 1" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="#fff" stroke-width="3.5">
          <circle cx="20" cy="20" r="11" /><path d="M20 2 V13 M20 27 V38 M2 20 H13 M27 20 H38" />
        </svg>
      </button>
    </template>
  </div>
</template>

<style scoped>
.sea {
  position: relative;
  aspect-ratio: 1;
  border-radius: 0.375rem;
  overflow: hidden;
  background:
    linear-gradient(to right, rgb(255 255 255 / 0.22) 1px, transparent 1px) 0 0 / 12.5% 100%,
    linear-gradient(to bottom, rgb(255 255 255 / 0.22) 1px, transparent 1px) 0 0 / 100% 12.5%,
    #2a6a9a;
}
.shot, .square { position: absolute; width: 12.5%; height: 12.5%; }
.shot { pointer-events: none; }
.shot svg { width: 100%; height: 100%; }
.shot.latest { border-radius: 0.25rem; box-shadow: inset 0 0 0 2px #fde047; }
.square:enabled { cursor: crosshair; }
.square:enabled:hover { background: rgb(255 255 255 / 0.15); }
.square:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }
.square.aimed, .square.aimed:enabled:hover { background: rgb(220 38 38 / 0.55); }
@media (prefers-reduced-motion: no-preference) {
  .shot.latest svg { animation: land 0.35s ease-out; }
}
@keyframes land {
  from { transform: scale(2.2); opacity: 0; }
}
</style>
