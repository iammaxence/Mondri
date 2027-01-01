const mib = 1024 * 1024

export const archiveLimits = {
  bytes: 96 * mib,
  unpackedBytes: 128 * mib,
  documentBytes: 8 * mib,
  imageBytes: 20 * mib,
  imageDimension: 16_384,
  imagePixels: 64_000_000,
} as const

export function validArchiveImageDimensions(width: number, height: number) {
  return width > 0 && height > 0 && width <= archiveLimits.imageDimension &&
    height <= archiveLimits.imageDimension && width * height <= archiveLimits.imagePixels
}

// Uncompressed bitmap rows already contain the complete raster. Check their
// layout, including palette entries referenced by indexed pixels.
export function validArchiveBitmap(bytes: Uint8Array) {
  if (bytes.length < 26 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    return false
  }
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const offset = header.getUint32(10, true)
  const dibSize = header.getUint32(14, true)
  const core = dibSize === 12
  if ((!core && ![40, 52, 56, 108, 124].includes(dibSize)) || 14 + dibSize > bytes.length) {
    return false
  }
  const width = core ? header.getUint16(18, true) : header.getInt32(18, true)
  const height = core ? header.getUint16(20, true) : Math.abs(header.getInt32(22, true))
  const planes = header.getUint16(core ? 22 : 26, true)
  const depth = header.getUint16(core ? 24 : 28, true)
  const compression = core ? 0 : header.getUint32(30, true)
  const declaredSize = header.getUint32(2, true)
  if (!validArchiveImageDimensions(width, height) || planes !== 1 || ![1, 4, 8, 16, 24, 32].includes(depth) ||
      (compression !== 0 && (compression !== 3 || (depth !== 16 && depth !== 32))) ||
      (declaredSize !== 0 && declaredSize !== bytes.length)) {
    return false
  }
  const stride = 4 * Math.ceil(width * depth / 32)
  const paletteStart = 14 + dibSize + (compression === 3 && dibSize === 40 ? 12 : 0)
  const paletteCapacity = depth <= 8 ? 2 ** depth : 0
  const paletteSize = paletteCapacity && (core ? paletteCapacity : header.getUint32(46, true) || paletteCapacity)
  if (paletteSize > paletteCapacity || offset < paletteStart + paletteSize * (core ? 3 : 4) ||
      offset + stride * height > bytes.length) {
    return false
  }
  if (compression === 3) {
    const masks = [54, 58, 62].map(index => header.getUint32(index, true))
    if (masks.some((mask, index) => !mask || mask >= 2 ** depth ||
      masks.slice(0, index).some(previous => (previous & mask) !== 0))) {
      return false
    }
  }
  if (paletteSize && paletteSize < paletteCapacity) {
    const mask = paletteCapacity - 1
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const bit = column * depth
        const value = bytes[offset + row * stride + Math.floor(bit / 8)]!
        if (((value >> (8 - depth - bit % 8)) & mask) >= paletteSize) {
          return false
        }
      }
    }
  }
  return true
}
