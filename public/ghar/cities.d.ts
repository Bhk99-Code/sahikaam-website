type City = { name: string; hi: string; lat: number; lon: number; state: string };
export function cityLabel(name: string, lang: string, short?: boolean): string;
export const CITY: City[];
export function loadTowns(list: string[]): void;
export function findCity(text: string, states?: Record<string, string>, top?: string[], max?: number): { city: City; town?: string; r: number }[];
export function nearestCity(lat: number, lon: number): { city: City; km: number };
