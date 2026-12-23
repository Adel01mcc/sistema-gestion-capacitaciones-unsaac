import { PDFDocument } from 'pdfkit';

// Se genera una vez al emitir y se conserva en PostgreSQL, sin disco efímero.
export async function createCertificatePdf(snapshot) {
  const label = snapshot.type === 'constancia' ? 'Constancia' : 'Certificado';
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 55,
    info: { Title: `${label} ${snapshot.code}`, Author: 'Paz Sur', CreationDate: new Date(snapshot.issued_at) } });
  const chunks = [];
  const complete = new Promise((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(chunks)));
    doc.once('error', reject);
  });
  doc.rect(25, 25, doc.page.width - 50, doc.page.height - 50).lineWidth(2).stroke('#167267');
  doc.fillColor('#167267').font('Helvetica-Bold').fontSize(15).text('PAZ SUR', { align: 'center' });
  doc.moveDown(0.6).fontSize(29).text(`${label.toUpperCase()} DE APROBACIÓN`, { align: 'center' });
  doc.moveDown(0.8).fillColor('#334155').font('Helvetica').fontSize(13).text('Paz Sur acredita a', { align: 'center' });
  doc.moveDown(0.6).fillColor('#163b37').font('Helvetica-Bold').fontSize(23).text(snapshot.participant_name, { align: 'center' });
  doc.moveDown(0.6).fillColor('#334155').font('Helvetica').fontSize(13).text('Por aprobar la capacitación:', { align: 'center' });
  doc.moveDown(0.5).font('Helvetica-Bold').fontSize(18).text(snapshot.training_title, { align: 'center' });
  doc.moveDown(0.8).font('Helvetica').fontSize(12).text(`${snapshot.training_code}  |  Del ${snapshot.start_date} al ${snapshot.end_date}`, { align: 'center' });
  doc.moveDown(0.6).text(`Nota: ${snapshot.grade}/20  |  Asistencia: ${snapshot.attendance_percentage.toFixed(2)} %`, { align: 'center' });
  doc.fontSize(10).text(`Emitido: ${snapshot.issued_at.slice(0, 10)}  |  Código: ${snapshot.code}`, 55, 485, { align: 'center', width: doc.page.width - 110 });
  doc.fontSize(9).text('Registro académico de Paz Sur. Su validez se comprueba en el sistema.', 55, 510, { align: 'center', width: doc.page.width - 110 });
  doc.end();
  return complete;
}
