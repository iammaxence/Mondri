import Konva from 'konva'
import { computed, ref, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { applyShapeBounds, applyStroke, applyTextNode, bakeGroupedText, createShapeNode, createStrokeNode, createTextNode, readShapeBounds, readStroke, readTextPlacement, reflowTextNode } from './shapeRenderer'
import { boundsBetween, expandSelection, intersectsBounds, selectionGrouping, setSelectionGroup, translateSelection } from './boardSelection'
import { reorderStack } from './boardStacking'
import type { StackingMove } from './boardStacking'
import { boardName, nameElements, resolveGroups } from './boardNames'
import { minimumTextWidth } from './boardText'
import { emptyBoardHistory, recordBoardEdit, stepBoardHistory } from './boardHistory'
import type { BoardHistory } from './boardHistory'
import { createShape, minimumShapeSize } from './shapes'
import type { Point, ShapeBounds, ShapeKind } from './shapes'
import type { BoardElement, BoardGroup, BoardScene, BoardStroke, BoardText } from '../../shared/boardScene'

const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const rectangleAnchors = [...corners, 'middle-left', 'middle-right', 'top-center', 'bottom-center']

export function useBoardShapes(
  initialShapes: BoardScene,
  shapeEditingBlocked: Readonly<Ref<boolean>>,
  onEdit: (shapes: BoardScene, groups: readonly BoardGroup[]) => void,
  initialGroups: readonly BoardGroup[] = [],
  historyOptions?: { initial: BoardHistory; onChange: (history: BoardHistory) => void },
) {
  const pendingShape = ref<ShapeKind>()
  const isPlacingShape = computed(() => pendingShape.value !== undefined)
  const shapeMenuPosition = shallowRef<Point>()
  const shapes = shallowRef(nameElements(initialShapes))
  const groups = shallowRef(resolveGroups(initialShapes, initialGroups))
  const selectedIds = shallowRef<ReadonlySet<string>>(new Set())
  const grouping = computed(() => selectionGrouping(shapes.value, selectedIds.value))
  const nodes = new Map<string, Konva.Shape>()
  let renderElement: ((element: BoardElement) => Konva.Shape) | undefined
  let selectIds: ((ids: Iterable<string>) => void) | undefined
  let transformer: Konva.Transformer | undefined
  let contentLayer: Konva.Layer | undefined
  let preview: Konva.Rect | undefined
  let drag: { node: Konva.Shape; origin: Point; ids: ReadonlySet<string> } | undefined
  let history = historyOptions?.initial ?? emptyBoardHistory

  const canDragShapes = computed(() => !shapeEditingBlocked.value && !isPlacingShape.value)
  watch(canDragShapes, (enabled) => {
    nodes.forEach(node => node.draggable(enabled))
  }, { flush: 'sync' })

  let cancelMarquee: ((event?: PointerEvent) => void) | undefined

  function clearSelection() {
    cancelMarquee?.()
    transformer?.stopTransform()
    selectedIds.value = new Set()
    transformer?.nodes([])
  }

  watch(shapeEditingBlocked, (active) => {
    if (!active) {
      return
    }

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

  function commit(scene: BoardScene, records = groups.value) {
    if (scene === shapes.value && records === groups.value) {
      return
    }

    history = recordBoardEdit(history, { scene: shapes.value, groups: groups.value })
    shapes.value = nameElements(scene)
    groups.value = resolveGroups(shapes.value, records)
    historyOptions?.onChange(history)
    onEdit(shapes.value, groups.value)
  }

  function restoreHistory(direction: 'undo' | 'redo') {
    if (drag || transformer?.isTransforming()) {
      return
    }

    const current = { scene: shapes.value, groups: groups.value }
    const step = stepBoardHistory(history, current, direction)
    if (!step) {
      return
    }

    const selection = selectedIds.value
    clearSelection()
    closeShapeMenu()
    const nextElements = new Map(step.snapshot.scene.map(element => [element.id, element]))
    current.scene.forEach(element => {
      if (nextElements.get(element.id) !== element) {
        nodes.get(element.id)?.destroy()
        nodes.delete(element.id)
      }
    })
    shapes.value = step.snapshot.scene
    groups.value = step.snapshot.groups
    shapes.value.forEach((element, index) => {
      const node = nodes.get(element.id) ?? renderElement?.(element)
      node?.zIndex(index)
    })
    selectIds?.([...selection].filter(id => nextElements.has(id)))
    contentLayer?.draw()

    history = step.history
    historyOptions?.onChange(history)
    onEdit(shapes.value, groups.value)
  }

  const looseSelection = computed(() => shapes.value.filter(element =>
    !element.groupId && selectedIds.value.has(element.id)))

  function renameElement(id: string, value: string) {
    const name = boardName(value)
    if (!name || !shapes.value.some(element => element.id === id && element.name !== name)) {
      return
    }

    commit(shapes.value.map(element => element.id === id ? { ...element, name } : element))
  }

  function renameGroup(id: string, value: string) {
    const name = boardName(value)
    if (!name || !groups.value.some(group => group.id === id && group.name !== name)) {
      return
    }

    commit(shapes.value, groups.value.map(group => group.id === id ? { ...group, name } : group))
  }

  function addSelectionToGroup(id: string) {
    if (!groups.value.some(group => group.id === id) || !looseSelection.value.length) {
      return
    }

    commit(setSelectionGroup(shapes.value, new Set(looseSelection.value.map(element => element.id)), id))
    selectIds?.(shapes.value.filter(element => element.groupId === id).map(element => element.id))
  }

  function removeGroupMember(id: string) {
    const groupId = shapes.value.find(element => element.id === id)?.groupId
    if (!groupId) {
      return
    }

    const members = shapes.value.filter(element => element.groupId === groupId)
    const removed = members.length <= 2 ? members.map(element => element.id) : [id]
    commit(setSelectionGroup(shapes.value, new Set(removed)))
    selectIds?.(selectedIds.value)
  }

  function selectionBounds(ids: readonly string[]): ShapeBounds | undefined {
    const bounds = ids.flatMap(id => {
      const node = nodes.get(id)
      const layer = node?.getLayer()
      return node && layer ? [node.getClientRect({ relativeTo: layer })] : []
    })
    if (!bounds.length) {
      return
    }

    const x = Math.min(...bounds.map(rect => rect.x))
    const y = Math.min(...bounds.map(rect => rect.y))
    return {
      x, y,
      width: Math.max(...bounds.map(rect => rect.x + rect.width)) - x,
      height: Math.max(...bounds.map(rect => rect.y + rect.height)) - y,
    }
  }

  function reveal(ids: readonly string[], visibleIds = ids): Point | undefined {
    selectIds?.(ids)
    const bounds = selectionBounds(visibleIds)
    if (bounds) {
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    }
  }

  function previewStackingTarget(ids: readonly string[], colors: readonly [string, string]): ShapeBounds | undefined {
    preview?.destroy()
    preview = undefined
    const layer = contentLayer
    const bounds = selectionBounds(ids)
    if (!layer || !bounds) {
      return
    }

    const zoom = layer.scaleX()
    const padding = 6 / zoom
    const width = bounds.width + padding * 2
    const height = bounds.height + padding * 2
    preview = new Konva.Rect({
      name: 'stacking-target-preview',
      x: bounds.x - padding,
      y: bounds.y - padding,
      width,
      height,
      cornerRadius: padding,
      listening: false,
      strokeWidth: 3 / zoom,
      dash: [0.1 / zoom, 7 / zoom],
      lineCap: 'round',
      strokeLinearGradientStartPoint: { x: 0, y: 0 },
      strokeLinearGradientEndPoint: { x: width, y: height },
      strokeLinearGradientColorStops: [0, colors[0], 0.45, colors[1], 1, colors[0]],
    })
    layer.add(preview)
    return bounds
  }

  function changeStacking(move: StackingMove) {
    const next = reorderStack(shapes.value, selectedIds.value, move)
    if (next === shapes.value) {
      return
    }

    next.forEach((element, index) => nodes.get(element.id)?.zIndex(index))
    transformer?.moveToTop()
    preview?.moveToTop()
    contentLayer?.draw()
    commit(next)
  }

  function deleteSelection() {
    closeShapeMenu()
    const ids = selectedIds.value
    if (!ids.size) {
      return
    }

    clearSelection()
    const next = shapes.value.filter(shape => !ids.has(shape.id))
    ids.forEach(id => {
      nodes.get(id)?.destroy()
      nodes.delete(id)
    })
    commit(next)
  }

  function updateGrouping(groupId?: string) {
    closeShapeMenu()
    const next = setSelectionGroup(shapes.value, selectedIds.value, groupId)
    if (next === shapes.value) {
      return
    }

    commit(next)
    selectIds?.(selectedIds.value)
  }

  function groupSelection() {
    if (grouping.value.canGroup) {
      updateGrouping(crypto.randomUUID())
    }
  }

  function addToGroup() {
    const { targetGroupId } = grouping.value
    if (targetGroupId) {
      updateGrouping(targetGroupId)
    }
  }

  function ungroupSelection() {
    if (grouping.value.canUngroup) {
      updateGrouping()
    }
  }

  function openSelectionMenu() {
    const bounds = transformer?.getClientRect()
    if (bounds && selectedIds.value.size) {
      shapeMenuPosition.value = { x: bounds.x, y: bounds.y + bounds.height }
    }
  }

  function addStroke(stroke: BoardStroke) {
    renderElement?.(stroke)
    commit([...shapes.value, stroke])
  }

  function setTextVisible(id: string, visible: boolean) {
    nodes.get(id)?.visible(visible)
  }

  function saveText(text: BoardText) {
    const persisted = nodes.get(text.id)
    const node = persisted instanceof Konva.Text ? persisted : renderElement?.(text)
    if (!(node instanceof Konva.Text)) {
      return
    }

    applyTextNode(node, text)
    const current = shapes.value.find(element => element.id === text.id)
    const updated = { ...text, height: node.height(), name: current?.name, groupId: current?.groupId }
    const next = persisted
      ? shapes.value.map(element => element.id === text.id ? updated : element)
      : [...shapes.value, updated]
    transformer?.forceUpdate()
    commit(next)
  }

  function attachShapes(canvas: Konva.Stage, selectionColor?: string, editText?: (text: BoardText) => void) {
    const layer = new Konva.Layer()
    canvas.add(layer)
    contentLayer = layer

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

    function finishTransform(targets: readonly Konva.Node[], grouped: boolean) {
      const transformed = new Map(targets.map(node => [node.id(), node]))
      const current = shapes.value
      const next = current.map(element => {
        const node = transformed.get(element.id)
        if (!(node instanceof Konva.Shape)) {
          return element
        }

        if (element.kind === 'stroke') {
          const updated = readStroke(node, element)
          applyStroke(node, updated)
          return updated
        }

        if (element.kind === 'text') {
          if (!(node instanceof Konva.Text)) {
            return element
          }
          return grouped ? bakeGroupedText(node, element) : readTextPlacement(node, element)
        }

        const bounds = readShapeBounds(node)
        applyShapeBounds(node, bounds)
        const rotation = node.rotation() || undefined
        return bounds.x === element.x && bounds.y === element.y &&
          bounds.width === element.width && bounds.height === element.height && rotation === (element.rotation || undefined)
          ? element : { ...element, ...bounds, rotation }
      })
      transformer?.forceUpdate()
      if (next.some((element, index) => element !== current[index])) {
        commit(next)
      }
    }

    function select(ids: Iterable<string>) {
      const selectionIds = expandSelection(shapes.value, new Set(ids))
      const selection = [...nodes.values()].filter(node => selectionIds.has(node.id()))
      if (!selection.length) {
        clearSelection()
        return
      }

      selectedIds.value = selectionIds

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

        let changed = false
        transformer.on('transformstart', () => { changed = false })
        transformer.on('transform', () => { changed = true })
        transformer.on('transformend', () => {
          const targets = transformer?.nodes() ?? []
          if (targets.length > 1 && changed) {
            finishTransform(targets, true)
          }
        })
      }

      const [node] = selection
      const selected = shapes.value.filter(element => selectionIds.has(element.id))
      const groupId = selected[0]?.groupId
      const singleGroup = selection.length > 1 && !!groupId && selected.every(element => element.groupId === groupId)
      transformer.resizeEnabled(selection.length === 1 || singleGroup)
      transformer.rotateEnabled(selection.length === 1 || singleGroup)
      transformer.nodes([...selection])
      transformer.moveToTop()
      if (selection.length !== 1 || !node) {
        transformer.keepRatio(true)
        transformer.enabledAnchors(corners)
        // Shape outlines keep a fixed width. Exclude them from the scaling box
        // so their changing share of its size cannot distort later drag steps.
        transformer.ignoreStroke(singleGroup && selected.some(element => element.kind !== 'stroke'))
        transformer.boundBoxFunc((previous, next) => {
          const { x, y } = layer.getAbsoluteScale()
          return next.width < x || next.height < y ? previous : next
        })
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

    selectIds = select

    function addShapeNode(shape: BoardElement) {
      const node = shape.kind === 'stroke' ? createStrokeNode(shape)
        : shape.kind === 'text' ? createTextNode(shape)
        : createShapeNode(shape)
      if (node instanceof Konva.Text) {
        node.on('transform', () => {
          if ((transformer?.nodes().length ?? 0) <= 1) {
            reflowTextNode(node)
          }
        })
      }

      node.on('dragstart', () => {
        // The Transformer starts its own drag on the other attached nodes.
        if (drag) {
          return
        }
        const ids = selectedIds.value
        drag = { node, origin: node.position(), ids: ids.has(shape.id) ? ids : new Set([shape.id]) }
      })

      node.on('dragend', () => {
        if (drag?.node !== node) {
          return
        }

        const { origin, ids } = drag
        drag = undefined
        const next = translateSelection(shapes.value, ids, { x: node.x() - origin.x, y: node.y() - origin.y })
        if (next === shapes.value) {
          return
        }

        transformer?.forceUpdate()
        commit(next)
      })

      node.on('transformend', () => {
        if ((transformer?.nodes().length ?? 0) <= 1) {
          finishTransform([node], false)
        }
      })
      nodes.set(shape.id, node)
      node.draggable(canDragShapes.value)
      layer.add(node)
      return node
    }

    renderElement = addShapeNode
    shapes.value.forEach(addShapeNode)

    canvas.on('pointerclick', (event) => {
      if (shapeEditingBlocked.value || drag || event.evt.shiftKey || event.evt.button !== 0) {
        return
      }

      const id = event.target.id()
      if (selectedIds.value.size > 1 && selectedIds.value.has(id)) {
        select([id])
      }
    })

    canvas.on('dblclick dbltap', (event) => {
      if (shapeEditingBlocked.value || isPlacingShape.value) {
        return
      }

      const element = shapes.value.find(item => item.id === event.target.id())
      if (element?.kind === 'text') {
        editText?.(element)
      }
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
      if (!selectedIds.value.has(node.id())) {
        select([node.id()])
      }
      shapeMenuPosition.value = point
    })

    let marquee: { pointerId: number; origin: Point; additive: boolean; box: Konva.Rect } | undefined

    function dismissMarquee(event?: PointerEvent) {
      if (!marquee || (event && marquee.pointerId !== event.pointerId)) {
        return
      }

      const { pointerId, box } = marquee
      marquee = undefined
      box.destroy()
      const content = canvas.getContent()
      if (content.hasPointerCapture?.(pointerId)) {
        content.releasePointerCapture(pointerId)
      }
    }

    cancelMarquee = dismissMarquee

    canvas.on('pointermove pointerup pointercancel', (event) => {
      if (!marquee || event.evt.pointerId !== marquee.pointerId) {
        return
      }
      if (event.type === 'pointercancel') {
        dismissMarquee(event.evt)
        return
      }

      const point = layer.getRelativePointerPosition()
      if (!point) {
        return
      }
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
      if (selection) {
        select(selection.map(node => node.id()))
      }
    })

    canvas.on('pointerdown', (event) => {
      if (shapeEditingBlocked.value || marquee || event.evt.button !== 0 || (transformer && event.target.getParent() === transformer)) {
        return
      }

      const nodeAtPointer = nodes.get(event.target.id())
      if (nodeAtPointer) {
        pendingShape.value = undefined
        if (event.evt.shiftKey) {
          const id = nodeAtPointer.id()
          const ids = selectedIds.value
          if (ids.has(id)) {
            const members = expandSelection(shapes.value, new Set([id]))
            select([...ids].filter(selectedId => !members.has(selectedId)))
          } else {
            select([...ids, id])
          }
        } else if (!selectedIds.value.has(nodeAtPointer.id())) {
          select([nodeAtPointer.id()])
        }
        return
      }

      const kind = pendingShape.value
      const point = layer.getRelativePointerPosition()
      if (!point) {
        return
      }
      if (!kind) {
        const additive = event.evt.shiftKey
        if (!additive) {
          clearSelection()
        }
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
      const node = addShapeNode(shape)
      commit([...shapes.value, shape])
      pendingShape.value = undefined
      select([node.id()])
    })

    return layer
  }

  return {
    scene: computed(() => shapes.value),
    groups,
    selectedIds,
    looseSelection,
    renameElement,
    renameGroup,
    addSelectionToGroup,
    removeGroupMember,
    reveal,
    previewStackingTarget,
    changeStacking,
    restoreHistory,
    selectedText: computed(() => {
      if (selectedIds.value.size !== 1) {
        return
      }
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
    grouping,
    groupSelection,
    addToGroup,
    ungroupSelection,
    openSelectionMenu,
    closeShapeMenu,
    shapeMenuPosition,
  }
}
