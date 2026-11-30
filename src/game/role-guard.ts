import roleJson from './config/role-guard.json';

/**
 * Owner playtest (25 Nov): the AI client once asked the stylist "What color do you want today?" - the stylist's own
 * question, as if the roles had swapped. The client is always the customer. Shared by the server (check her reply,
 * ask again, drop the sentence) and the game (never show such a line as her question waiting for an answer). Pure;
 * config: config/role-guard.json.
 */
export interface RoleGuardConfig {
  stylistLines: RegExp[];
  correctionNote: string;
  fallbackLine: string;
  /** Story 076 (Swap seats, the AI is the tech): lines only the customer says. */
  customerLines: RegExp[];
  techCorrectionNote: string;
  techFallbackLine: string;
}

export function parseRoleGuardConfig(raw: unknown): RoleGuardConfig {
  const c = (raw ?? {}) as Record<string, unknown>;
  const fail = (what: string): never => {
    throw new Error(`role-guard.json: ${what}`);
  };
  const text = (key: string): string => (typeof c[key] === 'string' && (c[key] as string).trim() ? (c[key] as string) : fail(`"${key}" must be text`));
  const patterns = (key: string): RegExp[] =>
    Array.isArray(c[key]) && (c[key] as unknown[]).length > 0
      ? (c[key] as unknown[]).map((p, i) => {
          try {
            return new RegExp(typeof p === 'string' ? p : fail(`"${key}[${i}]" must be text`), 'i');
          } catch {
            return fail(`"${key}[${i}]" is not a valid pattern`);
          }
        })
      : fail(`"${key}" needs patterns`);
  return {
    stylistLines: patterns('stylistLines'),
    correctionNote: text('correctionNote'),
    fallbackLine: text('fallbackLine'),
    customerLines: patterns('customerLines'),
    techCorrectionNote: text('techCorrectionNote'),
    techFallbackLine: text('techFallbackLine'),
  };
}

export const ROLE_GUARD_CONFIG: RoleGuardConfig = parseRoleGuardConfig(roleJson);

/** A line (or sentence) the stylist would say, not the client: a role swap. */
export const speaksAsStylist = (line: string, config: RoleGuardConfig = ROLE_GUARD_CONFIG): boolean => config.stylistLines.some((re) => re.test(line));

/** The client's reply without its stylist-style sentences (empty when nothing is left). */
export function dropStylistSentences(reply: string, config: RoleGuardConfig = ROLE_GUARD_CONFIG): string {
  return dropSentences(reply, (sentence) => speaksAsStylist(sentence, config));
}

/** Story 076: a line only the customer says (the AI tech ordering for herself in Swap seats). */
export const speaksAsCustomer = (line: string, config: RoleGuardConfig = ROLE_GUARD_CONFIG): boolean => config.customerLines.some((re) => re.test(line));

/** Story 076: the tech's reply without customer-style sentences (empty when nothing is left). */
export function dropCustomerSentences(reply: string, config: RoleGuardConfig = ROLE_GUARD_CONFIG): string {
  return dropSentences(reply, (sentence) => speaksAsCustomer(sentence, config));
}

function dropSentences(reply: string, bad: (sentence: string) => boolean): string {
  const sentences = reply.match(/[^.!?]+[.!?]*/g) ?? [reply];
  return sentences
    .filter((sentence) => !bad(sentence))
    .join('')
    .trim();
}
