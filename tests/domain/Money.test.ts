import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/domain/shared/DomainError.ts';
import { Money } from '../../src/domain/shared/Money.ts';

describe('Money', () => {
  it('shouldCreateFromBrlWithoutFloatingPointErrors_WhenGivenDecimals', () => {
    const a = Money.fromBrl(19.99);
    const b = Money.fromBrl(0.01);

    const sum = a.add(b);

    expect(sum.cents).toBe(2000);
    expect(sum.formatBrl()).toBe('R$ 20,00');
  });

  it('shouldFormatLargeAndNegativeValuesInBrl', () => {
    expect(Money.fromCents(1234567).formatBrl()).toBe('R$ 12.345,67');
    expect(Money.fromCents(-5050).formatBrl()).toBe('-R$ 50,50');
  });

  it('shouldDistributeRemainderCentsDeterministically_WhenSplittingEqually', () => {
    const total = Money.fromCents(1000); // R$ 10,00

    const shares = total.splitEqually(3);

    expect(shares.map((s) => s.cents)).toEqual([334, 333, 333]);
    const sum = shares.reduce((acc, s) => acc.add(s), Money.zero());
    expect(sum.cents).toBe(1000);
  });

  it('shouldThrowValidationError_WhenCentsIsNotInteger', () => {
    expect(() => Money.fromCents(10.5)).toThrow(ValidationError);
  });
});
