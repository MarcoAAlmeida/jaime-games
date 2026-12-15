<script setup lang="ts">
// Placing your fleet: drag a ship to move it, tap it to turn it. Keyboard: arrows and Enter.
import { cellsOf, type Fleet, fits, type Ship, SIZE, turnShip } from '#shared/naval-battle'

const props = defineProps<{ locked: boolean }>()
const fleet = defineModel<Fleet>({ required: true })

const sea = useTemplateRef('sea')
const drag = ref<{ index: number, ship: Ship, ok: boolean } | null>(null)
const refused = ref<number | null>(null)
let start = { x: 0, y: 0, square: 1, grabbed: 0, moved: false, done: false }

const others = (index: number) => fleet.value.filter((_, i) => i !== index)
const put = (index: number, ship: Ship) => { fleet.value = fleet.value.map((s, i) => i === index ? ship : s) }
function refuse(index: number) {
  refused.value = index
  setTimeout(() => { refused.value = null }, 300)
}

function down(e: PointerEvent, index: number) {
  if (props.locked || !e.isPrimary) return
  ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  const ship = fleet.value[index]!
  const board = (sea.value!.$el as Element).getBoundingClientRect()
  const square = board.width / SIZE
  const along = ship.vertical ? (e.clientY - board.top) / square - ship.y : (e.clientX - board.left) / square - ship.x
  start = { x: e.clientX, y: e.clientY, square, grabbed: Math.max(0, Math.min(cellsOf(ship).length - 1, Math.floor(along))), moved: false, done: false }
  drag.value = { index, ship, ok: true }
}

function moveTo(e: PointerEvent) {
  if (!drag.value) return
  const dx = e.clientX - start.x
  const dy = e.clientY - start.y
  if (Math.hypot(dx, dy) > 8) start.moved = true
  if (!start.moved) return
  const { index } = drag.value
  const from = fleet.value[index]!
  const ship = { ...from, x: from.x + Math.round(dx / start.square), y: from.y + Math.round(dy / start.square) }
  drag.value = { index, ship, ok: fits(ship, others(index)) }
}

function up() {
  if (!drag.value) return
  const { index, ship, ok } = drag.value
  drag.value = null
  start.done = true
  // a tap. Not left to the click: browsers skip it when the tap comes right after a drag
  if (!start.moved) return turn(index, start.grabbed)
  if (ok) put(index, ship)
  else refuse(index)
}

function turn(index: number, grabbed: number) {
  if (props.locked) return
  const turned = turnShip(fleet.value[index]!, others(index), grabbed)
  if (turned) put(index, turned)
  else refuse(index)
}

function click(e: MouseEvent, index: number) {
  // Enter, Space or a screen reader; a finger or mouse was already handled when it lifted
  if (e.detail === 0 || !start.done) turn(index, 0)
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function key(e: KeyboardEvent, index: number) {
  const step = ARROWS[e.key]
  if (!step || props.locked) return
  e.preventDefault()
  const from = fleet.value[index]!
  const ship = { ...from, x: from.x + step[0], y: from.y + step[1] }
  if (fits(ship, others(index))) put(index, ship)
  else refuse(index)
}

const EMPTY = { ships: [], shots: [] }
const NAMES = { battleship: 'Battleship', submarine: 'Submarine', cruiser: 'Cruiser', patrol: 'Patrol boat' }
const shown = (index: number) => drag.value?.index === index ? drag.value.ship : fleet.value[index]!
const square = (ship: Ship) => {
  const unit = 100 / SIZE
  const n = cellsOf(ship).length
  return { left: `${ship.x * unit}%`, top: `${ship.y * unit}%`, width: `${(ship.vertical ? 1 : n) * unit}%`, height: `${(ship.vertical ? n : 1) * unit}%` }
}
</script>

<template>
  <NavalSea ref="sea" :sea="EMPTY" label="Your sea" data-testid="setup">
    <NavalShip v-for="(ship, i) in fleet" :key="ship.kind" :ship="shown(i)" :class="{ 'opacity-70': drag?.index === i && start.moved }" />
    <button
      v-for="(ship, i) in fleet"
      :key="ship.kind"
      type="button"
      class="absolute rounded-md touch-none focus-visible:outline-3 outline-white"
      :class="[locked ? 'cursor-default' : 'cursor-grab ring-1 ring-inset ring-white/50', { 'bg-red-500/50': (drag?.index === i && !drag.ok) || refused === i }]"
      :style="square(shown(i))"
      :aria-label="`${NAMES[ship.kind]}, ${ship.vertical ? 'vertical' : 'horizontal'}. Enter turns it, arrows move it.`"
      :disabled="locked"
      :data-ship="`${ship.kind} ${ship.x},${ship.y} ${ship.vertical ? 'v' : 'h'}`"
      @pointerdown="down($event, i)"
      @pointermove="moveTo"
      @pointerup="up"
      @pointercancel="drag = null"
      @click="click($event, i)"
      @keydown="key($event, i)"
    />
  </NavalSea>
</template>
