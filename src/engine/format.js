const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/**
 * Format large numbers into crisp incremental-game notation (e.g. 1.25K, 4.8M).
 * Guards against NaN, Infinity, and negative zero.
 */
export function formatNumber(value) {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 1000) {
    return value >= 100 ? String(Math.floor(value)) : String(Math.round(value * 10) / 10).replace(/\.0$/, '');
  }
  const tier = Math.min(Math.floor(Math.log10(value) / 3), SUFFIXES.length - 1);
  const scaled = value / 10 ** (tier * 3);
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  return `${scaled.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}${SUFFIXES[tier]}`;
}

export function formatInteger(value) {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 1000) return String(Math.floor(value));
  return formatNumber(value);
}

export function formatMultiplier(value) {
  if (!Number.isFinite(value) || value <= 1) return 'x1.0';
  return `x${value >= 100 ? formatNumber(value) : value.toFixed(1)}`;
}
