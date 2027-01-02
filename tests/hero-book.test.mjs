import assert from 'node:assert/strict'
import { test } from 'node:test'
import { albumPages, HERO_DEMO_PHOTOS, turnPage } from '../lib/utils/hero-photo.ts'

test('the front cover is the boundary in either direction', () => {
  const count = HERO_DEMO_PHOTOS.length
  for (const direction of [1, -1]) {
    let page = null
    for (let step = 0; step < count; step++) {
      page = turnPage(page, count, direction)
      assert.equal(page, direction === 1 ? step : count - 1 - step)
    }
    assert.equal(turnPage(page, count, direction), null)
  }
})

test('catalog updates leave the existing spreads in order and newest place last', () => {
  const newer = { src: '/new.jpg', name: 'New', slug: 'new' }
  const older = { src: '/old.jpg', name: 'Old', slug: 'old' }
  const catalog = [newer, older]
  const pages = albumPages(catalog)
  assert.deepEqual(pages, [...albumPages([older]), newer])
  assert.deepEqual(catalog, [newer, older])
  assert.equal(turnPage(pages.length - 1, pages.length, 1), null)
  assert.deepEqual(albumPages([]), HERO_DEMO_PHOTOS)
})
