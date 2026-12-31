type PulseTiming = Readonly<{
  rippleDuration: number
  easing: (progress: number) => number
}>

export function travelDuration(screenLength: number, speed: number) {
  return screenLength / speed * 1000
}

export function retainArrivalPhase(elapsed: number, previousTravel: number, nextTravel: number) {
  return elapsed < previousTravel
    ? elapsed / previousTravel * nextTravel
    : nextTravel + elapsed - previousTravel
}

export function arrivalPulseFrame(elapsed: number, travel: number, timing: PulseTiming) {
  if (elapsed < travel) {
    return { phase: 'travel', progress: elapsed / travel } as const
  }
  const rippleTime = elapsed - travel
  if (rippleTime < timing.rippleDuration) {
    return { phase: 'ripple', progress: timing.easing(rippleTime / timing.rippleDuration) } as const
  }
  return { phase: 'pause' } as const
}
