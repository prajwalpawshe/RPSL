import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Production SEO files. Set VITE_SITE_URL (e.g. https://www.example.com) to
// add a canonical URL, Open Graph URL, organisation data, robots.txt and
// sitemap.xml. Set VITE_CUSTOM_DOMAIN to also write a GitHub Pages CNAME.
function siteFiles(env) {
  const siteUrl = (env.VITE_SITE_URL || '').trim().replace(/\/+$/, '')
  const customDomain = (env.VITE_CUSTOM_DOMAIN || '').trim()
  return {
    name: 'rpsl-site-files',
    transformIndexHtml() {
      if (!siteUrl) return []
      const organisation = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'RPSL',
        url: `${siteUrl}/`,
        logo: `${siteUrl}/favicon.svg`,
      }
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: `${siteUrl}/` }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:url', content: `${siteUrl}/` }, injectTo: 'head' },
        { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(organisation), injectTo: 'head' },
      ]
    },
    generateBundle() {
      const robots = siteUrl
        ? `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`
        : 'User-agent: *\nAllow: /\n'
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
      if (siteUrl) {
        const today = new Date().toISOString().slice(0, 10)
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${siteUrl}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n</urlset>\n`,
        })
      }
      if (customDomain) this.emitFile({ type: 'asset', fileName: 'CNAME', source: `${customDomain}\n` })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react(), siteFiles({ ...env, ...process.env })],
    build: {
      target: 'es2020',
      sourcemap: false,
      rolldownOptions: {
        output: {
          advancedChunks: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            ],
          },
        },
      },
    },
  }
})
