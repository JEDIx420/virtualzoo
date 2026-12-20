import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import config from './zoo.config.js'
import { buildZoo } from './src/exhibits.js'
import { mobileAssets } from './scripts/mobile-assets.mjs'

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
          coffee: config.coffee
            ? '<a id="coffee" href="https://buymeacoffee.com/' +
              encodeURIComponent(config.coffee) +
              '" target="_blank" rel="noopener noreferrer"><i data-lucide="coffee"></i>Buy Me a Coffee<i data-lucide="arrow-up-right"></i></a>'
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
