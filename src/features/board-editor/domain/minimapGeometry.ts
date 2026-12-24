import { diamondVertices } from './shapes'
import type { BoardElement, BoardScene, Point, ShapeBounds } from '../../../shared/boardScene'

export type Size = Readonly<{ width: number; height: number }>

export const minimapSize: Size = { width: 180, height: 120 }

type Bounds = Readonly<{ left: number; top: number; right: number; bottom: number }>

export type MinimapProjection = Readonly<{ scale: number; translation: Point }>

function include(bounds: Bounds, rect: ShapeBounds): Bounds {
  return {
    left: Math.min(bounds.left, rect.x),
    top: Math.min(bounds.top, rect.y),
    right: Math.max(bounds.right, rect.x + rect.width),
    bottom: Math.max(bounds.bottom, rect.y + rect.height),
  }
}

export function elementBounds(element: BoardElement): ShapeBounds {
  const { x, y, rotation = 0 } = element
  if (element.kind === 'circle' || (element.kind !== 'stroke' && !rotation)) {
    return element
  }

  const angle = rotation * Math.PI / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  if (element.kind === 'ellipse') {
    const rx = element.width / 2
    const ry = element.height / 2
    const halfWidth = Math.hypot(rx * cos, ry * sin)
    const halfHeight = Math.hypot(rx * sin, ry * cos)
    return { x: x + rx - halfWidth, y: y + ry - halfHeight, width: 2 * halfWidth, height: 2 * halfHeight }
  }

  const points = element.kind === 'stroke' ? element.points
    : element.kind === 'diamond' ? diamondVertices(element.width, element.height)
    : [
        { x: 0, y: 0 },
        { x: element.width, y: 0 },
        { x: 0, y: element.height },
        { x: element.width, y: element.height },
      ]
  const bounds = points.reduce((rect, point) => {
    const rx = point.x * cos - point.y * sin
    const ry = point.x * sin + point.y * cos
    return {
      left: Math.min(rect.left, rx),
      right: Math.max(rect.right, rx),
      top: Math.min(rect.top, ry),
      bottom: Math.max(rect.bottom, ry),
    }
  }, { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity })
  const pad = element.kind === 'stroke' ? element.strokeWidth / 2 : 0

  return {
    x: x + bounds.left - pad, y: y + bounds.top - pad,
    width: bounds.right - bounds.left + 2 * pad,
    height: bounds.bottom - bounds.top + 2 * pad,
  }
}

export function sceneBounds(scene: BoardScene): Bounds {
  return scene.reduce((bounds, element) => include(bounds, elementBounds(element)), { left: 0, top: 0, right: 0, bottom: 0 })
}

export function fitMinimap(bounds: Bounds, viewport: ShapeBounds): MinimapProjection {
  const { left, top, right, bottom } = include(bounds, viewport)
  const padding = 8
  const scale = Math.min(
    (minimapSize.width - 2 * padding) / (right - left),
    (minimapSize.height - 2 * padding) / (bottom - top),
  )

  return {
    scale,
    translation: {
      x: (minimapSize.width - (right - left) * scale) / 2 - left * scale,
      y: (minimapSize.height - (bottom - top) * scale) / 2 - top * scale,
    },
  }
}

export function toMinimap(point: Point, { scale, translation }: MinimapProjection): Point {
  return { x: point.x * scale + translation.x, y: point.y * scale + translation.y }
}

export function fromMinimap(point: Point, { scale, translation }: MinimapProjection): Point {
  return { x: (point.x - translation.x) / scale, y: (point.y - translation.y) / scale }
}
