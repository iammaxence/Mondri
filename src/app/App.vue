<script setup lang="ts">
import { BoardEditor } from '../features/board-editor'
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <h1>Mondri</h1>
    </header>
    <main class="app-board">
      <BoardEditor />
    </main>
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: 100dvh;
}

.app-header {
  padding: 0.625rem 1.25rem;
  border-block-end: 1px solid var(--color-border);
  background-color: var(--color-surface);

  h1 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    letter-spacing: -0.035em;
  }
}

.app-board {
  min-inline-size: 0;
  overflow: hidden;
}
</style>
