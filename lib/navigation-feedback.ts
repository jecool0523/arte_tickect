// Shared DOM helpers for the global navigation button pending feedback.

export const NAV_TRIGGER_ATTR = "data-nav-trigger"
const PENDING_ATTR = "data-nav-pending"

function clearElement(element: HTMLElement) {
  element.removeAttribute(PENDING_ATTR)
  element.style.removeProperty("--nav-ripple-width")
  if (element.dataset.navOwnBusy === "true") {
    element.removeAttribute("aria-busy")
    delete element.dataset.navOwnBusy
  }
}

export function clearNavigationFeedback() {
  if (typeof document === "undefined") return
  document.querySelectorAll<HTMLElement>(`[${PENDING_ATTR}]`).forEach(clearElement)
}

export function markNavigationPending(element: HTMLElement) {
  if (typeof document !== "undefined" && !element.hasAttribute(PENDING_ATTR)) {
    // Match the label box so the ripple takes the text's place without resizing the button.
    let width = element.clientWidth * 0.5
    try {
      const range = document.createRange()
      range.selectNodeContents(element)
      const rect = range.getBoundingClientRect()
      if (rect.width > 0) width = rect.width
    } catch {
      // Fall back to half the button width when selection isn't available.
    }
    const maxWidth = Math.max(16, element.clientWidth - 16)
    element.style.setProperty("--nav-ripple-width", `${Math.round(Math.max(16, Math.min(width, maxWidth)))}px`)
  }
  element.setAttribute(PENDING_ATTR, "")
  if (!element.hasAttribute("aria-busy")) {
    element.setAttribute("aria-busy", "true")
    element.dataset.navOwnBusy = "true"
  }
}
