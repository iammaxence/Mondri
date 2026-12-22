<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { liquidComposition } from './liquidGeometry'

const props = withDefaults(defineProps<{
  colors: readonly string[]
  seed: string
  width?: string
  height?: string
  animate?: boolean
}>(), {
  width: '100%',
  height: 'var(--size-liquid-banner)',
  animate: true,
})

const reduceMotion = ref(false)
let motionPreference: MediaQueryList | undefined

function syncMotionPreference() {
  reduceMotion.value = motionPreference?.matches ?? false
}

onMounted(() => {
  motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  syncMotionPreference()
  motionPreference?.addEventListener?.('change', syncMotionPreference)
})

onUnmounted(() => motionPreference?.removeEventListener?.('change', syncMotionPreference))

const composition = computed(() => liquidComposition(props.colors, props.seed))
const compositionKey = computed(() => JSON.stringify([props.seed, props.colors]))
</script>

<template>
  <div
    class="liquid-composition"
    :style="{ inlineSize: width, blockSize: height }"
    aria-hidden="true"
  >
    <Transition
      name="pigment"
      :css="animate && !reduceMotion"
    >
      <div
        :key="compositionKey"
        class="liquid-field"
        :style="composition"
      />
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.liquid-composition {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  pointer-events: none;
}

.liquid-field {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background-color: var(--liquid-primary);
  background-image: linear-gradient(108deg, var(--liquid-bands));
}

@supports (color: color-mix(in srgb, red, blue)) {
  .liquid-field {
    --liquid-depth: color-mix(in srgb, var(--liquid-primary) 76%, var(--color-text-primary));
    --liquid-light: color-mix(in srgb, var(--liquid-primary) 38%, var(--color-surface-raised));
    --liquid-rim: color-mix(in srgb, var(--liquid-tertiary) 57%, var(--color-surface-raised));

    background-image:
      radial-gradient(ellipse at 2% 93%, var(--liquid-depth), transparent 66%),
      radial-gradient(ellipse at 19% 23%, var(--liquid-light), transparent 38%),
      linear-gradient(108deg, var(--liquid-bands));

    &::before,
    &::after {
      position: absolute;
      content: '';
    }

    &::before {
      inset: -106% -6% 42% -6%;
      border-block-end: 1px solid var(--glass-reflection);
      border-radius: 0 0 61% 46%;
      background: linear-gradient(112deg, var(--color-surface-raised), var(--liquid-light) 83%, var(--liquid-rim));
      box-shadow: 0 2px 6px var(--glass-sheen);
      transform: rotate(var(--liquid-sheet-angle));
    }

    &::after {
      inset: var(--liquid-wave-height) -15% -84% -3%;
      border-block-start: 1px solid var(--glass-reflection);
      border-radius: var(--liquid-wave-curve) 8% 0 0 / 46% 37% 0 0;
      background:
        radial-gradient(ellipse at var(--liquid-highlight-x) 1%, var(--glass-reflection), transparent 27%),
        radial-gradient(ellipse at 10% 12%, var(--liquid-primary), transparent 59%),
        linear-gradient(118deg, var(--liquid-depth) 28%, var(--liquid-secondary) 53%, var(--liquid-tertiary) 74%);
      box-shadow: 0 -2px 7px var(--glass-sheen);
      transform: rotate(var(--liquid-wave-angle));
    }
  }
}

.pigment-enter-active,
.pigment-leave-active {
  transition: opacity var(--duration-standard) var(--easing-standard),
    transform var(--duration-standard) var(--easing-standard);
}

.pigment-enter-active {
  z-index: 1;
}

.pigment-enter-from {
  opacity: 0;
  transform: translateX(-6%) skewX(-5deg) scale(1.09);
}

.pigment-leave-to {
  opacity: 0;
  transform: translateX(5%) scale(1.06);
}

@media (prefers-reduced-motion: reduce) {
  .pigment-enter-active,
  .pigment-leave-active {
    transition: none;
  }

  .pigment-enter-from,
  .pigment-leave-to {
    transform: none;
    opacity: 1;
  }
}
</style>
