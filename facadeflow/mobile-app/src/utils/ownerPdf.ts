// Only display strings cross the export boundary. Never serialize project objects or DOM.
export type OwnerSheet = {
  title: string;
  project: string;
  client: string;
  dateStage: string;
  rows: [string, string][];
  advice: string;
};

export function wrapName(text: string, fits: (s: string) => boolean) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    const candidate = line ? line + ' ' + word : word;
    if (fits(candidate)) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (fits(word)) {
      line = word;
      continue;
    }
    // Only an oversized token needs character-level breaks.
    line = '';
    for (const char of word) {
      if (line && !fits(line + char)) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  return [...lines, line];
}

// One A4 image XObject keeps the browser's Cyrillic glyphs without a font request.
// ActualText carries the same lines as UTF-16BE, never raw PDF instructions.
export function a4Pdf(jpeg: Uint8Array, lines: string[]) {
  const parts: BlobPart[] = [];
  const offsets = [0];
  let size = 0;
  function write(data: string | Uint8Array) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data.slice();
    parts.push(bytes.buffer);
    size += bytes.length;
  }
  function object(id: number, body: string) {
    offsets.push(size);
    write(id + ' 0 obj\n' + body + '\nendobj\n');
  }
  write('%PDF-1.7\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
  object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage 4 0 R >> /Font << /F 6 0 R >> >> /Contents 5 0 R >>');
  offsets.push(size);
  write('4 0 obj\n<< /Type /XObject /Subtype /Image /Width 1785 /Height 2526 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
  write(jpeg);
  write('\nendstream\nendobj\n');
  let stream = 'q 595.28 0 0 841.89 0 0 cm /PageImage Do Q\nBT /F 10 Tf 3 Tr 35 800 Td 14 TL\n';
  for (const line of lines) {
    const hex = line.split('').map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    stream += '/Span << /ActualText <FEFF' + hex + '> >> BDC (.) Tj EMC T*\n';
  }
  stream += 'ET\n';
  object(5, '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream');
  object(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const start = size;
  write('xref\n0 7\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10, '0') + ' 00000 n \n');
  write('trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

export function downloadOwnerPdf(sheet: OwnerSheet) {
  const canvas = document.createElement('canvas');
  canvas.width = 1785;
  canvas.height = 2526;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.scale(3, 3);
  const lines: string[] = [];
  const ink = '#102941';
  const teal = '#036b65';
  const band = (y: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, 595, h);
  };
  function line(text: string, y: number, size: number, color = ink, bold = false) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, 36, y, 523);
    lines.push(text);
  }
  band(0, 842, '#ffffff');
  band(0, 96, ink);
  line('FacadeFlow   /   EUR', 34, 13, '#76e4cf', true);
  line(sheet.title, 71, 22, '#ffffff', true);
  line(sheet.dateStage, 125, 12, teal, true);
  let y = 158;
  for (const name of [sheet.project, sheet.client]) {
    let size = 17;
    let wrapped: string[];
    do {
      ctx.font = 'bold ' + size + 'px sans-serif';
      wrapped = wrapName(name, s => ctx.measureText(s).width <= 520);
      if (wrapped.length * (size + 3) <= 95) break;
      size--;
    } while (size >= 9);
    const step = Math.min(size + 3, 95 / wrapped.length);
    for (const part of wrapped) {
      line(part, y, Math.min(size, step * 0.88), ink, true);
      y += step;
    }
    y += 12;
  }
  y = 373;
  for (const [label, value] of sheet.rows) {
    band(y, 36, '#f0f5f8');
    line(label, y + 23, 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = teal;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(value, 559, y + 23, 260);
    ctx.textAlign = 'left';
    lines[lines.length - 1] += ': ' + value;
    y += 42;
  }
  band(719, 123, '#e1f6f1');
  ctx.font = 'bold 12px sans-serif';
  let row = 750;
  for (const part of wrapName(sheet.advice, s => ctx.measureText(s).width < 490)) {
    line(part, row, 12, teal, true);
    row += 19;
  }
  const bytes = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.95).split(',')[1]), c => c.charCodeAt(0));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(a4Pdf(bytes, lines));
  link.download = 'FacadeFlow-owner.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
