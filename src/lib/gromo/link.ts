/**
 * GroMo's links for one click.
 *
 * GroMo gives us a fixed link per card with our partner code in it (`C6E02`,
 * `C6E03`…; the digits vary by link) and lets us append our own variable right
 * after it: 8 characters, letters and digits only. Some links carry the code in
 * several places (HDFC's `LCcode` and `LC2`, Kiwi's `utm_campaign`/`utm_term`/
 * `utm_content`); GroMo wants the variable once, after the last one. The code
 * may sit inside a longer value (BOB's `utm_medium=ERBPGOC6E02`).
 *
 * Our 24-character click id doesn't fit, so each click gets a random 8-character
 * code (`OutboundClick.subCode`, unique; see subCode.ts) that a GroMo report can
 * be matched on. No Node imports here: the admin page previews links with it.
 */

export const SUB_PLACEHOLDER = "{sub}";
export const SUB_CODE_LENGTH = 8;

/** Our GroMo partner code: "C6E" plus the link's two digits. */
const PARTNER_CODE = /C6E\d{2}(?![A-Za-z0-9])/g;

export const isSubCode = (s: string): boolean =>
  new RegExp(`^[A-Z0-9]{${SUB_CODE_LENGTH}}$`).test(s);

export type TemplateResult = { ok: true; template: string; slots: number } | { ok: false; error: string };

/**
 * Turns the link GroMo sent into a template: `{sub}` after the last partner
 * code. A link that already has `{sub}` is kept as the admin wrote it.
 */
export function prepareTemplate(raw: string): TemplateResult {
  const link = raw.trim();
  if (!link) return { ok: false, error: "Paste GroMo's link" };
  if (/\s/.test(link)) return { ok: false, error: "The link has spaces in it" };

  const last = [...link.matchAll(PARTNER_CODE)].pop();
  const template = link.includes(SUB_PLACEHOLDER)
    ? link
    : last
      ? `${link.slice(0, last.index + last[0].length)}${SUB_PLACEHOLDER}${link.slice(last.index + last[0].length)}`
      : link;
  const slots = template.split(SUB_PLACEHOLDER).length - 1;
  if (!slots) {
    return {
      ok: false,
      error: "No GroMo code (C6E followed by two digits) in the link, and no {sub} placeholder",
    };
  }

  let url: URL;
  try {
    url = new URL(fillTemplate(template, "A".repeat(SUB_CODE_LENGTH)));
  } catch {
    return { ok: false, error: "That isn't a valid link" };
  }
  if (url.protocol !== "https:") return { ok: false, error: "The link must start with https://" };
  return { ok: true, template, slots };
}

/** The template with `code` in every `{sub}`. */
export function fillTemplate(template: string, code: string): string {
  return template.split(SUB_PLACEHOLDER).join(code);
}
