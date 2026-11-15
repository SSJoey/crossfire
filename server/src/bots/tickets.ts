import { randomUUID } from 'node:crypto';
import { PLAYABLE_HERO_IDS, type HeroId } from '@crossfire/shared/heroes';
import { nameSkeleton } from '@crossfire/shared/rules/validation';

/** The lowest free "Bot N" name (names compare by look-alike skeleton, like uniqueName). */
export function nextBotName(taken: Iterable<string>): string {
  const seen = new Set<string>();
  for (const t of taken) seen.add(nameSkeleton(t));
  for (let n = 1; ; n++) if (!seen.has(nameSkeleton(`Bot ${n}`))) return `Bot ${n}`;
}

/**
 * The hero for a new bot: the host's choice, or for 'random' one of the playable heroes (stage
 * 2c.1), from `randInt(n)`
 * (a whole number in [0, n); the room passes `crypto.randomInt`).
 */
export function pickBotHero(choice: HeroId | 'random', randInt: (n: number) => number): HeroId {
  if (choice !== 'random') return choice;
  return PLAYABLE_HERO_IDS[randInt(PLAYABLE_HERO_IDS.length)] ?? 'ember';
}

/**
 * One-time join tickets for bots the host page adds. The room gives a ticket to its bot
 * process; the bot joins with it, and the room marks that player as a bot at join time.
 * A ticket is a random UUID, works once and expires. The store never holds more than `max`.
 */
export class BotTickets {
  private readonly tickets = new Map<string, { name: string; hero: HeroId; expiresMs: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly max: number,
  ) {}

  /** A new ticket for a bot called `name` playing `hero`, or null when `max` are already pending. */
  issue(name: string, nowMs: number, hero: HeroId = 'ember'): string | null {
    if (this.pending(nowMs) >= this.max) return null;
    const ticket = randomUUID();
    this.tickets.set(ticket, { name, hero, expiresMs: nowMs + this.ttlMs });
    return ticket;
  }

  /** Uses up a ticket. Returns the bot's name and hero, or null for anything unknown, used or expired. */
  consume(ticket: unknown, nowMs: number): { name: string; hero: HeroId } | null {
    if (typeof ticket !== 'string') return null;
    this.prune(nowMs);
    const t = this.tickets.get(ticket);
    if (!t) return null;
    this.tickets.delete(ticket);
    return { name: t.name, hero: t.hero };
  }

  /** Tickets issued but not yet used or expired. */
  pending(nowMs: number): number {
    this.prune(nowMs);
    return this.tickets.size;
  }

  /** Names of the pending tickets (their seats are taken). */
  names(nowMs: number): string[] {
    this.prune(nowMs);
    return [...this.tickets.values()].map((t) => t.name);
  }

  clear(): void {
    this.tickets.clear();
  }

  private prune(nowMs: number): void {
    for (const [k, t] of this.tickets) if (t.expiresMs < nowMs) this.tickets.delete(k);
  }
}
