// The Signal mark and wordmark lockup from the Signal Design File: six chevrons, light above the middle and yellow below it, then
// "Signal" with the Creos Labs wordmark beneath. The mark is the file's own vector paths; "Creos Labs" is the brand pack's wordmark (the homepage type treatment), as a vector, so it stays sharp at every pixel density.
const PATHS = [
  "M9.60372 0V7.87402L2.78354 3.9383",
  "M0.453183 7.97241L7.27336 11.9107L0.453183 15.849",
  "M2.78354 19.8831L9.60372 15.9474V23.8214",
  "M14.2644 23.8214V15.9474L21.0846 19.8831",
  "M23.415 15.849L16.5948 11.9107L23.415 7.97241",
  "M21.0846 3.9383L14.2644 7.87402V0",
];

export function SignalLogoMark({ size = 32.8 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-2.566 -2.589 29 29" fill="none" aria-hidden="true" style={{ flex: "none", display: "block" }}>
      <defs>
        <clipPath id="signal-logo-top">
          <rect x="-4" y="-4" width="32" height="15.91" />
        </clipPath>
        <clipPath id="signal-logo-bottom">
          <rect x="-4" y="11.91" width="32" height="16" />
        </clipPath>
      </defs>
      <g clipPath="url(#signal-logo-top)" style={{ stroke: "var(--sg-logo-top, #ECEBE7)" }} strokeWidth="1.8125" strokeMiterlimit="8">
        {PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g clipPath="url(#signal-logo-bottom)" stroke="#F5C400" strokeWidth="1.8125" strokeMiterlimit="8">
        {PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

// The product lockup: the mark, the product name in capitals and "Creos Labs" beneath. Signal and Outlier share it, so the two apps read as one family.
export function SignalLogo({ name = "Signal" }: { name?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 11, minWidth: 0 }}>
      <SignalLogoMark />
      {/* Both words share one left edge. The block runs from the top of the capitals to the foot of the wordmark, and the mark's drawn height equals it. */}
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left", gap: 6, minWidth: 0 }}>
        {/* The product name as the public Signal site sets it: Helvetica Neue Bold, capitals, 18px. */}
        <span style={{ fontSize: 18, lineHeight: "13px", fontWeight: 700, textTransform: "uppercase", color: "var(--ws-ink)" }}>{name}</span>
        {/* The brand pack's wordmark as a mask, so it takes the theme's colour (white on dark, the file's "Wordmark ink" on light). */}
        <span role="img" aria-label="Creos Labs" style={{ display: "block", width: 68, height: 8.3, background: "var(--sg-logo-wordmark, #F2F0EA)", opacity: 0.85, maskImage: "url(/brand/creos/creos-labs-wordmark-on-dark.svg)", WebkitMaskImage: "url(/brand/creos/creos-labs-wordmark-on-dark.svg)", maskSize: "100% 100%", WebkitMaskSize: "100% 100%", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" }} />
      </span>
    </span>
  );
}
