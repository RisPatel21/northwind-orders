export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

// A clock that only moves when told to. Used by tests and by scripts that replay events.
export class FixedClock implements Clock {
  private current: number;

  constructor(isoTime: string) {
    this.current = Date.parse(isoTime);
    if (Number.isNaN(this.current)) {
      throw new Error(`invalid time: ${isoTime}`);
    }
  }

  now(): Date {
    return new Date(this.current);
  }

  set(isoTime: string): void {
    this.current = Date.parse(isoTime);
  }

  advance(ms: number): void {
    this.current += ms;
  }
}
