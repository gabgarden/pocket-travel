import { Clock, IsoDate } from '../../domain/shared/Clock.ts';

export class SystemClock implements Clock {
  today(): IsoDate {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  nowIso(): string {
    return new Date().toISOString();
  }
}
