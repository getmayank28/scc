/**
 * WhatsApp and FiSense write the same number differently:
 *   - Gupshup / WhatsApp: country code + number, digits only → "919876543210"
 *   - users.phoneNumber:  10 digits, no country code           → "9876543210"
 * Every WhatsApp record is keyed on the WhatsApp form; user lookups use the local form.
 */

/** "+91 98765 43210", "9876543210", "919876543210" → "919876543210". */
export function toWa(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** The 10-digit Indian number users are stored with, or null for a non-Indian number. */
export function toLocal(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return null;
}
