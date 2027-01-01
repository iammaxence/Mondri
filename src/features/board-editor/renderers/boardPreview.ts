import Konva from 'konva'
import type { BoardElement, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import { createFrameNode, createShapeNode, createStrokeNode, createTextNode } from './shapeRenderer'
import { FusedNode } from './fusedRenderer'
import { createImageNode } from './imageRenderer'
import { attachConnectors } from './connectorRenderer'
import { createElementLabels } from './elementLabels'
import { readConnectorStyle } from './connectorStyle'

export function createBoardElementNode(element: BoardElement, selectionColor: string, images?: ReadonlyMap<string, CanvasImageSource>) {
  switch (element.kind) {
    case 'stroke': return createStrokeNode(element)
    case 'text': return createTextNode(element)
    case 'frame': return createFrameNode(element, selectionColor)
    case 'fused': return new FusedNode(element, images)
    case 'image': return createImageNode(element, undefined, images?.get(element.assetId))
    default: return createShapeNode(element)
  }
}

export async function renderBoardPreview(
  scene: BoardScene, relationships: readonly BoardRelationship[], images: ReadonlyMap<string, CanvasImageSource>, host: HTMLElement,
): Promise<Blob> {
  const styles = getComputedStyle(host)
  const selectionColor = styles.getPropertyValue('--color-selection-outline').trim() || '#244bff'
  const background = styles.getPropertyValue('--color-canvas').trim() || '#ffffff'
  const layer = new Konva.Layer({ listening: false })
  const ordered = [...scene.filter(element => element.kind === 'frame'), ...scene.filter(element => element.kind !== 'frame')]
  const nodes = new Map(ordered.map(element => [element.id, createBoardElementNode(element, selectionColor, images)]))
  const connectors = attachConnectors(layer, nodes, readConnectorStyle(styles, true))
  try {
    layer.add(...nodes.values())
    connectors.sync(relationships, scene.filter(element => element.kind === 'frame').length)
    layer.add(createElementLabels(layer, nodes, () => scene, {
      text: styles.getPropertyValue('--color-text-secondary').trim() || '#52525b',
      frame: selectionColor, outline: background,
    }))
    const bounds = layer.getClientRect()
    const padding = 28
    const width = Math.max(1, bounds.width) + padding * 2
    const height = Math.max(1, bounds.height) + padding * 2
    const ratio = Math.min(1, 2048 / Math.max(width, height))
    const canvas = layer.toCanvas({ x: bounds.x - padding, y: bounds.y - padding, width, height, pixelRatio: ratio })
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Mondri could not render a board preview.')
    }
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = background
    context.fillRect(0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Mondri could not encode the preview.')), 'image/png')
    })
  } finally {
    connectors.destroy()
    layer.destroy()
  }
}
