import type { BoardText, Point, TextStyle } from '../../../shared/boardScene'

export const headingSizes = [
  { label: 'H1', size: 36 },
  { label: 'H2', size: 28 },
  { label: 'H3', size: 22 },
] as const

export const defaultTextStyle: TextStyle = { fontSize: 16, alignment: 'left' }
export const textLineHeight = 1.25
export const textFontFamily = 'sans-serif'
export const minimumTextWidth = 32
export const maximumTextLength = 20000

export function createBoardText(id: string, point: Point, style: TextStyle, availableWidth: number): BoardText {
  return {
    ...point, ...style, id, kind: 'text', text: '',
    width: Math.max(minimumTextWidth, Math.min(280, availableWidth)),
    height: style.fontSize * textLineHeight,
  }
}
