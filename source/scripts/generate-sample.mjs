// Writes a 64-page PDF of dense filler text. The word "lighthouse" appears
// three times: once on page 2, once on page 33 and once on page 61, and nowhere
// else. The text is pseudo-random but deterministic, so every run writes the
// same file.
import { writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const PAGE_COUNT = 64;
const MARKER = 'lighthouse';
const MARKER_PAGES = new Map([
  [2, 12],
  [33, 58],
  [61, 90],
]);
const FONT_SIZE = 6.5;
const LINE_HEIGHT = 7.8;
const MARGIN = 36;
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

const SYLLABLES = [
  'ba',
  'cor',
  'den',
  'fal',
  'gri',
  'hom',
  'jet',
  'kal',
  'lum',
  'mor',
  'nas',
  'pel',
  'quin',
  'ros',
  'sat',
  'tem',
  'ul',
  'var',
  'wex',
  'yor',
  'zan',
  'tri',
  'plo',
  'ser',
];

function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(20261210);

function createWord() {
  const syllableCount = 1 + Math.floor(random() * 3);
  return Array.from(
    { length: syllableCount },
    () => SYLLABLES[Math.floor(random() * SYLLABLES.length)],
  ).join('');
}

function createLine(font, width) {
  const words = [];
  for (;;) {
    const next = [...words, createWord()].join(' ');
    if (font.widthOfTextAtSize(next, FONT_SIZE) > width) return words.join(' ');
    words.push(next.slice(next.lastIndexOf(' ') + 1));
  }
}

const document = await PDFDocument.create();
document.setTitle('Search slice demo: 64 dense pages');
const font = await document.embedFont(StandardFonts.Helvetica);
const lineWidth = PAGE_WIDTH - 2 * MARGIN;
const lineCount = Math.floor((PAGE_HEIGHT - 2 * MARGIN) / LINE_HEIGHT);
let characterCount = 0;

for (let pageNumber = 1; pageNumber <= PAGE_COUNT; pageNumber += 1) {
  const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawText(`Page ${pageNumber}`, { x: MARGIN, y: PAGE_HEIGHT - MARGIN + 10, size: 9, font });
  for (let lineIndex = 0; lineIndex < lineCount; lineIndex += 1) {
    const filler = createLine(font, lineWidth);
    const text =
      MARKER_PAGES.get(pageNumber) === lineIndex
        ? `${filler.slice(0, filler.indexOf(' ', 40))} ${MARKER}${filler.slice(filler.indexOf(' ', 40) + MARKER.length + 1)}`
        : filler;
    characterCount += text.length;
    page.drawText(text, {
      x: MARGIN,
      y: PAGE_HEIGHT - MARGIN - (lineIndex + 1) * LINE_HEIGHT,
      size: FONT_SIZE,
      font,
    });
  }
}

const bytes = await document.save();
writeFileSync(process.argv[2], bytes);
console.log(
  `${PAGE_COUNT} pages, ${lineCount} lines a page, ${characterCount} characters, ${bytes.length} bytes`,
);
