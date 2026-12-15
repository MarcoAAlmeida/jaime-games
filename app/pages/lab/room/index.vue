<script setup lang="ts">
// Makes a new room and goes there. Client only: the id must not be cached or prerendered.
onMounted(() => navigateTo(`/lab/room/${crypto.randomUUID().slice(0, 8)}`, { replace: true }))
</script>

<template>
  <p class="p-6">
    Making a room...
  </p>
</template>
