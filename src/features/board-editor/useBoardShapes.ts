import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, applyStroke, createShapeNode, createStrokeNode, readShapeBounds, readStroke } from './shapeRenderer'
import { createShape, minimumShapeSize } from './shapes'
import type { Point, ShapeKind } from './shapes'
import type { BoardElement, BoardScene, BoardStroke } from '../../shared/boardScene'

const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const rectangleAnchors = [...corners, 'middle-left', 'middle-right', 'top-center', 'bottom-center']

export function useBoardShapes(
  initialShapes: BoardScene,
  shapeEditingBlocked: Readonly<Ref<boolean>>,
  onEdit: (shapes: BoardScene) => void,
) {
  const pendingShape = ref<ShapeKind>()
  const isPlacingShape = computed(() => pendingShape.value !== undefined)
  const shapeMenuPosition = shallowRef<Point>()
  const shapes = shallowRef(initialShapes)
  const nodes = new Map<string, Konva.Shape>()
  let renderElement: ((element: BoardElement) => Konva.Shape) | undefined
  let transformer: Konva.Transformer | undefined

  const canDragShapes = computed(() => !shapeEditingBlocked.value && !isPlacingShape.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
  }, { flush: 'sync' })

  watch(shapeEditingBlocked, (active) => {
    if (!active) return

    cancelShapePlacement()
    closeShapeMenu()
    transformer?.nodes([])
  }, { flush: 'sync' })

  function prepareShape(kind: ShapeKind) {
    closeShapeMenu()
    pendingShape.value = kind
    transformer?.nodes([])
  }

  function cancelShapePlacement() {
    pendingShape.value = undefined
  }

  function closeShapeMenu() {
    shapeMenuPosition.value = undefined
  }

  function deleteSelectedShape() {
    closeShapeMenu()
    const node = transformer?.nodes()[0]
    if (!node) return

    const id = node.id()
    transformer?.nodes([])
    nodes.delete(id)
    shapes.value = shapes.value.filter(shape => shape.id !== id)
    node.destroy()
    onEdit(shapes.value)
  }

  function addStroke(stroke: BoardStroke) {
    renderElement?.(stroke)
    shapes.value = [...shapes.value, stroke]
    onEdit(shapes.value)
  }

  function attachShapes(canvas: Konva.Stage, selectionColor?: string) {
    const layer = new Konva.Layer()
    canvas.add(layer)

    function select(node: Konva.Shape | undefined) {
      if (!node) {
        transformer?.nodes([])
        return
      }

      if (!transformer) {
        transformer = new Konva.Transformer({
          rotateEnabled: true,
          flipEnabled: false,
          ignoreStroke: true,
          shiftBehavior: 'none',
          borderStroke: selectionColor,
          anchorStroke: selectionColor,
        })
        layer.add(transformer)
      }

      const stroke = shapes.value.some(element => element.id === node.id() && element.kind === 'stroke')
      const isCircle = node instanceof Konva.Circle
      const minimum = stroke ? 1 : minimumShapeSize
      transformer.boundBoxFunc((previous, next) =>
        next.width < minimum || next.height < minimum ? previous : next,
      )
      transformer.ignoreStroke(!stroke)
      transformer.keepRatio(isCircle || stroke)
      transformer.enabledAnchors(isCircle || stroke ? corners : rectangleAnchors)
      transformer.nodes([node])
      transformer.moveToTop()
    }

    function addShapeNode(shape: BoardElement) {
      const node = shape.kind === 'stroke' ? createStrokeNode(shape) : createShapeNode(shape)
      node.on('transformend dragend', () => {
        shapes.value = shapes.value.map(element => {
          if (element.id !== shape.id) return element

          if (element.kind === 'stroke') {
            const updated = readStroke(node, element)
            applyStroke(node, updated)
            return updated
          }

          const bounds = readShapeBounds(node)
          applyShapeBounds(node, bounds)
          return { ...element, ...bounds, rotation: node.rotation() || undefined }
        })
        transformer?.forceUpdate()
        onEdit(shapes.value)
      })
      nodes.set(shape.id, node)
      node.draggable(canDragShapes.value)
      layer.add(node)
      return node
    }

    renderElement = addShapeNode
    shapes.value.forEach(addShapeNode)

    canvas.on('contextmenu', (event) => {
      if (shapeEditingBlocked.value) {
        event.evt.preventDefault()
        return
      }

      const node = nodes.get(event.target.id())
      const point = canvas.getPointerPosition()
      if (!node || !point) {
        closeShapeMenu()
        return
      }

      event.evt.preventDefault()
      cancelShapePlacement()
      select(node)
      shapeMenuPosition.value = point
    })

    canvas.on('pointerdown', (event) => {
      if (shapeEditingBlocked.value || event.evt.button !== 0 || (transformer && event.target.getParent() === transformer)) return

      const nodeAtPointer = nodes.get(event.target.id())
      if (nodeAtPointer) {
        pendingShape.value = undefined
        select(nodeAtPointer)
        return
      }

      const kind = pendingShape.value
      if (!kind) {
        select(undefined)
        return
      }

      const point = layer.getRelativePointerPosition()
      if (!point) return
      const shape = createShape(kind, crypto.randomUUID(), point)
      shapes.value = [...shapes.value, shape]
      const node = addShapeNode(shape)
      onEdit(shapes.value)
      pendingShape.value = undefined
      select(node)
    })

    return layer
  }

  return {
    scene: computed(() => shapes.value),
    isPlacingShape,
    prepareShape,
    cancelShapePlacement,
    attachShapes,
    addStroke,
    deleteSelectedShape,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
