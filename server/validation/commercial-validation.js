import { z } from 'zod';
import { paginationSchema, validate } from '../errors.js';

const cleanName = value => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
const nameSchema = z.string().transform(cleanName).pipe(z.string().min(1, 'Ingrese el nombre.').max(160));
export const brandNameKey = name => cleanName(name).toLocaleLowerCase('es');
const brandSchema = z.object({ name: nameSchema, active: z.boolean().default(true) }).strict();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use una fecha YYYY-MM-DD.').refine(value => {
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'La fecha no existe.');
const campaignSchema = z.object({ name: nameSchema, start_date: dateSchema, end_date: dateSchema }).strict()
  .refine(value => value.end_date >= value.start_date, { path: ['end_date'], message: 'La fecha final debe ser igual o posterior al inicio.' });
const querySchema = z.object({
  ...paginationSchema,
  search: z.string().trim().max(160).default(''),
});
const brandQuerySchema = querySchema.extend({
  active: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
});

export const parseBrandInput = input => validate(brandSchema, input);
export const parseCampaignInput = input => validate(campaignSchema, input);
export const parseCommercialQuery = input => validate(querySchema, input);
export const parseBrandQuery = input => validate(brandQuerySchema, input);
export const parseAssociationInput = input => validate(z.object({}).strict(), input);
