// Registers /sw.js so the site can be installed as an app (PWA).
// Skipped in development and inside the Lovable editor preview (an iframe or a
// preview domain), so the editor never serves stale cached code.
export function registerServiceWorker() {
  if (!import.meta.env.PROD) return;
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const inIframe = window.self !== window.top;
  const isPreview = /preview|lovableproject\.com/.test(window.location.hostname);
  if (inIframe || isPreview) return;

  const register = () =>
    navigator.serviceWorker
      .register("/sw.js")
      .catch((e) => console.warn("SW registration failed", e));
  // Wait for the page to finish loading so the worker doesn't compete with it.
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
