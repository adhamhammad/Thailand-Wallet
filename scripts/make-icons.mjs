// Generates all PWA / iOS icons and splash screens from one SVG design.
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'

const out = new URL('../public/', import.meta.url).pathname
mkdirSync(out + 'splash', { recursive: true })

// Icon artwork on a 512 canvas. `pad` shrinks the glyph for maskable safe zone.
const art = (pad = 0, rounded = false) => {
  const s = 1 - pad * 2
  const t = 512 * pad
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#16231c"/><stop offset="1" stop-color="#0a0d0b"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4cc38a"/><stop offset="1" stop-color="#1f7a50"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
  <g transform="translate(${t} ${t}) scale(${s})">
    <rect x="96" y="150" width="320" height="230" rx="40" fill="#1b2b22" stroke="#2c4536" stroke-width="6"/>
    <rect x="116" y="118" width="280" height="190" rx="34" fill="url(#card)" transform="rotate(-8 256 213)"/>
    <rect x="96" y="214" width="320" height="166" rx="40" fill="#121a15" stroke="#2c4536" stroke-width="6"/>
    <text x="256" y="335" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="120" fill="#e9f5ee">฿</text>
  </g>
</svg>`
}

const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(out + file)

writeFileSync(out + 'favicon.svg', art(0, true))
await png(art(0), 192, 'pwa-192x192.png')
await png(art(0), 512, 'pwa-512x512.png')
await png(art(0.12), 512, 'maskable-512x512.png')
await png(art(0), 180, 'apple-touch-icon.png')
await png(art(0, true), 64, 'favicon-64.png')

// iOS splash screens (portrait): [cssWidth, cssHeight, pixelRatio]
const devices = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3],
  [390, 844, 3], [414, 896, 3], [375, 812, 3], [414, 896, 2], [375, 667, 2], [320, 568, 2],
]
const links = []
for (const [w, h, r] of devices) {
  const W = w * r, H = h * r, icon = Math.round(W * 0.28)
  const iconBuf = await sharp(Buffer.from(art(0, true)), { density: 300 }).resize(icon, icon).png().toBuffer()
  const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.round(60 * r)}">
    <text x="50%" y="70%" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${22 * r}" font-weight="600" fill="#e9f5ee" letter-spacing="1">Thailand Wallet</text></svg>`)
  const file = `splash/apple-splash-${W}x${H}.png`
  await sharp({ create: { width: W, height: H, channels: 3, background: '#0b0d0c' } })
    .composite([
      { input: iconBuf, top: Math.round(H / 2 - icon / 2 - 30 * r), left: Math.round(W / 2 - icon / 2) },
      { input: text, top: Math.round(H / 2 + icon / 2 - 10 * r), left: 0 },
    ])
    .png({ compressionLevel: 9 })
    .toFile(out + file)
  links.push(`    <link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="${file}" />`)
}
writeFileSync(new URL('./splash-links.html', import.meta.url), links.join('\n') + '\n')
console.log('icons + splash generated')
