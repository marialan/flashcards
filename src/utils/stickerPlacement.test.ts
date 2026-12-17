import { afterEach, describe, expect, it, vi } from 'vitest'
import { calculateStickerPosition } from './stickerPlacement'

function cardWithSize(width: number, height: number): HTMLElement {
  const card = document.createElement('div')
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, width, height),
  )
  return card
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('calculateStickerPosition', () => {
  it('can place a sticker over the center of the card', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)

    expect(calculateStickerPosition(cardWithSize(320, 400))).toEqual({
      x: 130,
      y: 170,
      rotation: 0,
    })
  })

  it.each([0, 0.999999])('keeps stickers inside the card at random value %s', (random) => {
    vi.spyOn(Math, 'random').mockReturnValue(random)

    const position = calculateStickerPosition(cardWithSize(320, 400))
    expect(position).not.toBeNull()
    expect(position!.x).toBeGreaterThanOrEqual(8)
    expect(position!.x + 60).toBeLessThanOrEqual(312)
    expect(position!.y).toBeGreaterThanOrEqual(8)
    expect(position!.y + 60).toBeLessThanOrEqual(392)
    expect(position!.rotation).toBeGreaterThanOrEqual(-15)
    expect(position!.rotation).toBeLessThanOrEqual(15)
  })

  it('fits a sticker without rotation when the card is too small for padding', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(calculateStickerPosition(cardWithSize(60, 60))).toEqual({ x: 0, y: 0, rotation: 0 })
    expect(calculateStickerPosition(cardWithSize(75, 400))).toEqual({ x: 7.5, y: 7.5, rotation: 0 })
    expect(calculateStickerPosition(cardWithSize(76, 76))).toMatchObject({ x: 8, y: 8 })
  })

  it('reports when the card cannot fit a sticker', () => {
    expect(calculateStickerPosition(cardWithSize(59, 400))).toBeNull()
    expect(calculateStickerPosition(cardWithSize(320, 59))).toBeNull()
  })
})
