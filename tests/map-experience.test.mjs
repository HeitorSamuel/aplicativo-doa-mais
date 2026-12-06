import assert from "node:assert/strict"
import { test } from "node:test"
import { existsSync } from "node:fs"
import { sheetHeights, snapSheetHeight } from "../src/lib/map-sheet.ts"
import { galleryIndex, placePhotos } from "../src/lib/place-photos.ts"
import { centers } from "../src/lib/recife.ts"
import { campaignVenues } from "../src/lib/donation.ts"

test("panels settle by height and bounded velocity, preserving usable responsive limits", () => {
  const heights = sheetHeights(390, 844)
  assert.equal(heights.collapsed, 68)
  assert.equal(heights.search, 154)
  assert.equal(snapSheetHeight(75, 0, heights), "collapsed")
  assert.equal(snapSheetHeight(200, 0, heights), "search")
  assert.equal(snapSheetHeight(550, 0, heights), "expanded")
  assert.equal(snapSheetHeight(250, 2, heights), "collapsed")
  assert.equal(snapSheetHeight(250, -2, heights), "expanded")
  assert(sheetHeights(390, 400).expanded <= 290)
  assert(sheetHeights(1366, 900).expanded < 900 - 100)
})

test("gallery navigation wraps in both directions and handles a single verified photo", () => {
  assert.equal(galleryIndex(0, -1, 3), 2)
  assert.equal(galleryIndex(2, 1, 3), 0)
  assert.equal(galleryIndex(0, 1, 1), 0)
  assert.equal(galleryIndex(0, 1, 0), 0)
})

test("every center and venue has an identified local gallery; unavailable extra photos are not fabricated", () => {
  for (const place of [...centers, ...campaignVenues]) {
    const gallery = placePhotos[place.galleryId]
    assert(gallery?.length)
    for (const photo of gallery) {
      assert(existsSync(`public${photo.src}`), `missing ${photo.src}`)
      assert(photo.alt && photo.caption && photo.credit)
      if (photo.sourceUrl)
        assert.equal(new URL(photo.sourceUrl).protocol, "https:")
    }
  }
  assert.equal(placePhotos.hemope.length, 1)
  assert.equal(placePhotos.hemato.length, 1)
  for (const venue of campaignVenues) {
    assert(placePhotos[venue.galleryId].length >= 2)
  }
  assert.match(placePhotos.unicap[0].caption, /2022.*histórico/)
  assert.match(placePhotos["alepe-anexo-ii"][0].caption, /2025.*histórico/)
  assert.match(placePhotos["cin-ufpe"][0].caption, /não de uma campanha/)
})
