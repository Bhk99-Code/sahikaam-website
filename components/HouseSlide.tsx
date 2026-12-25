import Link from "next/link";
import { Icon } from "@/components/Icon";
import { GHAR_PRICE } from "@/lib/ghar/server";

const PAGE = "/ghar-kharch";
const PLOTS = [[20, 50], [30, 40], [30, 50], [40, 60]];

/** Second slide of the home page: the house estimate calculator, in the same shape as the first slide. */
export function HouseSlide({ example }: { example: { house: string; city: string; low: string; high: string } }) {
  const size = "h-full w-0 min-w-0 flex-1 bg-transparent text-[16px] text-cream outline-none placeholder:text-fog-2";
  return (
    <div className="container-x relative grid items-center gap-10 pb-10 pt-8 lg:grid-cols-[1.08fr_1fr] lg:gap-6 lg:pb-10 lg:pt-14">
      <div className="flex min-w-0 flex-col items-start gap-6">
        <Link href={PAGE} className="inline-flex items-center gap-2 rounded-full bg-night-2 py-1.5 pl-1.5 pr-4 text-[13px] font-medium text-cream shadow-card transition hover:shadow-lift">
          <span className="tag-new">New</span> House estimate calculator <Icon name="chevron" size={15} className="text-fog" />
        </Link>
        <h2 className="font-display text-[40px] font-extrabold leading-[1.02] text-cream min-[400px]:text-[46px] sm:text-[60px] lg:text-[68px]">
          Know what your house will cost.<br />
          <span className="text-gradient">Then start building.</span>
        </h2>
        <p className="max-w-xl text-[17px] leading-relaxed text-cream-2 sm:text-[18px]">
          Answer 10 easy questions about your plot and rooms, and see a rough cost for your city. It is free.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={PAGE} className="btn-primary h-14 w-full px-8 text-[16px] sm:w-auto">See your home&apos;s cost <Icon name="arrow" size={18} strokeWidth={2.2} /></Link>
          <Link href={`${PAGE}#kit`} className="btn-ghost h-14 w-full px-7 text-[16px] sm:w-auto">Full report · ₹{GHAR_PRICE}</Link>
        </div>
        <ul className="grid gap-2.5 text-[14.5px] font-medium text-cream-2">
          {["No sign-in and no OTP", "Material and labour, both counted", "Full report: every item, quantity and rate"].map((x) => (
            <li key={x} className="flex items-center gap-2.5"><Icon name="check" size={17} strokeWidth={2.6} className="text-[#E8451A]" />{x}</li>
          ))}
        </ul>
        <div className="w-full max-w-xl pt-1">
          <form action={PAGE} className="flex h-14 items-center gap-2 rounded-full bg-night-2 pl-5 pr-2 shadow-card focus-within:ring-2 focus-within:ring-[#FF4F1F]">
            <Icon name="home" size={20} className="shrink-0 text-fog" />
            <label htmlFor="plot-w" className="sr-only">Plot width in feet</label>
            <input id="plot-w" name="w" type="number" inputMode="numeric" min={10} max={200} required placeholder="Width, ft" className={size} />
            <span aria-hidden="true" className="text-fog">×</span>
            <label htmlFor="plot-l" className="sr-only">Plot length in feet</label>
            <input id="plot-l" name="l" type="number" inputMode="numeric" min={10} max={200} required placeholder="Length, ft" className={size} />
            <button type="submit" className="btn-primary h-10 px-5 text-[14px]">Start</button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-fog">Common plots:</span>
            {PLOTS.map(([w, l]) => (
              <Link key={`${w}${l}`} href={`${PAGE}?w=${w}&l=${l}`} className="rounded-full bg-night-2 px-3 py-1 text-cream-2 shadow-card transition hover:text-[#E8451A]">{w}×{l}</Link>
            ))}
          </div>
        </div>
      </div>

      {/* Right: house photo and fact cards */}
      <div className="relative mx-auto h-[360px] w-full max-w-[540px] sm:h-[480px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/house.jpg" alt="A two-storey house with balconies and a front gate" width={880} height={930} className="absolute left-[8%] top-[5%] h-[90%] w-[84%] rounded-[36px] object-cover shadow-lift ring-1 ring-ink/[0.04]" />
        <div className="absolute left-0 top-0 z-20 flex items-center gap-3 rounded-2xl bg-night-2 p-3 pr-5 shadow-lift sm:left-[-4%]">
          <span className="icon-tile h-10 w-10"><Icon name="layers" size={19} strokeWidth={2} /></span>
          <span><span className="block text-[13px] font-bold text-cream">Every item counted</span><span className="block text-[11.5px] text-fog">Cement, steel, bricks, tiles</span></span>
        </div>
        <div className="absolute bottom-[13%] left-0 z-20 rounded-2xl bg-night-2 p-3.5 pr-5 shadow-lift">
          <span className="block text-[11.5px] text-fog">Example, {example.city}</span>
          <span className="block whitespace-nowrap font-display text-[22px] font-bold leading-tight text-cream">₹{example.low} to {example.high} lakh</span>
          <span className="block text-[11.5px] text-fog">{example.house}</span>
        </div>
        <div className="absolute bottom-[1%] right-[6%] z-20 flex items-center gap-2 rounded-full bg-night-2 py-2 pl-2 pr-4 shadow-lift">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1FA855] text-white"><Icon name="globe" size={14} strokeWidth={2.2} /></span>
          <span className="text-[12.5px] font-semibold text-cream">Hindi + English</span>
        </div>
      </div>
    </div>
  );
}
