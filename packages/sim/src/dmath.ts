/**
 * Deterministic math for the simulation.
 *
 * The ECMAScript spec lets engines approximate Math.exp, Math.log, Math.pow,
 * Math.sin and friends (and the ** operator) however they like, and V8 and
 * SpiderMonkey do return different last bits for some inputs. Basic
 * arithmetic (+ - * /), Math.sqrt, Math.floor/ceil/round/trunc/abs/min/max
 * and number parsing are exact under IEEE 754, so everything here is built
 * from those alone, with a fixed order of operations.
 *
 * Accuracy is a few ulps for exp, log, sin and cos, and about 1e-13 relative
 * for pow with large exponents, which is plenty for game balance. What matters
 * is that every engine gets the same bits.
 */

const view = new DataView(new ArrayBuffer(8));

/** Exact 2^k for integer k in [-1022, 1023]. */
function pow2i(k: number): number {
  view.setUint32(0, ((k + 1023) << 20) >>> 0);
  view.setUint32(4, 0);
  return view.getFloat64(0);
}

const TWO_1023 = pow2i(1023);
const TWO_M969 = pow2i(-969); // 2^-1022 * 2^53
const TWO_54 = pow2i(54);
const TWO_M1022 = pow2i(-1022);

/** x * 2^k, exact unless the result over- or underflows (same as C scalbn). */
function scalbn(x: number, k: number): number {
  let y = x;
  let n = k;
  if (n > 1023) {
    y *= TWO_1023;
    n -= 1023;
    if (n > 1023) {
      y *= TWO_1023;
      n -= 1023;
      if (n > 1023) n = 1023;
    }
  } else if (n < -1022) {
    y *= TWO_M969;
    n += 969;
    if (n < -1022) {
      y *= TWO_M969;
      n += 969;
      if (n < -1022) n = -1022;
    }
  }
  return y * pow2i(n);
}

// ln 2 split so that k * LN2_HI is exact for |k| < 2^20.
const LN2_HI = 6.93147180369123816490e-1;
const LN2_LO = 1.90821492927058770002e-10;
export const LN2 = 0.6931471805599453;
export const LN10 = 2.302585092994046;
const INV_LN2 = 1.4426950408889634;
const SQRT2 = 1.4142135623730951;

export const PI = 3.141592653589793;

// Taylor coefficients 1/n!, computed once with exact-by-spec division.
const INV_FACT: number[] = [1];
for (let n = 1; n <= 20; n++) INV_FACT.push((INV_FACT[n - 1] as number) / n);
const F = (n: number): number => INV_FACT[n] as number;

export function exp(x: number): number {
  if (x !== x) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019412) return 0;
  if (x === 0) return 1;
  const k = Math.floor(x * INV_LN2 + 0.5);
  const r = x - k * LN2_HI - k * LN2_LO;
  // |r| <= ~0.347, Taylor to degree 13 is below 1e-17.
  let p = F(13);
  p = p * r + F(12);
  p = p * r + F(11);
  p = p * r + F(10);
  p = p * r + F(9);
  p = p * r + F(8);
  p = p * r + F(7);
  p = p * r + F(6);
  p = p * r + F(5);
  p = p * r + F(4);
  p = p * r + F(3);
  p = p * r + F(2);
  p = p * r + 1;
  p = p * r + 1;
  return scalbn(p, k);
}

