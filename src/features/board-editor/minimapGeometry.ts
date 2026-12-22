import type { BoardScene, Point, ShapeBounds } from '../../shared/boardScene'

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

export function sceneBounds(scene: BoardScene): Bounds {
  return scene.reduce(include, { left: 0, top: 0, right: 0, bottom: 0 })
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
