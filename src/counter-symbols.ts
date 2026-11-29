import { counterTerritoryCurrencies } from './counter-currencies.js';
import type { SequenceNumberFormatOptions } from './model.js';

export interface CounterSymbols {
  currency: string;
  currencySymbol: string;
  minus: string;
  percent: string;
  perMille: string;
  numeric(value: string, monetary?: boolean): string;
}

const asciiSymbols: CounterSymbols = Object.freeze({
  currency: 'XXX', currencySymbol: '¤', minus: '-', percent: '%', perMille: '‰',
  numeric: (value: string) => value,
});
const cache = new Map<string, CounterSymbols>();
type Parts = Intl.NumberFormatPart[];

function part(parts: Parts, type: Intl.NumberFormatPartTypes, fallback: string): string {
  return parts.find(item => item.type === type)?.value ?? fallback;
}

function directionalMarks(parts: Parts): string {
  return parts.filter(item => item.type === 'literal')
    .map(item => item.value.match(/\p{Cf}/gu)?.join('') ?? '').join('');
}

function decimalDigits(format: Intl.NumberFormat): string[] {
  return Array.from({ length: 10 }, (_, value) => part(format.formatToParts(value), 'integer', String(value)));
}

function contiguous(digits: string[]): boolean {
  const zero = digits[0]!.codePointAt(0) ?? 0;
  return zero <= 0xffff && digits.every((digit, index) => digit.length === 1 && digit.charCodeAt(0) === zero + index);
}

/** ECMA-402 (2025) §16.3.6, Intl.NumberFormat.prototype.formatToParts.
 * Locale settings supply symbols only. The counter and DecimalFormat
 * rounding remain exact integer operations, independent of Intl rounding.
 * https://tc39.es/ecma402/2025/#sec-intl.numberformat.prototype.formattoparts */
export function counterSymbols(options: SequenceNumberFormatOptions = {}): CounterSymbols {
  if (options.locale === undefined && options.currency === undefined) return asciiSymbols;
  const key = JSON.stringify(options);
  const cached = cache.get(key);
  if (cached) return cached;
  const locale = new Intl.Locale(options.locale ?? 'en');
  let language = locale.toString();
  let decimal = new Intl.NumberFormat(language, { useGrouping: true, minimumFractionDigits: 1 });
  let digits = decimalDigits(decimal);
  if (!contiguous(digits)) {
    // Java SE 21 DecimalFormat, “Digits”, starts at a single localized
    // zero. A nondecimal numbering system cannot supply that sequence.
    // https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html#digits
    language = new Intl.Locale(locale, { numberingSystem: 'latn' }).toString();
    decimal = new Intl.NumberFormat(language, { useGrouping: true, minimumFractionDigits: 1 });
    digits = decimalDigits(decimal);
  }

  const unicodeExtension = language.split('-u-')[1];
  const declaredCurrency = unicodeExtension?.match(/(?:^|-)cu-([a-z]{3})(?:-|$)/i)?.[1];
  // Unicode CLDR 48 supplemental Currency Data selects tender for an
  // explicit territory. Keep a language-only locale independent of any
  // region that Intl might infer. See third_party/cldr/provenance.json.
  const territoryCurrency = locale.region === undefined ? undefined : counterTerritoryCurrencies[locale.region];
  const currency = (options.currency ?? declaredCurrency ?? territoryCurrency ?? 'XXX').toUpperCase();
  const moneyFormat = new Intl.NumberFormat(language, {
    style: 'currency', currency, minimumFractionDigits: 1, maximumFractionDigits: 1,
  });
  const plain = decimal.formatToParts(12345.6);
  const monetary = moneyFormat.formatToParts(12345.6);
  const percentParts = new Intl.NumberFormat(language, { style: 'percent' }).formatToParts(1);
  const negative = decimal.formatToParts(-1);
  const exponentParts = new Intl.NumberFormat(language, { notation: 'scientific' }).formatToParts(10000);
  const point = part(plain, 'decimal', '.');
  const group = part(plain, 'group', ',');
  const currencyPoint = part(monetary, 'decimal', point);
  const currencyGroup = part(monetary, 'group', group);
  const exponent = part(exponentParts, 'exponentSeparator', 'E');
  const minus = directionalMarks(negative) + part(negative, 'minusSign', '-');
  const afterCurrency = monetary[monetary.findIndex(item => item.type === 'currency') + 1];
  const currencyMark = afterCurrency?.type === 'literal' ? directionalMarks([afterCurrency]) : '';
  const symbols: CounterSymbols = {
    currency,
    currencySymbol: currency === 'XXX' ? '¤' : part(monetary, 'currency', currency) + currencyMark,
    minus,
    percent: part(percentParts, 'percentSign', '%') + directionalMarks(percentParts),
    perMille: digits[0] === '٠' || digits[0] === '۰' ? '؉' : '‰',
    numeric(value, money = false) {
      const tokens: Readonly<Record<string, string>> = {
        '.': money ? currencyPoint : point, ',': money ? currencyGroup : group, E: exponent, '-': minus,
      };
      return value.replace(/[0-9.,E-]/g, token => tokens[token] ?? digits[Number(token)]!);
    },
  };
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(key, Object.freeze(symbols));
  return symbols;
}
