export function maskPII(input: string): {masked: string; count: number} {
  let count = 0;
  let out = input;
  const replace = (re: RegExp, label: string) => {
    out = out.replace(re, () => {
      count += 1;
      return label;
    });
  };
  replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[ID masked]');
  replace(/\+?\d[\d\s-]{8,}\d/g, '[phone masked]');
  replace(/[\w.+-]+@[\w.-]+/g, '[email/UPI masked]');
  replace(/\b(Mr|Mrs|Ms|Shri|Smt|Dr)\.?\s+[A-Z][a-z]+/g, '[name masked]');
  return {masked: out, count};
}
