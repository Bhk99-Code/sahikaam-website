/** Small checks of the pass form that run in the browser as well as in the tests. The server checks everything again. */
export const goodEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s.trim());
/** 98260 12345, +91 98260-12345, 098260 12345 → 9826012345; anything else → null. */
export function tenDigits(s: string) {
  const d = s.replace(/[\u0966-\u096f]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
const HOSTS = ["gmail.com", "yahoo.com", "yahoo.in", "yahoo.co.in", "hotmail.com", "outlook.com", "icloud.com", "rediffmail.com"];
/** One or two letters away from a well-known mail host: what was probably meant, else null. */
export function meantEmail(s: string): string | null {
  const [name, host] = s.trim().toLowerCase().split("@");
  if (!name || !host || host.length < 5 || HOSTS.includes(host) || ["ymail.com", "gmx.com", "mail.com", "email.com", "live.com"].includes(host)) return null;
  const far = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  };
  const best = HOSTS.map((h) => [far(host, h), h] as const).sort((a, b) => a[0] - b[0])[0];
  return best[0] <= 2 ? `${name}@${best[1]}` : null;
}
