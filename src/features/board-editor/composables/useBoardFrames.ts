import { computed, shallowRef } from 'vue'
import type { Ref } from 'vue'
import type { BoardElement, BoardFrame, BoardScene, FramePreset, Point, ShapeBounds } from '../../../shared/boardScene'
import { assignFrames, containingFrame, defaultFrameBackground, presetFrameBounds, setFrameLinks } from '../domain/boardFrames'
import { nameElements } from '../domain/boardNames'
import { minimumShapeSize } from '../domain/shapes'

type Options = {
  scene: Readonly<Ref<BoardScene>>
  selected: Readonly<Ref<readonly BoardElement[]>>
  commit: (scene: BoardScene) => void
  onLinkChange: () => void
  onPlace: (frame: BoardFrame, scene: BoardScene) => void
  onBackgroundChange: (id: string, background: string | null) => void
  newId?: () => string | undefined
}

export function useBoardFrames({ scene, selected, commit, onLinkChange, onPlace, onBackgroundChange, newId = () => crypto.randomUUID() }: Options) {
  const pendingFrame = shallowRef<FramePreset>()
  const isPlacingFrame = computed(() => pendingFrame.value !== undefined)
  const selectedFrame = computed(() => selected.value.find(element => element.kind === 'frame'))
  const canUnlinkFrame = computed(() => selected.value.some(element => Boolean(element.frameId)))
  const linkTarget = computed(() => selected.value.some(element => element.kind === 'frame' || element.frameId)
    ? undefined : containingFrame(scene.value, selected.value))

  function prepareFrame(preset: FramePreset) {
    pendingFrame.value = preset
  }

  function cancelFramePlacement() {
    pendingFrame.value = undefined
  }

  function placeFrame(preset: FramePreset, bounds: ShapeBounds) {
    const id = newId()
    if (!id) {
      return
    }
    const draft: BoardFrame = { ...bounds, id, kind: 'frame', preset }
    const namedScene = nameElements([...scene.value, draft])
    const frame = namedScene.at(-1)
    if (frame?.kind === 'frame') {
      onPlace(frame, assignFrames(namedScene, new Set(), frame))
      cancelFramePlacement()
    }
  }

  function placePresetFrame(origin: Point) {
    const preset = pendingFrame.value
    const bounds = preset && presetFrameBounds(preset, origin)
    if (preset && bounds) {
      placeFrame(preset, bounds)
      return true
    }
    return false
  }

  function placeFreeFrame(bounds: ShapeBounds) {
    if (pendingFrame.value === 'free' && bounds.width >= minimumShapeSize && bounds.height >= minimumShapeSize) {
      placeFrame('free', bounds)
    }
  }

  function setFrameBackground(background: string | null) {
    const frame = selectedFrame.value
    const current = frame?.background === undefined ? defaultFrameBackground : frame.background
    if (!frame || background === current) {
      return
    }

    onBackgroundChange(frame.id, background)
    commit(scene.value.map(element => element === frame ? { ...frame, background } : element))
  }

  function unlinkFrame() {
    const ids = new Set(selected.value.filter(element => Boolean(element.frameId)).map(element => element.id))
    if (ids.size) {
      onLinkChange()
      commit(setFrameLinks(scene.value, ids, null))
    }
  }

  function linkFrame() {
    const frame = linkTarget.value
    if (frame) {
      onLinkChange()
      commit(setFrameLinks(scene.value, new Set(selected.value.map(element => element.id)), frame.id))
    }
  }

  return {
    isPlacingFrame, pendingFrame: computed(() => pendingFrame.value), selectedFrame, canUnlinkFrame, linkTarget,
    prepareFrame, cancelFramePlacement, placePresetFrame, placeFreeFrame, setFrameBackground, linkFrame, unlinkFrame,
  }
}
