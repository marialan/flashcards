import './Sticker.css'
import { useState, useCallback, useEffect, useRef } from 'react'
import type { Sticker as StickerType } from '../data/stickers'
import type { StickerPosition } from '../utils/stickerPlacement'
import ParticleBurst from './ParticleBurst'

interface StickerProps {
  sticker: StickerType
  position: StickerPosition
  onCollect?: (stickerId: string) => void
}

type StickerState = 'attached' | 'peeling' | 'flying-to-center' | 'centered' | 'collecting' | 'collected'

function Sticker({
  sticker,
  position,
  onCollect,
}: StickerProps) {
  const [state, setState] = useState<StickerState>('attached')
  const [burstPosition, setBurstPosition] = useState<{ x: number; y: number } | null>(null)
  const [bookIconRef, setBookIconRef] = useState<DOMRect | null>(null)
  const [cardRect, setCardRect] = useState<DOMRect | null>(null)
  const internalRef = useRef<HTMLButtonElement>(null)
  const clearBurst = useCallback(() => setBurstPosition(null), [])

  // Get card and sticker book icon positions
  useEffect(() => {
    if (state === 'centered') {
      const card = internalRef.current?.parentElement as HTMLElement
      if (card) {
        setCardRect(card.getBoundingClientRect())
      }
      
      const bookIcon = document.querySelector('.sticker-book-icon')
      if (bookIcon) {
        setBookIconRef(bookIcon.getBoundingClientRect())
      }
    }
  }, [state])

  const handleFirstTap = useCallback(() => {
    if (state !== 'attached') return

    const rect = internalRef.current?.getBoundingClientRect()
    if (rect) {
      setBurstPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
    }
    setState('peeling')

    setTimeout(() => {
      setState('flying-to-center')
    }, 300) // peel animation duration
  }, [state])

  const handleSecondTap = useCallback(() => {
    if (state !== 'centered') return

    setState('collecting')

    setTimeout(() => {
      setState('collected')
      onCollect?.(sticker.id)
    }, 500) // flight-to-book animation duration
  }, [state, sticker.id, onCollect])

  useEffect(() => {
    if (state === 'flying-to-center') {
      const timer = setTimeout(() => {
        setState('centered')
      }, 600) // flight animation duration

      return () => clearTimeout(timer)
    }
  }, [state])

  const stateClass = `sticker-${state}`
  
  let style: React.CSSProperties = {}
  if (state === 'attached' || state === 'peeling') {
    style = {
      left: `${position.x}px`,
      top: `${position.y}px`,
      transform: `rotate(${position.rotation}deg)`,
      '--rotation': `${position.rotation}deg`,
    } as React.CSSProperties
  } else if (state === 'flying-to-center' || state === 'centered') {
    style = {
      left: 'calc(50% - 30px)',
      top: 'calc(50% - 30px)',
      transform: state === 'centered' ? 'rotate(0deg) scale(1.3)' : 'rotate(0deg)',
      ...(state === 'flying-to-center' ? { transition: 'all 0.6s ease-out' } : {}),
    }
  } else if (state === 'collecting' && bookIconRef && cardRect) {
    // Calculate position relative to card
    const offsetX = bookIconRef.left + bookIconRef.width / 2 - 30 - cardRect.left
    const offsetY = bookIconRef.top + bookIconRef.height / 2 - 30 - cardRect.top
    style = {
      left: `${offsetX}px`,
      top: `${offsetY}px`,
      transform: 'rotate(0deg) scale(0.3)',
      transition: 'all 0.5s ease-in',
    }
  }

  return (
    <>
      <button
        ref={internalRef}
        type="button"
        className={`sticker ${stateClass}`}
        style={style}
        aria-label={state === 'centered' ? `Collect ${sticker.name} sticker` : `Peel ${sticker.name} sticker`}
        disabled={state !== 'attached' && state !== 'centered'}
        onClick={() => {
          if (state === 'attached') handleFirstTap()
          else if (state === 'centered') handleSecondTap()
        }}
      >
        <img
          src={new URL(sticker.imageSrc, document.baseURI).href}
          alt={sticker.name}
          className="sticker-image"
          draggable={false}
          onError={() => {
            console.error('Sticker image unavailable.', {
              category: 'sticker_image',
              stickerId: sticker.id,
            })
          }}
        />
      </button>
      {burstPosition && (
        <ParticleBurst
          x={burstPosition.x}
          y={burstPosition.y}
          onComplete={clearBurst}
        />
      )}
    </>
  )
}

export default Sticker
