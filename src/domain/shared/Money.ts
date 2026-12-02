import { ValidationError } from './DomainError.ts';

/**
 * Value Object representing Brazilian Real (BRL) in integer cents
 * to avoid IEEE-754 floating-point precision bugs.
 */
export class Money {
  private readonly _cents: number;

  private constructor(cents: number) {
    if (!Number.isInteger(cents)) {
      throw new ValidationError(`Money cents must be an integer, received: ${cents}`);
    }
    this._cents = cents;
  }

  static fromCents(cents: number): Money {
    return new Money(cents);
  }

  static fromBrl(amount: number): Money {
    if (!Number.isFinite(amount)) {
      throw new ValidationError('Valor monetário inválido.');
    }
    return new Money(Math.round(amount * 100));
  }

  static zero(): Money {
    return new Money(0);
  }

  get cents(): number {
    return this._cents;
  }

  get brl(): number {
    return this._cents / 100;
  }

  isZero(): boolean {
    return this._cents === 0;
  }

  isPositive(): boolean {
    return this._cents > 0;
  }

  isNegative(): boolean {
    return this._cents < 0;
  }

  add(other: Money): Money {
    return new Money(this._cents + other._cents);
  }

  subtract(other: Money): Money {
    return new Money(this._cents - other._cents);
  }

  abs(): Money {
    return new Money(Math.abs(this._cents));
  }

  equals(other: Money): boolean {
    return this._cents === other._cents;
  }

  /**
   * Splits an amount equally into `count` parts.
   * Remainder cents are distributed 1 cent at a time to the first `remainder` shares
   * so the sum of shares always equals the original amount.
   */
  splitEqually(count: number): Money[] {
    if (!Number.isInteger(count) || count <= 0) {
      throw new ValidationError('A quantidade de participantes para divisão deve ser maior que zero.');
    }
    const base = Math.trunc(this._cents / count);
    const remainder = this._cents % count;
    const result: Money[] = [];

    for (let i = 0; i < count; i++) {
      const extra = i < Math.abs(remainder) ? Math.sign(remainder) : 0;
      result.push(new Money(base + extra));
    }
    return result;
  }

  formatBrl(): string {
    const isNeg = this._cents < 0;
    const absCents = Math.abs(this._cents);
    const reais = Math.floor(absCents / 100);
    const centavos = absCents % 100;
    const reaisFormatted = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const centavosFormatted = centavos.toString().padStart(2, '0');
    return `${isNeg ? '-' : ''}R$ ${reaisFormatted},${centavosFormatted}`;
  }
}
