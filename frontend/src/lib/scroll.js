/** Offset of the fixed site header, so anchored targets are not hidden under it. */
export const HEADER_OFFSET = 84;

/**
 * Smooth-scroll to the first of the given anchor ids that exists on the page.
 * Sections can be hidden or reordered in the admin panel, so callers pass a
 * fallback chain (e.g. the contact section, then the footer).
 * @param {...string} ids
 * @returns {boolean} true if one of the targets was found
 */
export function scrollToAnchor(...ids) {
  if (typeof document === 'undefined') return false;

  for (const id of ids) {
    if (!id) continue;
    const el = document.getElementById(id);
    if (!el) continue;
    const y = el.getBoundingClientRect().top + window.pageYOffset - HEADER_OFFSET;
    window.scrollTo({ top: y, behavior: 'smooth' });
    return true;
  }
  return false;
}

/** Anchor chain for "Kontakt" targets: the contact section, else the footer. */
export const CONTACT_ANCHORS = ['kontakt', 'footer'];
