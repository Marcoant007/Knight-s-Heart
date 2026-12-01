import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
const root = 'public/ui/lojistas/expressoes';
await mkdir(root, { recursive: true });
const assets = [];
for (const id of ['armaria', 'estabulo', 'ferraria', 'escudaria']) {
  const source = `assets-raw/ui/lojistas/expressoes/${id}-sheet.png`;
  const { data } = await sharp(source).resize(1024, 512, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Feather only the lower face over the unchanged painting. AI editing created
  // the actual expressions; this step registers/prepares their in-game sprite.
  for (let y = 0; y < 512; y += 1) for (let x = 0; x < 1024; x += 1) {
    const distance = Math.hypot(((x % 512) - 256) / 112, (y - 256) / 88);
    data[(y * 1024 + x) * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (1 - distance) / 0.27)));
  }
  const file = `${root}/${id}.webp`;
  await sharp(data, { raw: { width: 1024, height: 512, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(file);
  const bytes = await readFile(file);
  assets.push({ file: `${id}.webp`, source, frames: ['falando', 'sorrindo'], frameWidth: 512, frameHeight: 512,
    bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    provider: 'OpenAI image_gen (built-in)', author: "Knight's Heart — direção de arte; expressões geradas por IA",
    prompt: "EDIT the supplied 512×512 image into ONE exact TWO-FRAME game expression sprite sheet, total landscape aspect ratio 2:1 (1024×512 pixels, two equal 512×512 square frames side by side). LEFT FRAME: the identical character is SPEAKING, lips clearly parted, mouth gently open mid syllable, visible natural teeth and dark mouth interior, friendly expressive eyes. RIGHT FRAME: the identical character is SMILING with a satisfied warm broad grin, visible teeth, pleased after a sale, slightly raised cheeks. CRITICAL: copy the supplied reference's EXACT framing, camera, face size, head position, tilt, face shape, hair, hat, clothes, lighting, colors and background into EACH frame, as though photocopying the original twice and changing ONLY lips/mouth/lower cheeks. Do NOT move, zoom, crop or re-center the character. Eyes, nose and jaw must stay aligned at exactly the same positions as in the reference. The original image boundaries must be the boundaries of EACH square frame. Preserve the fine ink-contour warm painted medieval Iberian art. The frames will be blended over the original game character, so pixel registration is essential. No dividing border, no caption, no letters, no text, no watermark.",
    license: 'Uso sujeito aos termos do provedor; não declarado CC0',
  });
  console.log(`${file}: ${bytes.length} bytes`);
}
await writeFile(`${root}/manifest.json`, `${JSON.stringify({ version: 1, assets }, null, 2)}\n`);
