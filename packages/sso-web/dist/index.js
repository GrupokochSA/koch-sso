import { a as recoverSsoSession, c as clearSsoReloadFlag, i as isSsoLoginRedirect, l as isNetworkFailure, n as SSO_START_PATH, o as signInThroughSso, r as buildSsoSignInUrl, s as signOutOfSso, t as SSO_SIGN_OUT_PATH, u as reloadOnceForSso } from "./sso-sign-in-DphxDZHR.js";
//#region src/navigate-fallback-denylist.ts
const NAVIGATE_FALLBACK_DENYLIST = [/^\/outpost\.goauthentik\.io\//, /^\/api\//];
//#endregion
export { NAVIGATE_FALLBACK_DENYLIST, SSO_SIGN_OUT_PATH, SSO_START_PATH, buildSsoSignInUrl, clearSsoReloadFlag, isNetworkFailure, isSsoLoginRedirect, recoverSsoSession, reloadOnceForSso, signInThroughSso, signOutOfSso };
