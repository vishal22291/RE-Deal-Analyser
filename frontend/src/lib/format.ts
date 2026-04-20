export const fmtOMR = (v: number) =>
  `OMR ${v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export const fmtPct = (v: number) => `${(v * 100).toFixed(2)}%`;

export const fmtX = (v: number) => `${v.toFixed(2)}x`;
