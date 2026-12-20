import { sectionName } from './trails.js'
export { sectionName }

// Keep the visit index independent of page order. A custom collection may
// interleave sections or repeat a species under different enclosure names.
export function mapPages(habitats) {
  const groups = new Map()
  habitats.forEach((h, index) => {
    const zone = sectionName(h)
    if (!groups.has(zone)) groups.set(zone, [])
    groups.get(zone).push(index)
  })
  const pages = []
  for (const [zone, indices] of groups) {
    const title = zone === 'Crocodilians' ? 'Crocodiles' : zone
    for (let i = 0; i < indices.length; i += 4) {
      const name = indices.length > 4 ? title + ' ' + (1 + i / 4) : title
      pages.push({ name, indices: indices.slice(i, i + 4) })
    }
  }
  return pages
}

// A temporary Pages error should not replace an animal's artwork for
// the whole visit. Bypass the failed response on the second request.
export async function loadIllustration(img, path) {
  const source = new URL('./' + encodeURI(path), document.baseURI)
  for (let attempt = 0; attempt < 2; attempt++) {
    img.src = source.href
    try {
      await img.decode()
      return
    } catch {
      if (img.complete && img.naturalWidth) return
      if (!attempt) {
        await new Promise((resolve) => setTimeout(resolve, 350))
        source.searchParams.set('retry', '1')
      }
    }
  }
  img.src = './map/grove.webp'
}
