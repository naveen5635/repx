// Generates every PWA / iOS icon and launch image from one SVG glyph.
// Run with: npm run icons
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const BG = '#1c1f24';
const ACCENT = '#b4f03c';

// Dumbbell glyph drawn on a 512 x 512 grid, centred on (256, 256).
const glyph = `
  <g fill="${ACCENT}">
    <rect x="132" y="240" width="248" height="32" rx="16"/>
    <rect x="150" y="164" width="48" height="184" rx="18"/>
    <rect x="314" y="164" width="48" height="184" rx="18"/>
    <rect x="98"  y="196" width="40" height="120" rx="14"/>
    <rect x="374" y="196" width="40" height="120" rx="14"/>
    <rect x="72"  y="236" width="34" height="40" rx="10"/>
    <rect x="406" y="236" width="34" height="40" rx="10"/>
  </g>`;

const scaled = (s) => `<g transform="translate(256 256) scale(${s}) translate(-256 -256)">${glyph}</g>`;

const svg = ({ rounded = false, scale = 1, w = 512, h = 512 } = {}) => {
  const bg = rounded
    ? `<rect width="512" height="512" rx="112" fill="${BG}"/>`
    : `<rect width="512" height="512" fill="${BG}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 512 512">${bg}${scaled(scale)}</svg>`;
};

const png = (markup, size, file) =>
  sharp(Buffer.from(markup)).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(root, file));

await mkdir(path.join(root, 'icons'), { recursive: true });
await mkdir(path.join(root, 'splash'), { recursive: true });

// "any" purpose icons: rounded tile with transparent corners.
await png(svg({ rounded: true }), 192, 'icons/icon-192.png');
await png(svg({ rounded: true }), 512, 'icons/icon-512.png');
// Maskable: full-bleed background, glyph kept inside the 80% safe zone.
await png(svg({ scale: 0.72 }), 192, 'icons/maskable-192.png');
await png(svg({ scale: 0.72 }), 512, 'icons/maskable-512.png');
// iOS home-screen icon: opaque, iOS applies its own corner mask.
await png(svg({ scale: 0.82 }), 180, 'apple-touch-icon.png');
await png(svg({ rounded: true }), 32, 'favicon-32.png');
await writeFile(path.join(root, 'favicon.svg'), svg({ rounded: true }));

// iOS launch images (portrait). [pixelWidth, pixelHeight, cssWidth, cssHeight, dpr]
const devices = [
  [1320, 2868, 440, 956, 3], [1206, 2622, 402, 874, 3], [1290, 2796, 430, 932, 3],
  [1179, 2556, 393, 852, 3], [1284, 2778, 428, 926, 3], [1170, 2532, 390, 844, 3],
  [1125, 2436, 375, 812, 3], [1242, 2688, 414, 896, 3], [828, 1792, 414, 896, 2],
  [1242, 2208, 414, 736, 3], [750, 1334, 375, 667, 2], [640, 1136, 320, 568, 2],
  [2048, 2732, 1024, 1366, 2], [1668, 2388, 834, 1194, 2], [1640, 2360, 820, 1180, 2],
  [1620, 2160, 810, 1080, 2], [1536, 2048, 768, 1024, 2], [1488, 2266, 744, 1133, 2],
];
const links = [];
for (const [pw, ph, cw, ch, dpr] of devices) {
  const iconSize = Math.round(Math.min(pw, ph) * 0.34);
  const icon = await sharp(Buffer.from(svg({ rounded: true }))).resize(iconSize, iconSize).png().toBuffer();
  const file = `splash/launch-${pw}x${ph}.png`;
  await sharp({ create: { width: pw, height: ph, channels: 3, background: BG } })
    .composite([{ input: icon, gravity: 'center' }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(path.join(root, file));
  links.push(
    `<link rel="apple-touch-startup-image" href="/${file}" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`,
  );
}
// index.html already carries these tags; they are printed so they can be pasted in if the device list changes.
console.log(links.join('\n'));
console.log(`Generated icons and ${devices.length} launch images.`);
