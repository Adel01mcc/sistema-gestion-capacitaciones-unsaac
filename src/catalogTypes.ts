import type { Training } from './types';

export interface Brand {
  id: number;
  name: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Campaign {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  created_at: string;
  updated_at: string;
}

export type CommercialKind = 'brands' | 'campaigns';
export type CatalogItem = Brand | Campaign;
export type RelatedTraining = Pick<Training, 'id' | 'code' | 'title' | 'status' | 'start_date' | 'end_date'>;
