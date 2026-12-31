import Konva from 'konva'
import type { Point } from '../../../shared/boardScene'

export type MeasuredConnectorPath = Readonly<{
  length: number
  end: Point
  pointAt: (distance: number) => Point
}>

export function measureConnectorPath(line: Konva.Line): MeasuredConnectorPath {
  const points = line.points()
  const start = { x: points[0] ?? 0, y: points[1] ?? 0 }
  const end = { x: points.at(-2) ?? start.x, y: points.at(-1) ?? start.y }
  const commands = [`M ${start.x} ${start.y}`]
  if (line.tension() && points.length > 4) {
    // Konva caps its open tension spline with quadratics and uses cubics between them.
    const controls = line.getTensionPoints()
    commands.push('Q ' + controls.slice(0, 4).join(' '))
    for (let index = 4; index < controls.length - 2; index += 6) {
      commands.push('C ' + controls.slice(index, index + 6).join(' '))
    }
    commands.push(`Q ${controls.at(-2)} ${controls.at(-1)} ${end.x} ${end.y}`)
  } else if (points.length > 2) {
    commands.push((line.bezier() ? 'C ' : 'L ') + points.slice(2).join(' '))
  }
  const segments = Konva.Path.parsePathData(commands.join(' '))
  const length = Konva.Path.getPathLength(segments)
  return {
    length,
    end,
    pointAt: distance => distance >= length ? end : Konva.Path.getPointAtLengthOfDataArray(distance, segments) ?? start,
  }
}
