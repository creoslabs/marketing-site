// The Signal mark and wordmark lockup from the Signal Design File: six chevrons, light above the middle and yellow below it, then
// "Signal" with the Creos Labs wordmark beneath. The mark is the file's own vector paths; "Creos Labs" is set as text, so it stays sharp at every pixel density.
const PATHS = [
  "M9.60372 0V7.87402L2.78354 3.9383",
  "M0.453183 7.97241L7.27336 11.9107L0.453183 15.849",
  "M2.78354 19.8831L9.60372 15.9474V23.8214",
  "M14.2644 23.8214V15.9474L21.0846 19.8831",
  "M23.415 15.849L16.5948 11.9107L23.415 7.97241",
  "M21.0846 3.9383L14.2644 7.87402V0",
];

export function SignalLogoMark({ size = 29 }: { size?: number }) {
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
      <g clipPath="url(#signal-logo-top)" stroke="#ECEBE7" strokeWidth="1.8125" strokeMiterlimit="8">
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

export function SignalLogo() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 11, minWidth: 0 }}>
      <SignalLogoMark />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 20, lineHeight: "22px", fontWeight: 700, color: "var(--ws-ink)" }}>Signal</span>
        <span style={{ fontSize: 9, lineHeight: "11px", fontWeight: 600, letterSpacing: "1.8px", textTransform: "uppercase", color: "var(--sg-ink-label, var(--ws-ink-60))" }}>Creos Labs</span>
      </span>
    </span>
  );
}
