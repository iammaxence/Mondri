import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, applyStroke, applyTextNode, createShapeNode, createStrokeNode, createTextNode, readShapeBounds, readStroke, readTextPlacement, reflowTextNode } from './shapeRenderer'
import { boundsBetween, intersectsBounds, translateSelection } from './boardSelection'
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
  const selectedIds = shallowRef<ReadonlySet<string>>(new Set())
  const nodes = new Map<string, Konva.Shape>()
  let renderElement: ((element: BoardElement) => Konva.Shape) | undefined
  let transformer: Konva.Transformer | undefined

  const canDragShapes = computed(() => !shapeEditingBlocked.value && !isPlacingShape.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
  }, { flush: 'sync' })

  let cancelMarquee: ((event?: PointerEvent) => void) | undefined

  function clearSelection() {
    cancelMarquee?.()
    selectedIds.value = new Set()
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

  function deleteSelection() {
    closeShapeMenu()
    const ids = selectedIds.value
    if (!ids.size) return

    clearSelection()
    shapes.value = shapes.value.filter(shape => !ids.has(shape.id))
    ids.forEach(id => {
      nodes.get(id)?.destroy()
      nodes.delete(id)
    })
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

    function select(selection: readonly Konva.Shape[]) {
      if (!selection.length) {
        clearSelection()
        return
      }

      selectedIds.value = new Set(selection.map(node => node.id()))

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

      const [node] = selection
      transformer.resizeEnabled(selection.length === 1)
      transformer.rotateEnabled(selection.length === 1)
      transformer.nodes([...selection])
      transformer.moveToTop()
      if (selection.length !== 1 || !node) {
        transformer.ignoreStroke(false)
        return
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
    }

    let drag: { node: Konva.Shape; origin: Point; ids: ReadonlySet<string> } | undefined

    function addShapeNode(shape: BoardElement) {
      const node = shape.kind === 'stroke' ? createStrokeNode(shape)
        : shape.kind === 'text' ? createTextNode(shape)
        : createShapeNode(shape)
      if (node instanceof Konva.Text) node.on('transform', () => reflowTextNode(node))

      node.on('dragstart', () => {
        // The Transformer starts its own drag on the other attached nodes.
        if (drag) return
        const ids = selectedIds.value
        drag = { node, origin: node.position(), ids: ids.has(shape.id) ? ids : new Set([shape.id]) }
      })

      node.on('dragend', () => {
        if (drag?.node !== node) return

        const { origin, ids } = drag
        drag = undefined
        const next = translateSelection(shapes.value, ids, { x: node.x() - origin.x, y: node.y() - origin.y })
        if (next === shapes.value) return

        shapes.value = next
        transformer?.forceUpdate()
        onEdit(next)
      })

      node.on('transformend', () => {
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
      if (!selectedIds.value.has(node.id())) select([node])
      shapeMenuPosition.value = point
    })

    let marquee: { pointerId: number; origin: Point; additive: boolean; box: Konva.Rect } | undefined

    function dismissMarquee(event?: PointerEvent) {
      if (!marquee || (event && marquee.pointerId !== event.pointerId)) return

      const { pointerId, box } = marquee
      marquee = undefined
      box.destroy()
      const content = canvas.getContent()
      if (content.hasPointerCapture?.(pointerId)) content.releasePointerCapture(pointerId)
    }

    cancelMarquee = dismissMarquee

    canvas.on('pointermove pointerup pointercancel', (event) => {
      if (!marquee || event.evt.pointerId !== marquee.pointerId) return
      if (event.type === 'pointercancel') {
        dismissMarquee(event.evt)
        return
      }

      const point = layer.getRelativePointerPosition()
      if (!point) return
      const { origin, additive, box } = marquee
      const bounds = boundsBetween(origin, point)
      const moved = Math.max(bounds.width, bounds.height) * layer.scaleX() >= 4
      if (event.type === 'pointermove') {
        box.setAttrs({ ...bounds, visible: moved })
        return
      }

      const selection = moved
        ? [...nodes.values()].filter(node =>
          (additive && selectedIds.value.has(node.id())) ||
          intersectsBounds(bounds, node.getClientRect({ relativeTo: layer })))
        : undefined
      dismissMarquee(event.evt)
      if (selection) select(selection)
    })

    canvas.on('pointerdown', (event) => {
      if (shapeEditingBlocked.value || marquee || event.evt.button !== 0 || (transformer && event.target.getParent() === transformer)) return

      const nodeAtPointer = nodes.get(event.target.id())
      if (nodeAtPointer) {
        pendingShape.value = undefined
        if (event.evt.shiftKey) {
          const ids = selectedIds.value
          const selection = [...nodes.values()].filter(node =>
            node === nodeAtPointer ? !ids.has(node.id()) : ids.has(node.id()))
          select(selection)
        } else if (!selectedIds.value.has(nodeAtPointer.id())) select([nodeAtPointer])
        return
      }

      const kind = pendingShape.value
      const point = layer.getRelativePointerPosition()
      if (!point) return
      if (!kind) {
        const additive = event.evt.shiftKey
        if (!additive) clearSelection()
        const box = new Konva.Rect({
          stroke: selectionColor || 'blue',
          strokeWidth: 1,
          dash: [4 / layer.scaleX(), 3 / layer.scaleX()],
          strokeScaleEnabled: false,
          listening: false,
          visible: false,
          opacity: 0.7,
        })
        layer.add(box)
        marquee = { pointerId: event.evt.pointerId, origin: point, additive, box }
        canvas.getContent().setPointerCapture?.(event.evt.pointerId)
        return
      }

      const shape = createShape(kind, crypto.randomUUID(), point)
      shapes.value = [...shapes.value, shape]
      const node = addShapeNode(shape)
      onEdit(shapes.value)
      pendingShape.value = undefined
      select([node])
    })

    return layer
  }

  return {
    scene: computed(() => shapes.value),
    selectedText: computed(() => {
      if (selectedIds.value.size !== 1) return
      const element = shapes.value.find(item => selectedIds.value.has(item.id))
      return element?.kind === 'text' ? element : undefined
    }),
    isPlacingShape,
    prepareShape,
    cancelShapePlacement,
    attachShapes,
    addStroke,
    saveText,
    setTextVisible,
    clearSelection,
    cancelMarquee: (event?: PointerEvent) => cancelMarquee?.(event),
    selectionSize: computed(() => selectedIds.value.size),
    deleteSelection,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
