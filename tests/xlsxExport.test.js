const test = require('node:test');
const assert = require('node:assert/strict');
const { inflateRawSync } = require('node:zlib');
const { buildXlsx, exportFileName, readExportMaxRows, EXPORT_MAX_ROWS_DEFAULT } = require('../dist/xlsxExport.js');

function zipEntries(zip) {
  const entries = new Map();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zip.toString('utf8', nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    const compressed = zip.subarray(dataStart, dataStart + compressedSize);
    entries.set(name, inflateRawSync(compressed).toString('utf8'));
    offset = dataStart + compressedSize;
  }
  return entries;
}

test('export filename uses the grid name and supplied calendar date', () => {
  assert.equal(exportFileName('Grants', '2026-12-15'), 'Grants_2026-12-15.xlsx');
});

test('export row limit accepts a positive whole-number setting and falls back for invalid values', () => {
  assert.equal(readExportMaxRows({ PAM_EXPORT_MAX_ROWS: '250' }), 250);
  assert.equal(readExportMaxRows({ PAM_EXPORT_MAX_ROWS: ' 7 ' }), 7);
  assert.equal(readExportMaxRows({ PAM_EXPORT_MAX_ROWS: '0' }), EXPORT_MAX_ROWS_DEFAULT);
  assert.equal(readExportMaxRows({ PAM_EXPORT_MAX_ROWS: '1.5' }), EXPORT_MAX_ROWS_DEFAULT);
  assert.equal(readExportMaxRows({}), EXPORT_MAX_ROWS_DEFAULT);
});

test('workbook writes text, numeric, and date cells with their respective cell types', () => {
  const workbook = buildXlsx(
    'Grants',
    [['FAIN', 'Amount', 'Start Date'], ['<grant>', 125.5, { date: '2024-01-02' }]],
    new Date('2026-12-15T12:00:00Z')
  );
  assert.equal(workbook.readUInt32LE(0), 0x04034b50);
  const entries = zipEntries(workbook);
  const sheet = entries.get('xl/worksheets/sheet1.xml');
  assert.ok(sheet);
  assert.match(sheet, /&lt;grant&gt;/);
  assert.match(sheet, /<c r="B2"><v>125\.5<\/v><\/c>/);
  assert.match(sheet, /<c r="C2" s="1"><v>45293<\/v><\/c>/);
});
