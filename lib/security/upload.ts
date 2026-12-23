import 'server-only'

import sharp from 'sharp'

export const maxUploadBytes = 3_500_000
const photoTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const videoTypes = new Map([['video/mp4', 'mp4'], ['video/webm', 'webm'], ['video/quicktime', 'mov']])

export async function encodePhoto(file: File, size = 1920) {
  if (!photoTypes.has(file.type) || file.size < 1 || file.size > maxUploadBytes) return null
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 })
    const { format } = await image.metadata()
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') return null
    return await image.rotate().resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 83 }).toBuffer()
  } catch {
    return null
  }
}

export async function videoExtension(file: File) {
  const extension = videoTypes.get(file.type)
  if (!extension || file.size < 12 || file.size > maxUploadBytes) return null
  const signature = Buffer.from(await file.slice(0, 12).arrayBuffer())
  const valid = extension === 'webm' ? signature.readUInt32BE(0) === 0x1a45dfa3 : signature.toString('ascii', 4, 8) === 'ftyp'
  return valid ? extension : null
}
