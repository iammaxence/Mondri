import { randomUUID } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { imageSize } from 'image-size'
import sharp from 'sharp'
import yauzl from 'yauzl'
import { archiveMediaTypes, boardArchiveSchema, boardAssetIds, decodeArchiveElement } from './boardArchiveSchema.js'
import { archiveLimits, validArchiveBitmap, validArchiveImageDimensions } from './boardArchiveLimits.js'

const requiredFiles = ['board.json', 'context.md', 'preview.png']
const imagePath = /^assets\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|avif|bmp)$/

export class ArchiveError extends Error {}

async function archiveFiles(bytes) {
  const zip = await yauzl.fromBufferPromise(bytes, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true })
  const files = new Map()
  let total = 0
  try {
    if (zip.entryCount > 259) {
      throw new ArchiveError('The archive contains too many files.')
    }
    for await (const entry of zip.eachEntry()) {
      const { fileName, uncompressedSize, externalFileAttributes } = entry
      const unixType = (externalFileAttributes >>> 16) & 0xf000
      if ((!requiredFiles.includes(fileName) && !imagePath.test(fileName)) || files.has(fileName) ||
          (unixType !== 0 && unixType !== 0x8000) || entry.isEncrypted()) {
        throw new ArchiveError('The archive contains an unexpected, duplicate, or encrypted file.')
      }
      const limit = fileName === 'board.json' || fileName === 'context.md' ? archiveLimits.documentBytes : archiveLimits.imageBytes
      if (uncompressedSize > limit || total + uncompressedSize > archiveLimits.unpackedBytes) {
        throw new ArchiveError('The unpacked archive is too large.')
      }
      const stream = await zip.openReadStreamPromise(entry)
      const chunks = []
      let size = 0
      let checksum = 0
      for await (const chunk of stream) {
        size += chunk.length
        total += chunk.length
        if (size > limit || total > archiveLimits.unpackedBytes) {
          throw new ArchiveError('The unpacked archive is too large.')
        }
        checksum = crc32(chunk, checksum)
        chunks.push(chunk)
      }
      if (checksum !== entry.crc32) {
        throw new ArchiveError('A file in the archive is corrupt.')
      }
      files.set(fileName, Buffer.concat(chunks, size))
    }
  } finally {
    zip.close()
  }
  if (!requiredFiles.every(file => files.has(file))) {
    throw new ArchiveError('The archive is missing board.json, context.md, or preview.png.')
  }
  return files
}

const decodedFormats = { png: 'png', jpg: 'jpeg', gif: 'gif', webp: 'webp', avif: 'heif' }

async function verifyImage(bytes, extension) {
  if (extension === 'bmp') {
    if (!validArchiveBitmap(bytes)) {
      throw new ArchiveError('An image in the archive contains invalid or unsupported bitmap data.')
    }
    return
  }

  try {
    if (imageSize(bytes).type !== extension) {
      throw new ArchiveError('An image in the archive has an unsupported format.')
    }
    const image = sharp(bytes, { animated: true, failOn: 'warning', limitInputPixels: archiveLimits.imagePixels })
    const { format, width, height, pageHeight, pages, compression } = await image.metadata()
    const frameHeight = pageHeight ?? height
    if (format !== decodedFormats[extension] || (extension === 'avif' && compression !== 'av1') ||
        !validArchiveImageDimensions(width, frameHeight) || width * frameHeight * (pages ?? 1) > archiveLimits.imagePixels) {
      throw new ArchiveError('An image in the archive has an unsupported format or dimensions.')
    }
    await image.raw({ depth: 'uchar' }).toBuffer()
  } catch (error) {
    if (error instanceof ArchiveError) {
      throw error
    }
    throw new ArchiveError('An image in the archive cannot be decoded within the supported limits.')
  }
}