export function log(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let e = 0;
  let v = x;
  if (v < TWO_M1022) {
    v *= TWO_54; // lift subnormals into the normal range
    e = -54;
  }
  view.setFloat64(0, v);
  const hi = view.getUint32(0);
  e += ((hi >>> 20) & 0x7ff) - 1023;
  view.setUint32(0, ((hi & 0x000fffff) | 0x3ff00000) >>> 0);
  let m = view.getFloat64(0); // [1, 2)
  if (m > SQRT2) {
    m /= 2;
    e += 1;
  }
  // log(m) = 2 atanh(s), s = (m - 1) / (m + 1), |s| <= 0.1716
  const s = (m - 1) / (m + 1);
  const s2 = s * s;
  let p = 1 / 21;
  p = p * s2 + 1 / 19;
  p = p * s2 + 1 / 17;
  p = p * s2 + 1 / 15;
  p = p * s2 + 1 / 13;
  p = p * s2 + 1 / 11;
  p = p * s2 + 1 / 9;
  p = p * s2 + 1 / 7;
  p = p * s2 + 1 / 5;
  p = p * s2 + 1 / 3;
  p = p * s2 + 1;
  const logm = 2 * s * p;
  return e * LN2_HI + (e * LN2_LO + logm);
}

export function log2(x: number): number {
  return log(x) * INV_LN2;
}

export function log10(x: number): number {
  return log(x) / LN10;
}

function isInteger(y: number): boolean {
  return Math.floor(y) === y && Math.abs(y) !== Infinity;
}

/** Integer power by repeated squaring, for |n| <= 64. */
function powInt(x: number, n: number): number {
  let base = x;
  let e = Math.abs(n);
  let result = 1;
  while (e > 0) {
    if (e % 2 === 1) result *= base;
    base *= base;
    e = Math.floor(e / 2);
  }
  return n < 0 ? 1 / result : result;
}

export function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (x !== x || y !== y) return NaN;
  if (x === 1) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (isInteger(y) && Math.abs(y) <= 64) return powInt(x, y);
  if (x < 0) {
    if (!isInteger(y)) return NaN;
    const odd = Math.abs(y % 2) === 1;
    const r = exp(y * log(-x));
    return odd ? -r : r;
  }
  if (x === Infinity) return y > 0 ? Infinity : 0;
  return exp(y * log(x));
}

// pi/2 in three 33-bit pieces (fdlibm), so k * piece is exact for |k| < 2^20.
const PIO2_1 = 1.57079632673412561417e0;
const PIO2_2 = 6.07710050630396597660e-11;
const PIO2_3 = 2.02226624871116645580e-21;
const INV_PIO2 = 6.36619772367581382433e-1;

function reduce(x: number): [number, number] {
  const k = Math.floor(x * INV_PIO2 + 0.5);
  const r = x - k * PIO2_1 - k * PIO2_2 - k * PIO2_3;
  const quadrant = ((k % 4) + 4) % 4;
  return [r, quadrant];
}

/** sin on [-pi/4, pi/4]: r - r^3/3! + r^5/5! - ... to r^17. */
function kSin(r: number): number {
  const r2 = r * r;
  let p = F(17);
  p = p * r2 - F(15);
  p = p * r2 + F(13);
  p = p * r2 - F(11);
  p = p * r2 + F(9);
  p = p * r2 - F(7);
  p = p * r2 + F(5);
  p = p * r2 - F(3);
  return r + r * r2 * p;
}

/** cos on [-pi/4, pi/4]: 1 - r^2/2! + r^4/4! - ... to r^18. */
function kCos(r: number): number {
  const r2 = r * r;
  let p = -F(18);
  p = p * r2 + F(16);
  p = p * r2 - F(14);
  p = p * r2 + F(12);
  p = p * r2 - F(10);
  p = p * r2 + F(8);
  p = p * r2 - F(6);
  p = p * r2 + F(4);
  p = p * r2 - F(2);
  return 1 + r2 * p;
}

export function sin(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  if (x === 0) return x;
  const [r, q] = reduce(x);
  switch (q) {
    case 0:
      return kSin(r);
    case 1:
      return kCos(r);
    case 2:
      return -kSin(r);
    default:
      return -kCos(r);
  }
}

export function cos(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  const [r, q] = reduce(x);
  switch (q) {
    case 0:
      return kCos(r);
    case 1:
      return -kSin(r);
    case 2:
      return -kCos(r);
    default:
      return kSin(r);
  }
}

/** Math.sqrt is correctly rounded by IEEE 754, so it is safe to use directly. */
export const sqrt = Math.sqrt;
