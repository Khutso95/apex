import type { GeoChoice } from '../lib/types';

export const REGIONS: (GeoChoice & { detail: string })[] = [
  { code: 'ZA', name: 'South Africa', allowed: true, detail: 'Permitted region' },
  { code: 'GB', name: 'United Kingdom', allowed: true, detail: 'Permitted region' },
  { code: 'IE', name: 'Ireland', allowed: true, detail: 'Permitted region' },
  { code: 'MT', name: 'Malta', allowed: true, detail: 'Permitted region' },
  { code: 'GI', name: 'Gibraltar', allowed: true, detail: 'Permitted region' },
  { code: 'CA-ON', name: 'Canada — Ontario', allowed: true, detail: 'Permitted region' },
  { code: 'US-WA', name: 'United States — Washington', allowed: false, detail: 'Wagering is blocked here' },
  { code: 'US-ID', name: 'United States — Idaho', allowed: false, detail: 'Wagering is blocked here' },
  { code: 'FR', name: 'France', allowed: false, detail: 'Wagering is blocked here' },
  { code: 'AU', name: 'Australia', allowed: false, detail: 'Wagering is blocked here' },
];
