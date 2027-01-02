import { AlignmentType, ImageRun, Paragraph, convertInchesToTwip } from 'docx';

export const COVER_IMAGE_PATH = '/images/cover-laporan.png';

export interface CoverTitleOptions {
  isSection: boolean;
  unitName?: string;
  year: number | string;
}

export function getCoverTitleLines({ isSection, unitName, year }: CoverTitleOptions): string[] {
  if (isSection) {
    return [
      'LAPORAN KINERJA',
      'SEKSI PENUNJANG, MUTU, HUMAS, DAN PEMASARAN',
      'UOBK RSUD AL-MULK KOTA SUKABUMI',
      `TAHUN ${year}`
    ];
  }

  const cleanUnit = (unitName || '').trim();
  const unitLine = /^unit\s+/i.test(cleanUnit)
    ? `LAPORAN KINERJA ${cleanUnit.toUpperCase()}`
    : `LAPORAN KINERJA UNIT ${cleanUnit.toUpperCase()}`;

  return [
    unitLine,
    'SEKSI PENUNJANG, MUTU, HUMAS, DAN PEMASARAN',
    'UOBK RSUD AL-MULK KOTA SUKABUMI',
    `TAHUN ${year}`
  ];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = err => reject(err);
    img.src = src;
  });
}

function drawFittedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  initialFontSize: number
) {
  let fontSize = initialFontSize;
  while (fontSize > 24) {
    ctx.font = `800 ${fontSize}px Arial, Helvetica, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    fontSize -= 2;
  }
  ctx.fillText(text, x, y);
}

/**
 * Merender gambar cover `/images/cover-laporan.png` beserta teks judul di pita biru-teal
 * menggunakan HTML5 Canvas agar konsisten untuk ekspor PDF dan Word.
 */
export async function renderCoverImageWithText(
  options: CoverTitleOptions
): Promise<{ dataUrl: string; arrayBuffer: ArrayBuffer } | null> {
  if (typeof window === 'undefined') return null;

  try {
    const img = await loadImage(COVER_IMAGE_PATH);
    const width = img.naturalWidth || 1473;
    const height = img.naturalHeight || 2250;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);

    const lines = getCoverTitleLines(options);
    // Pita biru-teal berada di ~66.7% hingga ~87.1% tinggi gambar (tengah = 76.9%)
    const centerX = width / 2;
    const bandMidY = height * 0.769;
    const maxTextWidth = width * 0.88;

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    const lineGap = Math.round(height * 0.038); // ~85px pada tinggi 2250
    const startY = bandMidY - ((lines.length - 1) * lineGap) / 2;

    lines.forEach((line, idx) => {
      const baseFontSize = idx === 0 ? Math.round(width * 0.035) : Math.round(width * 0.029);
      drawFittedCenteredText(
        ctx,
        line,
        centerX,
        startY + idx * lineGap,
        maxTextWidth,
        baseFontSize
      );
    });

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    const arrayBuffer = await blob.arrayBuffer();

    return { dataUrl, arrayBuffer };
  } catch (err) {
    console.warn('Gagal merender cover laporan:', err);
    return null;
  }
}

/**
 * Menghasilkan section halaman cover full-bleed A4 untuk dokumen Word (.docx).
 */
export function buildDocxCoverSection(coverBuffer: ArrayBuffer) {
  return {
    properties: {
      page: {
        size: {
          width: convertInchesToTwip(8.27),
          height: convertInchesToTwip(11.69)
        },
        margin: {
          top: 0,
          right: 0,
          bottom: 0,
          left: 0
        }
      }
    },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            type: 'png',
            data: coverBuffer,
            transformation: {
              width: 794,
              height: 1122
            }
          })
        ]
      })
    ]
  };
}
