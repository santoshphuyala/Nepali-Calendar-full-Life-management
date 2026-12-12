const assert = require('assert');
const XLSX = require('../vendor/xlsx.full.min.js');
const rows = [['Date', 'Festival'], ['2083/01/01', 'नववर्ष']];
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Holidays');
const bytes = XLSX.write(workbook, {type:'buffer', bookType:'xlsx'});
const restored = XLSX.read(bytes, {type:'buffer'});
assert.deepStrictEqual(XLSX.utils.sheet_to_json(restored.Sheets.Holidays, {header:1}), rows);
console.log('Bundled spreadsheet library round-trip verified');
