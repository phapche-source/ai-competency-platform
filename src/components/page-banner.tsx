/** Full-width dark banner at the top of public pages (AIVAC style). */
export function PageBanner({ label, title, lead, image = "/site/office.webp" }: { label?: string; title: string; lead?: string; image?: string }) {
  return (
    <section className="bleed relative -mt-8 mb-12 overflow-hidden bg-[var(--ink)] py-20 text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#000d1a] via-[#001a4d]/85 to-[#0052cc]/40" />
      <div className="wrap relative">
        {label && <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#8fbaff]">{label}</span>}
        <h1 className="mt-4 max-w-3xl text-3xl font-black leading-tight md:text-5xl">{title}</h1>
        {lead && <p className="mt-4 max-w-3xl text-white/80">{lead}</p>}
      </div>
    </section>
  );
}
