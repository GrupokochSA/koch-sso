Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const require_sso_sign_in = require("./sso-sign-in-BnnVB9kT.cjs");
//#region src/navigate-fallback-denylist.ts
const NAVIGATE_FALLBACK_DENYLIST = [/^\/outpost\.goauthentik\.io\//, /^\/api\//];
//#endregion
exports.NAVIGATE_FALLBACK_DENYLIST = NAVIGATE_FALLBACK_DENYLIST;
exports.SSO_SIGN_OUT_PATH = require_sso_sign_in.SSO_SIGN_OUT_PATH;
exports.SSO_START_PATH = require_sso_sign_in.SSO_START_PATH;
exports.buildSsoSignInUrl = require_sso_sign_in.buildSsoSignInUrl;
exports.clearSsoReloadFlag = require_sso_sign_in.clearSsoReloadFlag;
exports.isNetworkFailure = require_sso_sign_in.isNetworkFailure;
exports.isSsoLoginRedirect = require_sso_sign_in.isSsoLoginRedirect;
exports.recoverSsoSession = require_sso_sign_in.recoverSsoSession;
exports.reloadOnceForSso = require_sso_sign_in.reloadOnceForSso;
exports.signInThroughSso = require_sso_sign_in.signInThroughSso;
exports.signOutOfSso = require_sso_sign_in.signOutOfSso;
