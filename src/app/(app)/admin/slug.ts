/** Lowercase, dash-separated slug for admin-created giftors/portals. */
export const generateSlug = (name: string) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-") // spaces → dash
    .replace(/[^\w-]+/g, ""); // remove special chars
};
