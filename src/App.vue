<template>
  <main class="welcome">
    <h1>Mondri</h1>
    <p>A whiteboard for sketches, visual references, and designs you can share with an LLM.</p>
  </main>
</template>

<style scoped lang="scss">
.welcome {
  display: grid;
  align-content: center;
  justify-items: start;
  min-block-size: 100dvh;
  max-inline-size: 64rem;
  margin-inline: auto;
  padding: clamp(1.5rem, 7vw, 6rem);

  h1 {
    margin: 0;
    font-size: clamp(3.75rem, 12vw, 8rem);
    line-height: 0.95;
    letter-spacing: -0.07em;
  }

  p {
    max-inline-size: 34ch;
    margin: 1.5rem 0 0;
    color: var(--color-muted);
    font-size: clamp(1rem, 2vw, 1.25rem);
  }
}
</style>
