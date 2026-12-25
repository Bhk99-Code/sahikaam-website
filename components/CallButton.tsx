import { Icon } from "./Icon";

/** Owner pages: one tap on a phone opens the dialer with this number. Any other shape than an Indian mobile gives no button. */
export function CallButton({ mobile, name }: { mobile: string | null; name?: string | null }) {
  const d = (mobile ?? "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return (
    <a href={`tel:+91${d}`} aria-label={`Call ${name || d}`} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#15803d] px-6 text-[16px] font-bold text-white">
      <Icon name="call" size={20} /> Call
    </a>
  );
}
