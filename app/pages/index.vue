<script setup lang="ts">
useSeoMeta({ title: 'jaime games', description: 'Small browser games to play alone or with a friend.' })

const STATUS_LABEL = { 'preview': 'Preview', 'in-progress': 'In progress' } as const
</script>

<template>
  <div class="min-h-dvh">
    <header class="border-default border-b">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a href="https://jaime.stream" class="flex items-center gap-2">
          <Logo size="md" />
          <span class="font-display text-highlighted text-lg font-bold tracking-tight">jaime.stream</span>
        </a>
        <UColorModeButton />
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p class="text-(--mint-text) mb-3 font-mono text-xs tracking-widest uppercase">
        Games · in the browser
      </p>
      <h1 class="text-highlighted mb-3 text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">
        jaime games
      </h1>
      <p class="text-muted mb-10 max-w-xl text-lg">
        Small games to play alone or with a friend, on a phone or a keyboard.
      </p>

      <ul class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="game in GAMES" :key="game.id">
          <NuxtLink
            :to="game.entry"
            :external="game.kind !== 'page'"
            class="bg-elevated sticker group flex h-full flex-col overflow-hidden rounded-2xl focus-visible:outline-3 outline-(--focus)"
            data-testid="game"
          >
            <img
              :src="thumbnailPath(game)"
              alt=""
              width="960"
              height="540"
              class="aspect-video w-full border-b-2 border-(--color-outline) object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            >
            <span class="flex grow flex-col gap-1 p-4">
              <span class="flex items-start justify-between gap-2">
                <span class="font-display text-highlighted text-lg font-bold">{{ game.title }}</span>
                <span class="mt-0.5 flex shrink-0 gap-1">
                  <UBadge v-if="game.version" color="neutral" variant="outline" :label="`v${game.version}`" />
                  <UBadge v-if="game.status !== 'playable'" color="neutral" variant="outline" :label="STATUS_LABEL[game.status]" />
                </span>
              </span>
              <span class="text-sm">{{ game.about }}</span>
              <span class="text-muted mt-auto pt-2 font-mono text-xs">{{ game.how }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </main>

    <footer class="border-default text-muted mx-auto flex max-w-6xl flex-wrap justify-between gap-2 border-t px-4 py-6 text-sm sm:px-6">
      <span>Part of <a href="https://jaime.stream" class="text-(--accent-text) font-bold hover:underline">jaime.stream</a>. jah is the house lion.</span>
      <a href="/catalog.json" class="font-mono text-xs hover:underline">catalog.json</a>
    </footer>
  </div>
</template>
