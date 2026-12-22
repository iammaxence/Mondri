import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, createShapeNode, readShapeBounds } from './shapeRenderer'
import { createShape, minimumShapeSize } from './shapes'
import type { BoardShape, Point, ShapeKind } from './shapes'

const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const rectangleAnchors = [...corners, 'middle-left', 'middle-right', 'top-center', 'bottom-center']

export function useBoardShapes(
  initialShapes: readonly BoardShape[],
  isPanning: Readonly<Ref<boolean>>,
  onEdit: (shapes: readonly BoardShape[]) => void,
) {
  const pendingShape = ref<ShapeKind>()
  const isPlacingShape = computed(() => pendingShape.value !== undefined)
  const shapeMenuPosition = shallowRef<Point>()
  const shapes = shallowRef(initialShapes)
  const nodes = new Map<string, Konva.Shape>()
  let transformer: Konva.Transformer | undefined

  const canDragShapes = computed(() => !isPanning.value && !isPlacingShape.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
  }, { flush: 'sync' })

  watch(isPanning, (active) => {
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

  function attachShapes(canvas: Konva.Stage) {
    const layer = new Konva.Layer()
    canvas.add(layer)

    function select(node: Konva.Shape | undefined) {
      if (!node) {
        transformer?.nodes([])
        return
      }

      if (!transformer) {
        transformer = new Konva.Transformer({
          rotateEnabled: false,
          flipEnabled: false,
          ignoreStroke: true,
          shiftBehavior: 'none',
          borderStroke: '#426b55',
          anchorStroke: '#426b55',
          boundBoxFunc: (previous, next) =>
            next.width < minimumShapeSize || next.height < minimumShapeSize ? previous : next,
        })
        layer.add(transformer)
      }

      const isCircle = node instanceof Konva.Circle
      transformer.keepRatio(isCircle)
      transformer.enabledAnchors(isCircle ? corners : rectangleAnchors)
      transformer.nodes([node])
      transformer.moveToTop()
    }

    function addShapeNode(shape: BoardShape) {
      const node = createShapeNode(shape)
      node.on('transformend dragend', () => {
        const bounds = readShapeBounds(node)
        shapes.value = shapes.value.map(item => item.id === shape.id ? { ...item, ...bounds } : item)
        applyShapeBounds(node, bounds)
        transformer?.forceUpdate()
        onEdit(shapes.value)
      })
      nodes.set(shape.id, node)
      node.draggable(canDragShapes.value)
      layer.add(node)
      return node
    }

    shapes.value.forEach(addShapeNode)

    canvas.on('contextmenu', (event) => {
      if (isPanning.value) {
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
      if (isPanning.value || event.evt.button !== 0 || (transformer && event.target.getParent() === transformer)) return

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
    deleteSelectedShape,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
