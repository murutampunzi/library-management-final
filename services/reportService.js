const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

function toCsv(columns, rows) {
  const escape = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = columns.map((c) => escape(c.label)).join(',');
  const lines = rows.map((row) => columns.map((c) => escape(row[c.key])).join(','));
  return [header, ...lines].join('\r\n');
}

async function toExcelBuffer(sheetName, columns, rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ALMS';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));

  sheet.columns = columns.map((c) => ({
    header: c.label,
    key: c.key,
    width: c.width || 22,
  }));

  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A8A' },
  };

  for (const row of rows) {
    const cleanRow = {};
    for (const c of columns) {
      cleanRow[c.key] = row[c.key] ?? '';
    }
    sheet.addRow(cleanRow);
  }

  return workbook.xlsx.writeBuffer();
}

function toPdfBuffer(title, columns, rows, summary = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(16).fillColor('#1e3a8a').text('Advanced Library Management System (ALMS)', { align: 'left' });
    doc.fontSize(13).fillColor('#0f172a').text(title, { align: 'left' });
    doc.fontSize(9).fillColor('#64748b').text(`Generated: ${new Date().toLocaleString()} | Total Records: ${rows.length}`);
    doc.moveDown(0.6);

    const summaryEntries = Object.entries(summary || {});
    if (summaryEntries.length) {
      doc.fontSize(9).fillColor('#334155').text(
        summaryEntries.map(([k, v]) => `${k}: ${v}`).join('   |   ')
      );
      doc.moveDown(0.6);
    }

    const pageWidth = doc.page.width - 72;
    const colCount = Math.min(columns.length, 8);
    const activeCols = columns.slice(0, colCount);
    const colWidth = pageWidth / colCount;

    let y = doc.y;
    const drawHeader = () => {
      doc.rect(36, y, pageWidth, 20).fill('#1e3a8a');
      doc.fillColor('#ffffff').fontSize(8);
      activeCols.forEach((col, i) => {
        doc.text(String(col.label).slice(0, 20), 40 + i * colWidth, y + 6, {
          width: colWidth - 8,
          ellipsis: true,
        });
      });
      y += 22;
    };

    drawHeader();

    doc.fontSize(8);
    rows.slice(0, 500).forEach((row, rowIndex) => {
      if (y > doc.page.height - 50) {
        doc.addPage();
        y = 36;
        drawHeader();
      }
      if (rowIndex % 2 === 1) {
        doc.rect(36, y - 2, pageWidth, 18).fill('#f8fafc');
      }
      doc.fillColor('#0f172a');
      activeCols.forEach((col, i) => {
        const val = row[col.key] === null || row[col.key] === undefined ? '' : String(row[col.key]);
        doc.text(val.slice(0, 40), 40 + i * colWidth, y + 2, {
          width: colWidth - 8,
          ellipsis: true,
        });
      });
      y += 18;
    });

    doc.end();
  });
}

module.exports = {
  toCsv,
  toExcelBuffer,
  toPdfBuffer,
};
