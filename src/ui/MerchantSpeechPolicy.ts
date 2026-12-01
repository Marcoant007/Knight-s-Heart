import type { MerchantId, MerchantLine } from '../audio/merchantCatalog';

/** Browsing is silent. Automatic barks are reserved for infrequent shop events. */
export class MerchantSpeechPolicy {
  private readonly lastLine = new Map<string, number>();
  private lastAutomatic = -Infinity;
  private readonly cooldown: Record<MerchantLine, number> = { saudacao: 90_000, compra: 10_000, sem_moedas: 20_000 };

  allow(merchant: MerchantId, line: MerchantLine, now: number): boolean {
    const key = `${merchant}:${line}`;
    if (now - (this.lastLine.get(key) ?? -Infinity) < this.cooldown[line]) return false;
    // A confirmed sale may answer a greeting; other barks get breathing room.
    if (line !== 'compra' && now - this.lastAutomatic < 8_000) return false;
    this.lastLine.set(key, now);
    this.lastAutomatic = now;
    return true;
  }
}
