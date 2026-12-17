<script setup lang="ts">
useSeoMeta({ title: 'jaime games', description: 'Small browser games to play alone or with a friend.' })
</script>

<template>
  <main class="mx-auto max-w-6xl p-4 sm:p-8">
    <header class="flex items-center gap-3 mb-6">
      <Logo size="md" />
      <h1 class="text-2xl font-semibold text-highlighted">
        jaime games
      </h1>
    </header>
    <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="game in GAMES" :key="game.url">
        <NuxtLink
          :to="game.url"
          class="h-full flex flex-col overflow-hidden rounded-xl border-2 border-accented bg-elevated hover:border-primary focus-visible:outline-3 outline-primary"
          data-testid="game"
        >
          <img v-if="game.thumbnail" :src="game.thumbnail" alt="" width="960" height="540" class="aspect-video w-full object-cover">
          <DotsPicture v-else-if="game.url === '/dots-chase'" class="aspect-video w-full" />
          <MinePicture v-else-if="game.url === '/dotrioska'" class="aspect-video w-full" />
          <TwoDropPicture v-else-if="game.url === '/two-dots-drop'" class="aspect-video w-full" />
          <DropPicture v-else-if="game.url === '/dots-drop'" class="aspect-video w-full" />
          <SwipesPicture v-else-if="game.url === '/swipes'" class="aspect-video w-full" />
          <NavalPicture v-else-if="game.url === '/naval-battle'" class="aspect-video w-full" />
          <span v-else class="aspect-video w-full flex items-center justify-center gap-2 bg-accented">
            <TicTacToeMark mark="X" class="size-24" />
            <TicTacToeMark mark="O" class="size-24" />
          </span>
          <span class="flex flex-col gap-1 p-4 grow">
            <span class="flex items-start justify-between gap-2">
              <span class="text-lg font-semibold text-highlighted">{{ game.title }}</span>
              <UBadge v-if="game.preview || game.inProgress" color="neutral" variant="outline" :label="game.preview ? 'Preview' : 'In progress'" class="shrink-0 mt-0.5" />
            </span>
            <span class="text-sm">{{ game.about }}</span>
            <span class="text-xs text-muted mt-auto pt-2">{{ game.how }}</span>
          </span>
        </NuxtLink>
      </li>
    </ul>
  </main>
</template>
