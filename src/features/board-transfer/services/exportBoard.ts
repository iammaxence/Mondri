import { strToU8, zipSync } from 'fflate'
import { archiveConnectors, archiveMediaTypes, boardAssetIds, encodeArchiveElement } from '../../../shared/boardArchive'
import type { BoardArchive } from '../../../shared/boardArchive'
import { archiveLimits, validArchiveBitmap, validArchiveImageDimensions } from '../../../shared/boardArchiveLimits'
import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import { boardContext } from '../domain/boardContext'

type ExportBoard = Omit<BoardArchive['board'], 'importedInstructions'> & {
  importedInstructions?: readonly string[]
  scene: BoardScene; groups?: readonly BoardGroup[]; relationships?: readonly BoardRelationship[]
}

async function decodeArchiveImage(blob: Blob) {
  const image = await createImageBitmap(blob)
  if (!validArchiveImageDimensions(image.width, image.height)) {
    image.close()
    throw new Error('The board contains an image whose dimensions exceed the archive limit.')
  }
  return image
}

async function encodeBitmap(image: ImageBitmap) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Mondri could not convert a bitmap for the archive.')
  }
  context.drawImage(image, 0, 0)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(png => png ? resolve(png) : reject(new Error('Mondri could not convert a bitmap for the archive.')), 'image/png')
  })
}

export async function exportBoardArchive(
  board: ExportBoard,
  workspaceBrief: string,
  preview: (images: ReadonlyMap<string, CanvasImageSource>) => Promise<Blob>,
) {
  const files: Record<string, Uint8Array> = {}
  const bitmaps = new Map<string, ImageBitmap>()
  const assets: BoardArchive['assets'] = []
  let bytes = 0
  try {
    for (const id of boardAssetIds(board.scene)) {
      const response = await fetch('/api/board-images/' + encodeURIComponent(id))
      if (!response.ok) {
        throw new Error('A referenced image could not be loaded.')
      }
      const image = await response.blob()
      const media = Object.entries(archiveMediaTypes).find(([, type]) => type === image.type)
      if (!media || image.size > archiveLimits.imageBytes) {
        throw new Error('The board contains an unsupported image or exceeds the archive size limit.')
      }
      let [extension, mediaType] = media
      const bitmap = await decodeArchiveImage(image)
      bitmaps.set(id, bitmap)
      let data = new Uint8Array(await image.arrayBuffer())
      if (extension === 'bmp' && !validArchiveBitmap(data)) {
        extension = 'png'
        mediaType = archiveMediaTypes.png
        data = new Uint8Array(await (await encodeBitmap(bitmap)).arrayBuffer())
      }
      if (data.length > archiveLimits.imageBytes || bytes + data.length > archiveLimits.unpackedBytes) {
        throw new Error('The board exceeds the archive size limit.')
      }
      bytes += data.length
      const path = `assets/${id}.${extension}`
      files[path] = data
      assets.push({ id, path, mediaType })
    }
    const archive: BoardArchive = {
      schemaVersion: 1,
      board: { id: board.id, name: board.name, instructions: board.instructions, importedInstructions: board.importedInstructions },
      elements: board.scene.map(encodeArchiveElement), connectors: archiveConnectors(board.relationships ?? []),
      groups: board.groups ?? [], assets,
    }
    files['board.json'] = strToU8(JSON.stringify(archive))
    files['context.md'] = strToU8(boardContext(archive, workspaceBrief))
    const previewImage = await preview(bitmaps)
    if (previewImage.type !== archiveMediaTypes.png || previewImage.size > archiveLimits.imageBytes) {
      throw new Error('The board preview is unsupported or exceeds the archive size limit.')
    }
    files['preview.png'] = new Uint8Array(await previewImage.arrayBuffer())
    if (files['board.json'].length > archiveLimits.documentBytes || files['context.md'].length > archiveLimits.documentBytes ||
        Object.values(files).reduce((total, file) => total + file.length, 0) > archiveLimits.unpackedBytes) {
      throw new Error('The board exceeds the archive size limit.')
    }
    const zip = zipSync(files)
    if (zip.length > archiveLimits.bytes) {
      throw new Error('The board exceeds the archive size limit.')
    }
    return new Blob([new Uint8Array(zip)], { type: 'application/zip' })
  } finally {
    bitmaps.forEach(image => image.close())
  }
}
