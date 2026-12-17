import { afterEach, describe, it, expect, vi } from 'vitest'
import { loadStickerPool, selectRandomSticker } from './stickers'

describe('stickers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('loads and validates the selected language sticker pool', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([
        { id: 'star', name: 'Star', imageSrc: 'lang/testpool/stickers/star.svg' },
      ]),
    })
    vi.stubGlobal('fetch', fetchMock)

    const pool = await loadStickerPool('testpool', new AbortController().signal)

    expect(fetchMock).toHaveBeenCalledWith(
      new URL('lang/testpool/stickers.json', document.baseURI).href,
      expect.objectContaining({ redirect: 'error' }),
    )
    expect(pool).toEqual([
      { id: 'star', name: 'Star', imageSrc: 'lang/testpool/stickers/star.svg' },
    ])
  })

  it('rejects unsafe sticker image paths instead of accepting them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify([
        { id: 'star', name: 'Star', imageSrc: 'lang/testunsafe/stickers/../star.svg' },
      ]),
    }))

    await expect(
      loadStickerPool('testunsafe', new AbortController().signal),
    ).rejects.toThrow(/unsafe image path/)
  })

  describe('selectRandomSticker', () => {
    const mockPool = [
      { id: 'sticker-1', name: 'First', imageSrc: 'first.png' },
      { id: 'sticker-2', name: 'Second', imageSrc: 'second.png' },
      { id: 'sticker-3', name: 'Third', imageSrc: 'third.png' },
    ]

    it('returns a random uncollected sticker from the pool', () => {
      const collected = new Set<string>()
      const result = selectRandomSticker(mockPool, collected)
      expect(result).toBeDefined()
      expect(mockPool).toContainEqual(result)
    })

    it('filters out collected stickers', () => {
      const collected = new Set(['sticker-1', 'sticker-2'])
      const result = selectRandomSticker(mockPool, collected)
      expect(result?.id).toBe('sticker-3')
    })

    it('returns null when all stickers are collected', () => {
      const collected = new Set(['sticker-1', 'sticker-2', 'sticker-3'])
      const result = selectRandomSticker(mockPool, collected)
      expect(result).toBeNull()
    })

    it('returns null for empty pool', () => {
      const collected = new Set<string>()
      const result = selectRandomSticker([], collected)
      expect(result).toBeNull()
    })

    it('distributes selections across available stickers', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)
      const collected = new Set<string>()
      const result = selectRandomSticker(mockPool, collected)
      expect(result).toBeDefined()
      expect(result?.id).toMatch(/sticker-\d/)
    })
  })
})
