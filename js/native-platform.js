/**
 * Capacitor (Android app) detection. On the web every helper is a no-op passthrough.
 */

/** The packaged app has no backend of its own; `/api/*` lives on the production deployment. */
export const PRODUCTION_ORIGIN = 'https://cametric.vercel.app'

export function isNativeApp(cap = globalThis.Capacitor) {
  return cap?.isNativePlatform?.() === true
}

/** Same-origin path on the web, absolute production URL inside the native app. */
export function apiUrl(path, cap = globalThis.Capacitor) {
  return isNativeApp(cap) ? `${PRODUCTION_ORIGIN}${path}` : path
}

/** Native plugin proxy injected by the Capacitor bridge, or null on the web. */
export function nativePlugin(name, cap = globalThis.Capacitor) {
  return (isNativeApp(cap) && cap.Plugins?.[name]) || null
}