export async function inspectBoardArchive(bytes) {
  let files
  let data
  try {
    files = await archiveFiles(bytes)
    const decoder = new TextDecoder('utf-8', { fatal: true })
    data = JSON.parse(decoder.decode(files.get('board.json')))
    decoder.decode(files.get('context.md'))
  } catch (error) {
    if (error instanceof ArchiveError) {
      throw error
    }
    throw new ArchiveError('Choose a valid Mondri ZIP archive.')
  }
  const result = boardArchiveSchema.safeParse(data)
  if (!result.success) {
    throw new ArchiveError('board.json does not match the Mondri archive version 1 schema.')
  }
  const archive = result.data
  const scene = archive.elements.map(decodeArchiveElement)
  const expected = new Set(boardAssetIds(scene))
  const assetIds = new Set()
  const paths = new Set()
  const images = archive.assets.map(asset => {
    const extension = asset.path.split('.').at(-1)
    const content = files.get(asset.path)
    if (!expected.has(asset.id) || !content || assetIds.has(asset.id) || paths.has(asset.path) ||
        archiveMediaTypes[extension] !== asset.mediaType) {
      throw new ArchiveError('The archive contains invalid, missing, or undeclared image references.')
    }
    paths.add(asset.path)
    assetIds.add(asset.id)
    return { ...asset, bytes: content }
  })
  if (expected.size !== assetIds.size || files.size !== requiredFiles.length + paths.size) {
    throw new ArchiveError('The archive contains invalid, missing, or undeclared image references.')
  }

  const groupIds = new Set(archive.groups.map(group => group.id))
  const connectorIds = new Set(archive.connectors.map(connector => connector.id))
  const sceneIds = new Set(scene.map(element => element.id))
  const allIds = new Set([...sceneIds, ...groupIds, ...connectorIds, ...assetIds])
  if (sceneIds.size !== scene.length || groupIds.size !== archive.groups.length ||
      connectorIds.size !== archive.connectors.length ||
      allIds.size !== sceneIds.size + groupIds.size + connectorIds.size + assetIds.size ||
      scene.some(element => element.groupId && !groupIds.has(element.groupId))) {
    throw new ArchiveError('The archive contains duplicate identifiers or invalid group references.')
  }
  const relationships = archive.connectors.flatMap(connector => connector.connections.map((connection, index) => ({
    id: `${connector.id}:${index}`, connectorId: connector.id, kind: connection.relation,
    fromElementId: connection.from.elementId, toElementId: connection.to.elementId,
    fromSide: connection.from.side, toSide: connection.to.side, label: connection.label,
  })))
  if (relationships.length > 20_000) {
    throw new ArchiveError('The archive contains too many connections.')
  }
  await verifyImage(files.get('preview.png'), 'png')
  for (const image of images) {
    await verifyImage(image.bytes, image.path.split('.').at(-1))
  }
  return { board: archive.board, scene, groups: archive.groups, relationships, images, assetIds }
}

export function copyArchive({ board, scene, groups, relationships, images }) {
  const ids = new Map([...scene, ...groups, ...images].map(item => [item.id, randomUUID()]))
  const connectorIds = new Map([...new Set(relationships.map(edge => edge.connectorId))].map(id => [id, randomUUID()]))
  function copyDrawing(drawing, id) {
    return drawing.kind === 'image' ? { ...drawing, id, assetId: ids.get(drawing.assetId) } : { ...drawing, id }
  }
  return {
    name: board.name,
    images: images.map(image => ({ ...image, id: ids.get(image.id) })),
    groups: groups.map(group => ({ ...group, id: ids.get(group.id) })),
    scene: scene.map(element => {
      const copy = copyDrawing(element, ids.get(element.id))
      if (element.kind === 'frame') {
        return copy
      }
      return {
        ...copy, groupId: ids.get(element.groupId), frameId: element.frameId === null ? null : ids.get(element.frameId),
        ...(element.kind === 'fused' && { parts: element.parts.map(part => ({ ...part, drawing: copyDrawing(part.drawing, randomUUID()) })) }),
      }
    }),
    relationships: relationships.map(edge => ({
      ...edge, id: randomUUID(), connectorId: connectorIds.get(edge.connectorId),
      fromElementId: ids.get(edge.fromElementId), toElementId: ids.get(edge.toElementId),
    })),
  }
}
