import { z } from 'zod';

export const statuses = ['Investigating', 'Mitigating', 'Resolved'];
export const severities = ['Critical', 'High', 'Medium', 'Low'];

export const incidentSchema = z.strictObject({
  title: z.string().trim().min(4, 'Use at least 4 characters for the title.').max(100),
  service: z.string().trim().min(2, 'Enter a service name.').max(40),
  severity: z.enum(severities),
  description: z.string().trim().max(1500).default(''),
});

export const versionSchema = z.strictObject({ version: z.int().positive() });
export const updateSchema = incidentSchema.extend({
  description: incidentSchema.shape.description.removeDefault(),
}).partial().extend({
  ...versionSchema.shape,
  status: z.enum(statuses).optional(),
  note: z.string().trim().max(1000).optional(),
});

export function incidentCode(number) {
  return 'INC-' + String(number).padStart(3, '0');
}
