import { expect, it } from 'vitest'
import { arrivalPulseFrame, retainArrivalPhase, travelDuration } from '../arrivalPulse'

const timing = { particleSpeed: 150, rippleDuration: 500, pause: 360, easing: (progress: number) => progress }

it('should cover the same distance at the same time when paths have different lengths', () => {
  // Given
  const lengths = [150, 300, 450]

  // When
  const distances = lengths.map(length => {
    const frame = arrivalPulseFrame(500, travelDuration(length, timing.particleSpeed), timing)
    return frame.phase === 'travel' ? frame.progress * length : undefined
  })

  // Then
  distances.forEach(distance => expect(distance).toBeCloseTo(75))
})

it('should begin the ripple exactly when the particle arrives', () => {
  // Given
  const travel = travelDuration(300, timing.particleSpeed)

  // When
  const arrival = arrivalPulseFrame(travel, travel, timing)
  const afterRipple = arrivalPulseFrame(travel + timing.rippleDuration, travel, timing)

  // Then
  expect(arrival).toEqual({ phase: 'ripple', progress: 0 })
  expect(afterRipple).toEqual({ phase: 'pause' })
})

it('should retain the particle position along the route when the route length changes', () => {
  // Given
  const originalTravel = travelDuration(300, timing.particleSpeed)
  const nextTravel = travelDuration(450, timing.particleSpeed)

  // When
  const elapsed = retainArrivalPhase(originalTravel / 2, originalTravel, nextTravel)

  // Then
  expect(arrivalPulseFrame(elapsed, nextTravel, timing)).toEqual({ phase: 'travel', progress: 0.5 })
})
