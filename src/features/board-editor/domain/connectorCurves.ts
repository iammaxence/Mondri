import type { Point } from '../../../shared/boardScene'

type Axis = 'x' | 'y'

function interpolate(from: Point, to: Point, fraction: number): Point {
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction }
}

export function curveConnectorRoute(route: number[], radius: number, entryAxis?: Axis) {
  if (radius <= 0) {
    return { points: route, bezier: false }
  }

  const vertices: Point[] = []
  for (let index = 0; index < route.length; index += 2) {
    const point = { x: route[index]!, y: route[index + 1]! }
    const previous = vertices.at(-1)
    if (!previous || previous.x !== point.x || previous.y !== point.y) {
      vertices.push(point)
    }
  }
  const first = vertices[0]!
  const last = vertices.at(-1)!
  if (vertices.length < 3) {
    if (vertices.length === 2 && entryAxis && first.x !== last.x && first.y !== last.y) {
      const midpoint = (first[entryAxis] + last[entryAxis]) / 2
      const lead = { ...first, [entryAxis]: midpoint }
      const arrival = { ...last, [entryAxis]: midpoint }
      return { points: [first, lead, arrival, last].flatMap(({ x, y }) => [x, y]), bezier: true }
    }
    return { points: route, bezier: false }
  }

  const path = [first]
  let rounded = false
  function lineTo(point: Point) {
    const start = path.at(-1)!
    if (start.x !== point.x || start.y !== point.y) {
      path.push(interpolate(start, point, 1 / 3), interpolate(start, point, 2 / 3), point)
    }
  }

  for (let index = 1; index < vertices.length - 1; index++) {
    const previous = vertices[index - 1]!
    const bend = vertices[index]!
    const next = vertices[index + 1]!
    const dx = bend.x - previous.x
    const dy = bend.y - previous.y
    const nx = next.x - bend.x
    const ny = next.y - bend.y
    const before = Math.hypot(dx, dy)
    const after = Math.hypot(nx, ny)
    if (Math.abs(dx / before * (ny / after) - dy / before * (nx / after)) <= Number.EPSILON) {
      lineTo(bend)
      continue
    }

    const inset = Math.min(radius, before / 2, after / 2)
    const entry = interpolate(bend, previous, inset / before)
    const exit = interpolate(bend, next, inset / after)
    lineTo(entry)
    // Encode the quadratic bend as a cubic so the arrow and its pulse can share one path.
    path.push(interpolate(entry, bend, 2 / 3), interpolate(exit, bend, 2 / 3), exit)
    rounded = true
  }
  lineTo(last)
  return rounded ? { points: path.flatMap(({ x, y }) => [x, y]), bezier: true } : { points: route, bezier: false }
}
