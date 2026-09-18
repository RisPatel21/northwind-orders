export interface Carrier {
  id: string;
  name: string;
  // Last time of day, in the customer's local time, at which an order still leaves the
  // fulfilment centre the same day. "HH:MM", 24-hour clock.
  cutoff: string;
  // Working days from dispatch to the customer's door.
  transitDays: number;
}

export const CARRIERS: Record<string, Carrier> = {
  swiftline: { id: 'swiftline', name: 'Swiftline Express', cutoff: '16:00', transitDays: 2 },
  'coastal-parcel': { id: 'coastal-parcel', name: 'Coastal Parcel', cutoff: '14:00', transitDays: 3 },
  eurolink: { id: 'eurolink', name: 'EuroLink Post', cutoff: '15:00', transitDays: 2 },
};

interface Region {
  carrierId: string;
  // Used when checkout does not send the browser's time zone.
  defaultTimeZone: string;
}

const REGIONS: Record<string, Region> = {
  IN: { carrierId: 'swiftline', defaultTimeZone: 'Asia/Kolkata' },
  US: { carrierId: 'coastal-parcel', defaultTimeZone: 'America/New_York' },
  CA: { carrierId: 'coastal-parcel', defaultTimeZone: 'America/Toronto' },
  GB: { carrierId: 'eurolink', defaultTimeZone: 'Europe/London' },
  IE: { carrierId: 'eurolink', defaultTimeZone: 'Europe/Dublin' },
  DE: { carrierId: 'eurolink', defaultTimeZone: 'Europe/Berlin' },
  FR: { carrierId: 'eurolink', defaultTimeZone: 'Europe/Paris' },
  NL: { carrierId: 'eurolink', defaultTimeZone: 'Europe/Amsterdam' },
};

export function isShippingCountry(country: unknown): country is string {
  return typeof country === 'string' && country in REGIONS;
}

export function carrierForCountry(country: string): Carrier {
  const region = REGIONS[country];
  if (!region) {
    throw new Error(`we do not ship to ${country}`);
  }
  return CARRIERS[region.carrierId];
}

export function defaultTimeZone(country: string): string {
  const region = REGIONS[country];
  if (!region) {
    throw new Error(`we do not ship to ${country}`);
  }
  return region.defaultTimeZone;
}

export function parseCutoff(cutoff: string): { hours: number; minutes: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(cutoff);
  if (!match) {
    throw new Error(`invalid cut-off time: ${cutoff}`);
  }
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}
