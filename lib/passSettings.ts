import "server-only";
import fs from "fs";
import path from "path";
import { passesReadPath, passesWritePath } from "./storage";

/**
 * The two passes for all ebooks: prices, the launch offer of the yearly one, and the switch. The owner changes them in /admin/passes.
 * They live in passes.json beside products.json, so no rebuild is needed. Without that file the passes are OFF:
 * the All Access pass is then sold exactly as products.json says and nothing of the monthly pass shows.
 * People who already have a monthly pass keep it either way.
 */
export type PassSettings = {
  on: boolean;
  /** First month, and every month after it. Someone who already pays keeps the monthly price they started with. */
  first: number; monthly: number;
  /** One year. offer = the launch price until offerUntil: one moment, the same for everybody. */
  year: number; offer: number | null; offerUntil: number | null;
};
const START: PassSettings = { on: false, first: 499, monthly: 1199, year: 2999, offer: 1999, offerUntil: null };

const num = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : d);
export function cleanSettings(j: any): PassSettings {
  return {
    on: j?.on === true, first: num(j?.first, START.first), monthly: num(j?.monthly, START.monthly), year: num(j?.year, START.year),
    offer: j?.offer === null ? null : num(j?.offer, START.offer!), offerUntil: Number.isFinite(j?.offerUntil) ? Number(j.offerUntil) : null,
  };
}

let cache: { file: string; mtimeMs: number; s: PassSettings } | null = null;
export function passSettings(): PassSettings {
  const file = passesReadPath();
  try {
    const { mtimeMs } = fs.statSync(file);
    if (cache?.file === file && cache.mtimeMs === mtimeMs) return cache.s;
    cache = { file, mtimeMs, s: cleanSettings(JSON.parse(fs.readFileSync(file, "utf8"))) };
    return cache.s;
  } catch (e: any) {
    if (e?.code !== "ENOENT") { console.error("passes.json", e?.message); if (cache?.file === file) return cache.s; }
    return START;
  }
}

export function savePassSettings(s: PassSettings) {
  const file = passesWritePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + "\n");
  fs.renameSync(tmp, file);
  cache = null;
}

/** The launch offer while it runs, else null. Asked again at every page and every order, so the price changes by itself at the end. */
export function yearOffer(s = passSettings(), now = Date.now()): { price: number; until: number } | null {
  return s.on && s.offer && s.offer < s.year && s.offerUntil && now < s.offerUntil ? { price: s.offer, until: s.offerUntil } : null;
}
export const yearPrice = (s = passSettings(), now = Date.now()) => yearOffer(s, now)?.price ?? s.year;

/** The end of the offer when it starts now: `days` days on, at 23:59:59 Indian time. */
export function offerEnd(days: number, now = Date.now()) {
  const IST = 330 * 60_000, DAY = 86_400_000;
  return Math.floor((now + IST) / DAY + days) * DAY + DAY - 1000 - IST;
}
