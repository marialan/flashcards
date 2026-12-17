import { expect, test } from '@playwright/test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'

async function extractArchive(archivePath: string, destination: string) {
  const entries = unzipSync(await readFile(archivePath))

  for (const [path, content] of Object.entries(entries)) {
    const filePath = resolve(destination, ...path.split('/'))
    await mkdir(dirname(filePath), { recursive: true })
    await writeFile(filePath, content)
  }
}

test('extracted packages run from file: without external requests', async ({ browser }) => {
  const root = await mkdtemp(resolve(tmpdir(), 'flashcards-offline-'))
  const extractedGame = resolve(root, 'nested', 'game')
  const packages = resolve(process.cwd(), 'dist', 'packages')
  const externalRequests: string[] = []

  try {
    await extractArchive(resolve(packages, 'flashcard-core.zip'), extractedGame)
    await extractArchive(resolve(packages, 'flashcard-lang-english.zip'), extractedGame)

    const context = await browser.newContext()
    await context.addInitScript(() => {
      Math.random = () => 0
    })
    await context.route(/^https?:/, async (route) => {
      externalRequests.push(route.request().url())
      await route.abort()
    })
    const page = await context.newPage()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const stickerPoolLoaded = page.waitForEvent(
      'requestfinished',
      (request) => request.url().endsWith('/stickers.json'),
    )
    await page.goto(
      `${pathToFileURL(resolve(extractedGame, 'index.html')).href}?cr_lang=english&cr_user_id=offline-test-user`,
    )
    await stickerPoolLoaded

    await expect(page.getByRole('status', { name: 'Card 1 of 3' })).toBeVisible()
    await expect.poll(() =>
      page.locator('.card-image').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true)
    await page.evaluate(() => {
      let calls = 0
      Math.random = () => ++calls <= 2 ? 0 : calls === 3 ? 0.3 : calls === 5 ? 0.8 : 0.5
    })
    await page.getByRole('button', { name: 'Show word' }).click()
    await expect(page.getByText('sat')).toBeVisible()
    const stickerImage = page.locator('.sticker-image')
    await expect(stickerImage).toBeVisible()
    await expect.poll(() =>
      stickerImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true)
    await expect.poll(() => page.evaluate(() => {
      const card = document.querySelector('.card-main')
      const word = document.querySelector('.card-word')
      const sticker = document.querySelector('.sticker-attached')
      if (!card || !word?.firstChild || !sticker) return false
      const range = document.createRange()
      range.selectNodeContents(word)
      const text = range.getBoundingClientRect()
      const cardRect = card.getBoundingClientRect()
      const stickerRect = sticker.getBoundingClientRect()
      return stickerRect.left >= cardRect.left && stickerRect.right <= cardRect.right &&
        stickerRect.top >= cardRect.top && stickerRect.bottom <= cardRect.bottom &&
        stickerRect.left < text.right && stickerRect.right > text.left &&
        stickerRect.top < text.bottom && stickerRect.bottom > text.top
    })).toBe(true)
    const sticker = page.getByRole('button', { name: 'Peel Gold Star sticker' })
    await sticker.evaluate((button) => button.getAnimations().forEach((animation) => animation.finish()))
    const attached = await sticker.boundingBox()
    expect(attached).not.toBeNull()
    const attachedImage = await stickerImage.boundingBox()
    expect(attachedImage).not.toBeNull()
    await sticker.click()
    const peeling = page.locator('.sticker-peeling')
    await expect(peeling).toBeVisible()
    const peelGeometry = await peeling.evaluate((button) => {
      const animation = button.getAnimations()[0]
      animation.pause()
      animation.currentTime = 150
      const stickerRect = button.getBoundingClientRect()
      const transform = new DOMMatrixReadOnly(getComputedStyle(button).transform)
      const particle = document.querySelector<HTMLElement>('.sticker-particle')
      if (!particle) throw new Error('Sticker sparkle is missing.')
      return {
        x: stickerRect.x + stickerRect.width / 2,
        y: stickerRect.y + stickerRect.height / 2,
        particleX: Number.parseFloat(particle.style.left),
        particleY: Number.parseFloat(particle.style.top),
        rotation: Math.atan2(transform.b, transform.a) * 180 / Math.PI,
      }
    })
    expect(peelGeometry.x).toBeCloseTo(attached!.x + attached!.width / 2, 0)
    expect(peelGeometry.y).toBeCloseTo(attached!.y + attached!.height / 2, 0)
    expect(peelGeometry.particleX).toBeCloseTo(peelGeometry.x, 0)
    expect(peelGeometry.particleY).toBeCloseTo(peelGeometry.y, 0)
    expect(peelGeometry.rotation).toBeGreaterThan(9)
    const flying = page.locator('.sticker-flying-to-center')
    await expect(flying).toBeVisible()
    await expect.poll(() => flying.evaluate((button) =>
      button.getAnimations().some((animation) =>
        animation instanceof CSSTransition && animation.transitionProperty === 'left',
      ),
    )).toBe(true)
    const flightGeometry = await flying.evaluate((button) => {
      const transitions = button.getAnimations().filter(
        (animation): animation is CSSTransition => animation instanceof CSSTransition,
      )
      transitions.forEach((animation) => {
        animation.pause()
        animation.currentTime = 300
      })
      const stickerRect = button.getBoundingClientRect()
      const cardRect = button.parentElement!.getBoundingClientRect()
      const result = {
        stickerX: stickerRect.x + stickerRect.width / 2,
        cardX: cardRect.x + cardRect.width / 2,
      }
      transitions.forEach((animation) => animation.play())
      return result
    })
    expect(flightGeometry.stickerX).toBeGreaterThan(attached!.x + attached!.width / 2)
    expect(flightGeometry.stickerX).toBeLessThan(flightGeometry.cardX)
    const centered = page.getByRole('button', { name: 'Collect Gold Star sticker' })
    await expect(centered).toBeVisible()
    await expect.poll(async () => (await centered.boundingBox())!.width).toBeGreaterThan(attached!.width + 5)
    const centeredGeometry = await centered.evaluate((button) => {
      const stickerRect = button.getBoundingClientRect()
      const cardRect = button.parentElement!.getBoundingClientRect()
      const image = button.querySelector('img')!
      return {
        dx: stickerRect.x + stickerRect.width / 2 - cardRect.x - cardRect.width / 2,
        dy: stickerRect.y + stickerRect.height / 2 - cardRect.y - cardRect.height / 2,
        imageWidth: image.getBoundingClientRect().width,
        radius: getComputedStyle(button).borderRadius,
        background: getComputedStyle(button).backgroundColor,
      }
    })
    expect(centeredGeometry.dx).toBeCloseTo(0, 0)
    expect(centeredGeometry.dy).toBeCloseTo(0, 0)
    expect(centeredGeometry.imageWidth).toBeGreaterThan(attachedImage!.width)
    expect(centeredGeometry.radius).toBe('50%')
    expect(centeredGeometry.background).toBe('rgb(255, 255, 255)')
    await page.getByRole('button', { name: 'Collect Gold Star sticker' }).click()
    await expect(page.locator('.sticker-book-count')).toHaveText('1')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(
      `${pathToFileURL(resolve(extractedGame, 'index.html')).href}?cr_lang=english&cr_user_id=reduced-motion-test-user`,
    )
    await expect(page.getByRole('status', { name: 'Card 1 of 3' })).toBeVisible()
    await page.getByRole('button', { name: 'Show word' }).click()
    await page.getByRole('button', { name: 'Peel Gold Star sticker' }).click()
    await expect(page.locator('.sticker-particle').first()).toBeHidden()
    await expect(page.locator('.sticker-flying-to-center')).toHaveCSS('transition-duration', '0s')
    await expect(page.getByRole('button', { name: 'Collect Gold Star sticker' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Collect Gold Star sticker' })).toHaveCSS('transition-duration', '0s')
    await page.getByRole('button', { name: 'Collect Gold Star sticker' }).click()
    await expect(page.locator('.sticker-book-count')).toHaveText('1')
    await expect.poll(() =>
      page.evaluate(() => localStorage.getItem('flashcards:progress:v1:english:offline-test-user')),
    ).not.toBeNull()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Show picture' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('.sticker-book-count')).toHaveText('1')
    expect(externalRequests).toEqual([])
    expect(pageErrors).toEqual([])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
