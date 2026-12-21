export default function HeroVisual() {
  return (
    <figure className="overflow-hidden rounded-[28px] border border-[#d5e0d8] bg-[#14352b] shadow-[0_24px_60px_rgba(20,53,43,0.18)]">
      <svg
        viewBox="0 0 640 520"
        role="img"
        aria-labelledby="hero-visual-title hero-visual-desc"
        className="h-auto w-full"
      >
        <title id="hero-visual-title">Agricultural finance illustration</title>
        <desc id="hero-visual-desc">
          An illustrated maize field beside a lending dossier. The dossier shows
          farmer consent, farm area, and a repayment schedule. It is a product
          illustration, not live portfolio data.
        </desc>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d4a3a" />
            <stop offset="100%" stopColor="#2f6b4d" />
          </linearGradient>
          <linearGradient id="field" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3f7a45" />
            <stop offset="100%" stopColor="#245c34" />
          </linearGradient>
        </defs>
        <rect width="640" height="520" fill="url(#sky)" />
        <circle cx="520" cy="78" r="34" fill="#e7c77a" opacity="0.9" />
        <path d="M0 210c80-40 150-20 230 8 70 24 130 10 190-18 70-32 140-28 220 8v312H0Z" fill="url(#field)" />
        <path d="M0 268c90-18 160 8 250 18 86 10 150-16 230-8 54 6 110 22 160 18v224H0Z" fill="#1f5130" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
          <path
            key={row}
            d={`M${20 + row * 28} 520 C ${40 + row * 28} 430, ${10 + row * 28} 360, ${48 + row * 28} 300`}
            stroke="#d7e7b8"
            strokeWidth="3"
            fill="none"
            opacity="0.55"
          />
        ))}
        <g transform="translate(292 78)">
          <rect width="312" height="360" rx="24" fill="#f7f4ec" />
          <text x="24" y="40" fill="#6d7f74" fontSize="12" fontFamily="Arial, sans-serif">
            Lending dossier
          </text>
          <text x="24" y="68" fill="#14352b" fontSize="20" fontWeight="700" fontFamily="Arial, sans-serif">
            Maize season review
          </text>
          <rect x="24" y="88" width="128" height="28" rx="14" fill="#e5f2ea" />
          <text x="38" y="107" fill="#1f6b45" fontSize="12" fontFamily="Arial, sans-serif">
            Farmer approved
          </text>
          <text x="24" y="148" fill="#52645a" fontSize="12" fontFamily="Arial, sans-serif">
            Farm area on file
          </text>
          <text x="24" y="170" fill="#14352b" fontSize="16" fontWeight="700" fontFamily="Arial, sans-serif">
            Consented field record
          </text>
          <text x="24" y="206" fill="#52645a" fontSize="12" fontFamily="Arial, sans-serif">
            Separate checks
          </text>
          <text x="24" y="228" fill="#14352b" fontSize="14" fontFamily="Arial, sans-serif">
            Yield class · Affordability · Decision
          </text>
          <text x="24" y="264" fill="#52645a" fontSize="12" fontFamily="Arial, sans-serif">
            Repayment schedule
          </text>
          {[0, 1, 2, 3].map((index) => (
            <g key={index} transform={`translate(24 ${280 + index * 18})`}>
              <rect width="180" height="8" rx="4" fill="#e4ebe6" />
              <rect width={70 + index * 22} height="8" rx="4" fill="#1f7a52" />
            </g>
          ))}
        </g>
      </svg>
      <figcaption className="border-t border-white/10 px-5 py-3 text-xs leading-5 text-[#d5e4db]">
        Illustration only. AgriCredit Pro does not display invented portfolio
        totals on this page.
      </figcaption>
    </figure>
  );
}
