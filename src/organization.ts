import type { Area } from './participationTypes.ts';

export type Placement = { site_id: number; area_id: number };

export function changeSite(value: Placement, site_id: number): Placement {
  return { site_id, area_id: value.site_id === site_id ? value.area_id : 0 };
}

export function workerPath({ site_id, area_id }: Placement, search: string, page: number) {
  const query = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search.trim()) query.set('search', search.trim());
  if (site_id) query.set('site_id', String(site_id));
  if (site_id && area_id) query.set('area_id', String(area_id));
  return '/workers?' + query;
}

export function workerBody({ site_id, area_id }: Placement, areas: Area[], user_id?: number) {
  if (!Number.isSafeInteger(site_id) || site_id <= 0) throw new Error('Selecciona una sede.');
  if (!Number.isSafeInteger(area_id) || area_id <= 0) throw new Error('Selecciona un área.');
  if (!areas.some(a => a.id === area_id && a.site_id === site_id && a.active))
    throw new Error('El área no está activa en esta sede.');
  if (user_id === undefined) return { site_id, area_id };
  if (!Number.isSafeInteger(user_id) || user_id <= 0) throw new Error('Selecciona una identidad válida.');
  return { user_id, site_id, area_id };
}
