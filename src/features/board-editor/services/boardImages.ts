import { z } from 'zod'
import { requestValidated } from '../../../shared/localApi'

export const boardImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp']
const maxImageSize = 20 * 1024 * 1024
const imagesPath = '/board-images'
const imageUploadResponse = z.looseObject({ id: z.string().min(1) })

export function boardImageUrl(assetId: string) {
  return '/api' + imagesPath + '/' + encodeURIComponent(assetId)
}

export async function importBoardImage(file: File, signal: AbortSignal) {
  if (!boardImageTypes.includes(file.type)) {
    throw new Error('Choose a PNG, JPEG, WebP, GIF, AVIF, or BMP image.')
  }
  if (file.size > maxImageSize) {
    throw new Error('Choose an image up to 20 MB.')
  }

  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
  } catch {
    throw new Error('Mondri could not open this image.')
  } finally {
    URL.revokeObjectURL(url)
  }
  signal.throwIfAborted()
  const { id } = await requestValidated(imagesPath, imageUploadResponse, 'Mondri received an invalid image ID from local storage.', 'POST', file, signal)
  return { assetId: id, width: image.naturalWidth, height: image.naturalHeight }
}
