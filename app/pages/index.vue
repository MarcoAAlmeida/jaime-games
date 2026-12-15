<script setup lang="ts">
useHead({ title: 'jaime games' })

const games = [
  { name: 'Tic-Tac-Toe', about: 'Two players, two screens', to: '/tic-tac-toe' }
]
</script>

<template>
  <main class="min-h-dvh flex flex-col items-center justify-center gap-6 p-4 bg-[var(--ui-bg)]">
    <div class="flex items-center gap-3">
      <Logo size="md" />
      <h1 class="text-2xl font-semibold text-highlighted">
        jaime games
      </h1>
    </div>
    <ul class="w-full max-w-sm flex flex-col gap-3">
      <li v-for="game in games" :key="game.to">
        <NuxtLink
          :to="game.to"
          class="flex items-center gap-4 rounded-xl border-2 border-accented bg-elevated p-4 hover:border-primary focus-visible:outline-3 outline-primary"
        >
          <span class="flex shrink-0">
            <TicTacToeMark mark="X" class="size-10" />
            <TicTacToeMark mark="O" class="size-10" />
          </span>
          <span>
            <span class="block text-lg font-semibold text-highlighted">{{ game.name }}</span>
            <span class="block text-sm text-muted">{{ game.about }}</span>
          </span>
          <UIcon name="i-lucide-chevron-right" class="ml-auto size-6 text-muted" />
        </NuxtLink>
      </li>
    </ul>
  </main>
</template>
