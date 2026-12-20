import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import config from './zoo.config.js'
import { buildZoo } from './src/exhibits.js'
import { mobileAssets } from './scripts/mobile-assets.mjs'

// Keep the skeleton and its animation code in sync across Pages releases.
// Both texture resolutions are built from the same rig.
const animals = new URL('./public/animals/', import.meta.url)
const revisions = Object.fromEntries(
  readdirSync(animals)
    .filter((name) => name.endsWith('.glb'))
    .map((name) => [
      name.slice(0, -4),
      createHash('sha256')
        .update(readFileSync(new URL(name, animals)))
        .digest('hex')
        .slice(0, 12),
    ])
)

// Put the configured title and portrait in the first HTML response.
// The browser can start the cover before Three.js or the animal rigs load.
function escape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
export default defineConfig({
  build: { outDir: 'build' },
  define: { 'import.meta.env.ZOO_RIG_VERSIONS': JSON.stringify(revisions) },
  plugins: [
    mobileAssets(),
    {
      name: 'zoo-cover',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'LICENSE.txt', source: readFileSync('LICENSE', 'utf8') })
      },
      transformIndexHtml(html) {
        const { title, cover, habitats } = buildZoo(config)
        const parts = title.split(/\s+/)
        const accent = parts.length > 1 ? ' <em>' + escape(parts.pop()) + '</em>' : ''
        const vars = {
          title: escape(title),
          chai: config.chai
            ? '<a id="chai" href="https://buymeachai.in/' +
              encodeURIComponent(config.chai) +
              '" target="_blank" rel="noopener noreferrer"><i data-lucide="coffee"></i>Buy Me a chai<i data-lucide="arrow-up-right"></i></a>'
            : '',
          wordmark: escape(parts.join(' ')) + accent,
          count: String(habitats.length).padStart(2, '0'),
          habitatLabel: habitats.length === 1 ? 'habitat' : 'habitats',
          portrait: cover
            ? '<img id="portrait" fetchpriority="high" alt="" src="./' + escape(encodeURI(cover.url)) + '">'
            : '',
          credit: cover
            ? '<strong>' + escape(cover.species) + '</strong><em>' + escape(cover.latin) + '</em>'
            : '',
        }
        return html.replace(/__ZOO_(\w+)__/g, (_, key) => vars[key])
      },
    },
  ],
})
