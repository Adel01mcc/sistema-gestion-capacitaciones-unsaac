import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reportCsv } from '../src/danielaReportCsv.ts';

test('HU-14 CSV conserva filtros, estado y los mismos conteos de pantalla', () => {
  const csv = reportCsv([{status:'programada',trainings:2,enrollments:3,evaluated:1,certificates:0}], {from:'2027-01-01',to:'2027-01-31'});
  assert.equal(csv, 'Desde;Hasta;Estado;Capacitaciones;Inscripciones activas;Evaluaciones;Certificados vigentes\r\n2027-01-01;2027-01-31;Programada;2;3;1;0\r\n');
});

test('HU-14 reporte vacío conserva encabezados sin inventar filas', () => {
  assert.equal(reportCsv([], {from:'',to:''}).trim().split('\r\n').length, 1);
});

test('HU-14 exportación rechaza estado/conteos inválidos', () => {
  assert.throws(() => reportCsv([{status:'programada',trainings:-1,enrollments:3,evaluated:1,certificates:0}], {from:'',to:''}));
  assert.throws(() => reportCsv([{status:'=1+1',trainings:1,enrollments:3,evaluated:1,certificates:0}], {from:'',to:''}));
});
