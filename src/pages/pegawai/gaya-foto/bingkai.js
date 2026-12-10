import { EMOJI_TANGAN } from './katalog';

// Bungkus foto dengan bingkai photobox berwarna template; hasil dataURL JPEG.
export function gambarBingkai(canvasFoto, { template, judul, waktu }) {
  const fw = canvasFoto.width, fh = canvasFoto.height;
  const tepi = Math.round(fw * 0.04);
  const strip = Math.round(fh * 0.18);
  const c = document.createElement('canvas');
  c.width = fw + tepi * 2;
  c.height = tepi + fh + strip;
  const ctx = c.getContext('2d');
  ctx.fillStyle = template.warna;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvasFoto, tepi, tepi);

  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const emoji = template.tangan.map((t) => EMOJI_TANGAN[t]).filter(Boolean).join('');
  const y0 = tepi + fh;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.round(c.width * 0.055)}px ${font}`;
  ctx.fillText(`${emoji} ${template.nama}`.trim(), tepi, y0 + strip * 0.36);
  ctx.font = `600 ${Math.round(c.width * 0.032)}px ${font}`;
  ctx.fillText(`${judul} · ${waktu}`, tepi, y0 + strip * 0.7);
  ctx.textAlign = 'right';
  ctx.globalAlpha = 0.85;
  ctx.font = `700 ${Math.round(c.width * 0.026)}px ${font}`;
  ctx.fillText('DPMD Kab. Bogor', c.width - tepi, y0 + strip * 0.7);
  ctx.globalAlpha = 1;
  return c.toDataURL('image/jpeg', 0.7);
}
