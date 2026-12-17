export interface Sticker {
  id: string
  name: string
  imageSrc: string
}

export interface StickerCollectionState {
  collectedStickerIds: string[]
  flipsSinceLastSticker: number
}

const stickerPoolCache = new Map<string, Sticker[]>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseStickerPool(value: unknown, language: string): Sticker[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('Sticker pool must be a non-empty array.')
  }

  const ids = new Set<string>()
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      typeof item.imageSrc !== 'string'
    ) {
      throw new Error('Sticker pool contains an invalid entry.')
    }

    const imageName = item.imageSrc.slice(`lang/${language}/stickers/`.length)
    if (
      ids.has(item.id) ||
      !item.imageSrc.startsWith(`lang/${language}/stickers/`) ||
      !/^[a-z0-9-]+\.svg$/i.test(imageName)
    ) {
      throw new Error('Sticker pool contains a duplicate ID or unsafe image path.')
    }

    ids.add(item.id)
    return { id: item.id, name: item.name, imageSrc: item.imageSrc }
  })
}

function loadStickerJson(url: URL, signal: AbortSignal): Promise<string> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'))
  }

  if (url.protocol !== 'file:') {
    return fetch(url.href, { signal, redirect: 'error' }).then((response) => {
      if (!response.ok) {
        throw new Error(`Sticker pool request failed with status ${response.status}.`)
      }
      return response.text()
    })
  }

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const abort = () => request.abort()
    request.open('GET', url.href)
    request.timeout = 10_000
    request.onload = () => {
      signal.removeEventListener('abort', abort)
      if (request.status === 0 || request.status === 200) resolve(request.responseText)
      else reject(new Error(`Sticker pool request failed with status ${request.status}.`))
    }
    request.onerror = () => {
      signal.removeEventListener('abort', abort)
      reject(new Error('Sticker pool request failed.'))
    }
    request.ontimeout = () => {
      signal.removeEventListener('abort', abort)
      reject(new Error('Sticker pool request timed out.'))
    }
    request.onabort = () => {
      signal.removeEventListener('abort', abort)
      reject(signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal.addEventListener('abort', abort, { once: true })
    request.send()
  })
}

export async function loadStickerPool(
  language: string,
  signal: AbortSignal,
): Promise<Sticker[]> {
  if (!/^[a-z0-9]+$/i.test(language)) {
    throw new Error('Sticker language is invalid.')
  }

  const cached = stickerPoolCache.get(language)
  if (cached) return cached

  const url = new URL(`lang/${language}/stickers.json`, document.baseURI)
  const appUrl = new URL(document.baseURI)
  if (url.protocol !== 'file:' && url.origin !== appUrl.origin) {
    throw new Error('Sticker data must be loaded from the installed app.')
  }
  const source = await loadStickerJson(url, signal)
  const data: unknown = JSON.parse(source)
  const pool = parseStickerPool(data, language)
  stickerPoolCache.set(language, pool)
  return pool
}

export function selectRandomSticker(
  pool: Sticker[],
  collectedIds: ReadonlySet<string>,
): Sticker | null {
  const available = pool.filter((sticker) => !collectedIds.has(sticker.id))
  if (available.length === 0) {
    return null
  }
  return available[Math.floor(Math.random() * available.length)]
}
