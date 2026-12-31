import Konva from 'konva'
import { arrivalPulseFrame, retainArrivalPhase, travelDuration } from '../domain/arrivalPulse'
import type { MeasuredConnectorPath } from './connectorPath'
import type { ConnectorStyle } from './connectorStyle'

type Pulse = { path: MeasuredConnectorPath; elapsed: number; travel: number }

export function createArrivalPulse(layer: Konva.Layer, initialStyle: ConnectorStyle) {
  const pulses = new Map<string, Pulse>()
  let style = initialStyle
  let overlay: Konva.Layer | undefined
  let animation: Konva.Animation | undefined
  let painted = false

  function duration(path: MeasuredConnectorPath) {
    return travelDuration(path.length * layer.scaleX(), style.particleSpeed)
  }

  function draw(context: Konva.Context) {
    const transform = layer.getAbsoluteTransform()
    context.save()
    for (const pulse of pulses.values()) {
      const current = arrivalPulseFrame(pulse.elapsed, pulse.travel, style)
      if (current.phase === 'pause') {
        continue
      }

      context.beginPath()
      if (current.phase === 'travel') {
        const point = transform.point(pulse.path.pointAt(pulse.path.length * current.progress))
        context.setAttr('globalAlpha', 1)
        context.setAttr('fillStyle', style.accent)
        context.arc(point.x, point.y, style.particleRadius, 0, 2 * Math.PI)
        context.fill()
      } else {
        const point = transform.point(pulse.path.end)
        const radius = style.rippleStart + (style.rippleEnd - style.rippleStart) * current.progress
        context.setAttr('globalAlpha', style.rippleOpacity * (1 - current.progress))
        context.setAttr('strokeStyle', style.accent)
        context.setAttr('lineWidth', style.rippleWidth)
        context.arc(point.x, point.y, radius, 0, 2 * Math.PI)
        context.stroke()
      }
    }
    context.restore()
  }

  function tick(delta: number) {
    let active = false
    for (const pulse of pulses.values()) {
      const travel = duration(pulse.path)
      if (travel !== pulse.travel) {
        pulse.elapsed = retainArrivalPhase(pulse.elapsed, pulse.travel, travel)
        pulse.travel = travel
      }
      pulse.elapsed = (pulse.elapsed + delta) % (travel + style.rippleDuration + style.pause)
      active ||= pulse.elapsed < travel + style.rippleDuration
    }
    const redraw = painted || active
    painted = active
    return redraw
  }

  function start() {
    if (animation) {
      if (!animation.isRunning()) {
        animation.start()
      }
      return
    }
    const stage = layer.getStage()
    if (!stage) {
      return
    }
    overlay = new Konva.Layer({ listening: false, name: 'arrival-pulse-layer' })
    overlay.add(new Konva.Shape({ listening: false, sceneFunc: draw }))
    stage.add(overlay)
    animation = new Konva.Animation(frame => {
      if (!layer.getStage()) {
        animation?.stop()
        return false
      }
      return tick(frame?.timeDiff ?? 0)
    }, overlay)
    animation.start()
  }

  function remove(id: string) {
    if (!pulses.delete(id)) {
      return
    }
    if (!pulses.size) {
      animation?.stop()
      painted = false
    }
    overlay?.batchDraw()
  }

  function update(id: string, path: MeasuredConnectorPath) {
    if (style.reducedMotion || path.length <= 0) {
      remove(id)
      return
    }
    const previous = pulses.get(id)
    if (previous?.path === path) {
      return
    }
    const travel = duration(path)
    pulses.set(id, { path, travel, elapsed: previous ? retainArrivalPhase(previous.elapsed, previous.travel, travel) : 0 })
    start()
  }

  function setStyle(next: ConnectorStyle) {
    style = next
    if (style.reducedMotion) {
      pulses.clear()
      animation?.stop()
      painted = false
    }
    overlay?.batchDraw()
  }

  function destroy() {
    animation?.stop()
    overlay?.destroy()
    pulses.clear()
  }

  return { update, remove, setStyle, destroy }
}
