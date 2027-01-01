import Konva from 'konva'
import type { BoardImage } from '../../../shared/boardScene'
import { boardImageUrl } from '../services/boardImages'

export function createImageNode(element: BoardImage, onLoad?: () => void, bitmap?: CanvasImageSource) {
  const node = new Konva.Image({
    id: element.id, x: element.x, y: element.y, width: element.width, height: element.height,
    rotation: element.rotation ?? 0, image: bitmap,
  })
  if (bitmap) {
    return node
  }
  const image = new Image()
  image.addEventListener('load', () => {
    node.image(image)
    onLoad?.()
  }, { once: true })
  image.src = boardImageUrl(element.assetId)
  return node
}
