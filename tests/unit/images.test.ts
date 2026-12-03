import { describe, expect, it } from 'vitest'
import { coverSrc, isProxyAllowed } from '#shared/utils/images'
import { cacheKey, normaliseContentType } from '../../server/utils/imageProxy'

describe('isProxyAllowed', () => {
  it.each([
    'https://cdn.mangaupdates.com/image/i316993.jpg',
    'https://images.ranobedb.org/JRyl0lKuDyU9APLX.jpg',
    'https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/bx94970-q77X5sfRIKvU.jpg',
    'https://cdn.myanimelist.net/images/anime/1015/138006.jpg',
  ])('accepts %s', (url) => {
    expect(isProxyAllowed(url)).toBe(true)
  })

  it.each([
    ['plain HTTP', 'http://cdn.mangaupdates.com/image/i316993.jpg'],
    ['unknown host', 'https://example.com/cover.jpg'],
    ['look-alike host', 'https://cdn.mangaupdates.com.evil.test/x.jpg'],
    ['subdomain of an allowed host', 'https://x.images.ranobedb.org/a.jpg'],
    ['credentials', 'https://user:pass@cdn.mangaupdates.com/x.jpg'],
    ['explicit port', 'https://cdn.mangaupdates.com:8443/x.jpg'],
    ['internal address', 'https://127.0.0.1/x.jpg'],
    ['not a URL', 'not a url'],
    ['file scheme', 'file:///etc/passwd'],
  ])('rejects %s', (_label, url) => {
    expect(isProxyAllowed(url)).toBe(false)
  })
})

describe('coverSrc', () => {
  it('loads CORS-enabled CDNs directly', () => {
    const url = 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/bx94970-q77X5sfRIKvU.jpg'
    expect(coverSrc(url)).toBe(url)
  })

  it('routes CDNs without CORS through the proxy', () => {
    const url = 'https://cdn.mangaupdates.com/image/i316993.jpg'
    expect(coverSrc(url)).toBe(`/api/img?url=${encodeURIComponent(url)}`)
  })

  it('leaves unknown hosts untouched', () => {
    expect(coverSrc('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
  })
})

describe('normaliseContentType', () => {
  it('keeps raster types and strips parameters', () => {
    expect(normaliseContentType('image/JPEG; charset=binary')).toBe('image/jpeg')
  })

  it('refuses SVG, HTML and missing types', () => {
    expect(normaliseContentType('image/svg+xml')).toBeNull()
    expect(normaliseContentType('text/html')).toBeNull()
    expect(normaliseContentType(null)).toBeNull()
  })
})

describe('cacheKey', () => {
  it('is stable and filesystem-safe', () => {
    const key = cacheKey('https://cdn.mangaupdates.com/image/i316993.jpg')
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(cacheKey('https://cdn.mangaupdates.com/image/i316993.jpg')).toBe(key)
  })
})
