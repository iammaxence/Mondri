import type { BoardElement, BoardFrame, BoardScene, FramePreset, Point, ShapeBounds } from '../../../shared/boardScene'
import { elementBounds } from './minimapGeometry'

const mm = 96 / 25.4
export const defaultFrameBackground = '#ffffff'
type PresetOption = Readonly<{ id: FramePreset; label: string; size?: Pick<ShapeBounds, 'width' | 'height'> }>

export const framePresets: readonly PresetOption[] = [
  { id: 'free', label: 'Free frame' },
  { id: 'slide-wide', label: 'PowerPoint Widescreen (16:9)', size: { width: 1280, height: 720 } },
  { id: 'slide-standard', label: 'PowerPoint Standard (4:3)', size: { width: 960, height: 720 } },
  { id: 'a4-portrait', label: 'A4 Portrait', size: { width: 210 * mm, height: 297 * mm } },
  { id: 'a4-landscape', label: 'A4 Landscape', size: { width: 297 * mm, height: 210 * mm } },
  { id: 'letter-portrait', label: 'US Letter Portrait', size: { width: 816, height: 1056 } },
  { id: 'letter-landscape', label: 'US Letter Landscape', size: { width: 1056, height: 816 } },
]

export function presetFrameBounds(preset: FramePreset, origin: Point): ShapeBounds | undefined {
  const size = framePresets.find(option => option.id === preset)?.size
  return size && { ...origin, ...size }
}

function contains(frame: BoardFrame, bounds: ShapeBounds) {
  return bounds.x >= frame.x && bounds.y >= frame.y &&
    bounds.x + bounds.width <= frame.x + frame.width && bounds.y + bounds.height <= frame.y + frame.height
}

export function containingFrame(scene: BoardScene, members: readonly BoardElement[]) {
  if (!members.length) {
    return
  }
  const bounds = members.map(elementBounds)
  return scene.filter(element => element.kind === 'frame').reverse()
    .find(frame => bounds.every(box => contains(frame, box)))
}

export function setFrameLinks(scene: BoardScene, ids: ReadonlySet<string>, frameId: string | null) {
  return scene.map(element => element.kind !== 'frame' && ids.has(element.id) && element.frameId !== frameId
    ? { ...element, frameId }
    : element)
}

function frameClearance(frame: BoardFrame, bounds: ShapeBounds) {
  return [
    bounds.x - frame.x, frame.x + frame.width - bounds.x - bounds.width,
    bounds.y - frame.y, frame.y + frame.height - bounds.y - bounds.height,
  ] as const
}

export function frameDragLimits(scene: BoardScene, ids: ReadonlySet<string>) {
  const frames = new Map(scene.filter(element => element.kind === 'frame').map(frame => [frame.id, frame]))
  const limits = { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity }
  for (const element of scene) {
    const frame = element.frameId && ids.has(element.id) ? frames.get(element.frameId) : undefined
    if (frame) {
      const [left, right, top, bottom] = frameClearance(frame, elementBounds(element))
      limits.minX = Math.max(limits.minX, -Math.max(0, left))
      limits.maxX = Math.min(limits.maxX, Math.max(0, right))
      limits.minY = Math.max(limits.minY, -Math.max(0, top))
      limits.maxY = Math.min(limits.maxY, Math.max(0, bottom))
    }
  }
  return limits
}

export function frameEditFits(before: BoardScene, after: BoardScene, changedIds: ReadonlySet<string>): boolean {
  const previous = new Map(before.map(element => [element.id, element]))
  const frames = new Map(after.filter(element => element.kind === 'frame').map(frame => [frame.id, frame]))
  return after.every(element => {
    if (!element.frameId || (!changedIds.has(element.id) && !changedIds.has(element.frameId))) {
      return true
    }
    const frame = frames.get(element.frameId)
    const oldFrame = previous.get(element.frameId)
    const oldElement = previous.get(element.id)
    if (!frame || oldFrame?.kind !== 'frame' || !oldElement) {
      return true
    }
    const baseline = frameClearance(oldFrame, elementBounds(oldElement))
    return frameClearance(frame, elementBounds(element)).every(
      (clearance, index) => clearance >= Math.min(0, baseline[index]!) - 1e-8,
    )
  })
}

export function assignFrames(scene: BoardScene, changedIds: ReadonlySet<string>, created?: BoardFrame): BoardScene {
  const frames = created ? [created] : scene.filter(element => element.kind === 'frame').reverse()
  if (!frames.length) {
    return scene
  }

  const units = new Map<string, BoardElement[]>()
  for (const element of scene) {
    if (element.kind !== 'frame') {
      const key = element.groupId ? 'group:' + element.groupId : 'element:' + element.id
      const unit = units.get(key) ?? []
      unit.push(element)
      units.set(key, unit)
    }
  }

  const changes = new Map<string, string | undefined>()
  for (const unit of units.values()) {
    if (unit.some(element => element.frameId !== undefined) ||
      (!created && !unit.some(element => changedIds.has(element.id)))) {
      continue
    }
    const bounds = unit.map(elementBounds)
    const target = frames.find(frame => bounds.every(box => contains(frame, box)))?.id
    unit.forEach(element => {
      if (target !== element.frameId) {
        changes.set(element.id, target)
      }
    })
  }

  return changes.size ? scene.map(element => element.kind !== 'frame' && changes.has(element.id)
    ? { ...element, frameId: changes.get(element.id) }
    : element) : scene
}
