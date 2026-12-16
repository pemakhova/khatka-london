// Підготовка фото й відео перед завантаженням.

export const MAX_PHOTOS = 10
export const MAX_VIDEOS = 2
export const VIDEO_SECONDS = 15
const VIDEO_MAX_BYTES = 25 * 1024 * 1024

// Фото: зменшуємо до 1600px і перетворюємо на JPEG (~300 КБ).
export async function prepareImage(file, max = 1600) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82))
  return { type: 'image', blob, ext: 'jpg', contentType: 'image/jpeg' }
}

export function videoDuration(file) {
  return new Promise((res) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => { res(v.duration); URL.revokeObjectURL(v.src) }
    v.onerror = () => res(NaN)
    v.src = URL.createObjectURL(file)
  })
}

const canTrim = () =>
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLVideoElement !== 'undefined' &&
  ('captureStream' in HTMLVideoElement.prototype || 'mozCaptureStream' in HTMLVideoElement.prototype)

// Відтворює перші 15 секунд і записує їх у новий файл (займає ~15 с).
function trimVideo(file, seconds = VIDEO_SECONDS) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.src = URL.createObjectURL(file)
    v.playsInline = true
    v.muted = false
    v.volume = 0.0001 // звук записується, але майже не чутно
    v.onloadedmetadata = async () => {
      try {
        const stream = (v.captureStream || v.mozCaptureStream).call(v)
        const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
          .find((m) => MediaRecorder.isTypeSupported(m))
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 })
        const chunks = []
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
        rec.onstop = () => {
          URL.revokeObjectURL(v.src)
          const type = mime.split(';')[0]
          resolve(new Blob(chunks, { type }))
        }
        await v.play()
        rec.start(1000)
        const stop = () => { if (rec.state !== 'inactive') { v.pause(); rec.stop() } }
        v.ontimeupdate = () => v.currentTime >= seconds && stop()
        v.onended = stop
      } catch (e) { reject(e) }
    }
    v.onerror = () => reject(new Error('Не вдалося прочитати відео'))
  })
}

// Відео: до 15 с і до 25 МБ. Довше — обрізаємо, якщо браузер уміє; інакше помилка.
export async function prepareVideo(file) {
  const d = await videoDuration(file)
  const short = !isNaN(d) && d <= VIDEO_SECONDS + 0.5
  if (short && file.size <= VIDEO_MAX_BYTES) {
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase()
    return { type: 'video', blob: file, ext, contentType: file.type || 'video/mp4' }
  }
  if (!canTrim()) {
    throw new Error(`Відео має бути до ${VIDEO_SECONDS} секунд. Обріжте його в телефоні й додайте ще раз.`)
  }
  const blob = await trimVideo(file)
  if (blob.size > VIDEO_MAX_BYTES) throw new Error('Відео завелике навіть після обрізання. Спробуйте коротше або нижчої якості.')
  const type = blob.type || 'video/webm'
  return { type: 'video', blob, ext: type.includes('mp4') ? 'mp4' : 'webm', contentType: type }
}
