// Zona horaria operativa de Paz Sur. Se usa para reglas de «hoy» sin depender
// de la zona del servidor (Render/Supabase operan en UTC).
export const PAZ_SUR_TIME_ZONE = 'America/Lima';
export const limaToday = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: PAZ_SUR_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);
