export interface StickerPosition {
  x: number
  y: number
  rotation: number
}

const STICKER_SIZE = 60
const CARD_PADDING = 8

export function calculateStickerPosition(cardElement: HTMLElement): StickerPosition | null {
  const { width, height } = cardElement.getBoundingClientRect()

  if (width < STICKER_SIZE || height < STICKER_SIZE) return null

  const padding = Math.min(CARD_PADDING, (width - STICKER_SIZE) / 2, (height - STICKER_SIZE) / 2)
  const availableWidth = width - STICKER_SIZE - 2 * padding
  const availableHeight = height - STICKER_SIZE - 2 * padding

  return {
    x: padding + Math.random() * availableWidth,
    y: padding + Math.random() * availableHeight,
    rotation: padding < CARD_PADDING ? 0 : Math.random() * 30 - 15,
  }
}
