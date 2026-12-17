import {
  formatBRL,
  formatDate,
  formatDateTime,
  getFirstName,
  getInitials,
  installments,
} from './format';

describe('format utilities', () => {
  const normalize = (value: string): string => value.replace(/\u00a0/g, ' ');

  it('formats BRL values and fallbacks', () => {
    expect(normalize(formatBRL(1299.9))).toBe('R$ 1.299,90');
    expect(normalize(formatBRL('49.9'))).toBe('R$ 49,90');
    expect(normalize(formatBRL(null))).toBe('R$ 0,00');
    expect(normalize(formatBRL(Number.NaN))).toBe('R$ 0,00');
  });

  it('calculates installment values', () => {
    expect(normalize(installments(120, 12))).toBe('R$ 10,00');
    expect(normalize(installments('1200', 10))).toBe('R$ 120,00');
    expect(normalize(installments(null))).toBe('R$ 0,00');
    expect(normalize(installments(Number.POSITIVE_INFINITY))).toBe('R$ 0,00');
  });

  it('formats dates and handles empty or invalid values', () => {
    expect(formatDate('2026-12-17T15:30:00')).toBe('17/12/2026');
    expect(formatDateTime('2026-12-17T15:30:00')).toBe('17/12/2026 às 15:30');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('invalid')).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
    expect(formatDateTime('invalid')).toBe('—');
  });

  it('derives first names and initials safely', () => {
    expect(getFirstName('  Ana Maria Souza ')).toBe('Ana');
    expect(getFirstName('')).toBe('');
    expect(getFirstName(null)).toBe('');
    expect(getInitials('Ana Maria Souza')).toBe('AS');
    expect(getInitials('Ana')).toBe('A');
    expect(getInitials('   ')).toBe('A');
    expect(getInitials(undefined)).toBe('A');
  });
});
