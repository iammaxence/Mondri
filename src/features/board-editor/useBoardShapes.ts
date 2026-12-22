import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, applyStroke, applyTextNode, createShapeNode, createStrokeNode, createTextNode, readShapeBounds, readStroke, readTextPlacement, reflowTextNode } from './shapeRenderer'
import { minimumTextWidth } from './boardText'
import { createShape, minimumShapeSize } from './shapes'
import type { Point, ShapeKind } from './shapes'
import type { BoardElement, BoardScene, BoardStroke, BoardText } from '../../shared/boardScene'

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
  const selectedId = shallowRef<string>()
  const nodes = new Map<string, Konva.Shape>()
  let renderElement: ((element: BoardElement) => Konva.Shape) | undefined
  let transformer: Konva.Transformer | undefined

  const canDragShapes = computed(() => !shapeEditingBlocked.value && !isPlacingShape.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
  }, { flush: 'sync' })

  function clearSelection() {
    selectedId.value = undefined
    transformer?.nodes([])
  }

  watch(shapeEditingBlocked, (active) => {
    if (!active) return

    cancelShapePlacement()
    closeShapeMenu()
    clearSelection()
  }, { flush: 'sync' })

  function prepareShape(kind: ShapeKind) {
    closeShapeMenu()
    pendingShape.value = kind
    clearSelection()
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
    clearSelection()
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

  function setTextVisible(id: string, visible: boolean) {
    nodes.get(id)?.visible(visible)
  }

  function saveText(text: BoardText) {
    const persisted = nodes.get(text.id)
    const node = persisted instanceof Konva.Text ? persisted : renderElement?.(text)
    if (!(node instanceof Konva.Text)) return

    applyTextNode(node, text)
    const updated = { ...text, height: node.height() }
    shapes.value = persisted
      ? shapes.value.map(element => element.id === text.id ? updated : element)
      : [...shapes.value, updated]
    transformer?.forceUpdate()
    onEdit(shapes.value)
  }

  function attachShapes(canvas: Konva.Stage, selectionColor?: string, editText?: (text: BoardText) => void) {
    const layer = new Konva.Layer()
    canvas.add(layer)

    function resizeHandles() {
      const zoom = layer.scaleX()
      transformer?.setAttrs({
        anchorSize: 10 / zoom,
        anchorStrokeWidth: 1 / zoom,
        borderStrokeWidth: 1 / zoom,
        rotateAnchorOffset: 50 / zoom,
      })
    }

    layer.on('scaleXChange', resizeHandles)

    function select(node: Konva.Shape | undefined) {
      if (!node) {
        clearSelection()
        return
      }

      selectedId.value = node.id()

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
        resizeHandles()
      }

      const stroke = shapes.value.some(element => element.id === node.id() && element.kind === 'stroke')
      const isCircle = node instanceof Konva.Circle
      const isText = node instanceof Konva.Text
      const minimum = stroke || isText ? 1 : minimumShapeSize
      const minimumWidth = isText ? Math.max(minimumTextWidth, node.fontSize()) : minimum
      transformer.boundBoxFunc((previous, next) => {
        const { x, y } = layer.getAbsoluteScale()
        return next.width < minimumWidth * x || next.height < minimum * y ? previous : next
      })
      transformer.ignoreStroke(!stroke)
      transformer.keepRatio(isCircle || stroke)
      transformer.enabledAnchors(isText ? ['middle-left', 'middle-right'] : isCircle || stroke ? corners : rectangleAnchors)
      transformer.nodes([node])
      transformer.moveToTop()
    }

    function addShapeNode(shape: BoardElement) {
      const node = shape.kind === 'stroke' ? createStrokeNode(shape)
        : shape.kind === 'text' ? createTextNode(shape)
        : createShapeNode(shape)
      if (node instanceof Konva.Text) node.on('transform', () => reflowTextNode(node))

      node.on('transformend dragend', () => {
        shapes.value = shapes.value.map(element => {
          if (element.id !== shape.id) return element

          if (element.kind === 'stroke') {
            const updated = readStroke(node, element)
            applyStroke(node, updated)
            return updated
          }

          if (element.kind === 'text' && node instanceof Konva.Text) return readTextPlacement(node, element)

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

    canvas.on('dblclick dbltap', (event) => {
      if (shapeEditingBlocked.value || isPlacingShape.value) return

      const element = shapes.value.find(item => item.id === event.target.id())
      if (element?.kind === 'text') editText?.(element)
    })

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
    selectedText: computed(() => {
      const element = shapes.value.find(item => item.id === selectedId.value)
      return element?.kind === 'text' ? element : undefined
    }),
    isPlacingShape,
    prepareShape,
    cancelShapePlacement,
    attachShapes,
    addStroke,
    saveText,
    setTextVisible,
    deleteSelectedShape,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
