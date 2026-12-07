Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const require_sso_sign_in = require("./sso-sign-in-BnnVB9kT.cjs");
let react = require("react");
//#region src/react/auth-gate.ts
/**
* O que o app renderiza antes do router. No modo local, sem sessão, o router
* sobe e o guard das rotas manda pro /login. No sso não há /login: quem chega
* sem sessão é porque a validação falhou, não porque precisa logar.
*/
function resolveAuthGate({ modeStatus, mode, isUserLoading, isAuthenticated }) {
	if (modeStatus === "pending" || isUserLoading) return "loading";
	if (modeStatus === "error" || !mode) return "server-unavailable";
	if (mode === "sso" && !isAuthenticated) return "sso-session-unavailable";
	return "router";
}
//#endregion
//#region src/react/auth-provider.ts
const AuthContext = (0, react.createContext)(null);
AuthContext.displayName = "KochAuthContext";
/**
* Valida a sessão (SSO ou login próprio, conforme o adapter) e expõe o estado
* por `useAuth`. O app tipa o usuário uma vez, num hook próprio:
*
* ```ts
* import { useAuth as useKochAuth } from "@koch/sso-web/react";
* export const useAuth = () => useKochAuth<AuthUser>();
* ```
*/
function AuthProvider({ adapter, children }) {
	const adapterRef = (0, react.useRef)(adapter);
	const hasModeEndpoint = adapter.fetchMode !== void 0;
	const [modeState, setModeState] = (0, react.useState)(() => hasModeEndpoint ? {
		mode: void 0,
		status: "pending",
		error: void 0
	} : {
		mode: "sso",
		status: "success",
		error: void 0
	});
	const [user, setUser] = (0, react.useState)(null);
	const [isUserLoading, setIsUserLoading] = (0, react.useState)(true);
	const [isLeavingForSso, setIsLeavingForSso] = (0, react.useState)(false);
	const mode = modeState.mode;
	(0, react.useEffect)(() => {
		const { fetchMode } = adapterRef.current;
		if (!fetchMode) return;
		let cancelled = false;
		fetchMode().then((resolved) => {
			if (!cancelled) setModeState({
				mode: resolved,
				status: "success",
				error: void 0
			});
		}, (error) => {
			if (!cancelled) setModeState({
				mode: void 0,
				status: "error",
				error
			});
		});
		return () => {
			cancelled = true;
		};
	}, []);
	(0, react.useEffect)(() => {
		if (modeState.status !== "error") return;
		const { probeUrl } = adapterRef.current;
		if (probeUrl === void 0) return;
		let cancelled = false;
		setIsLeavingForSso(true);
		require_sso_sign_in.recoverSsoSession(modeState.error, { probeUrl }).then((isLeaving) => {
			if (!cancelled && !isLeaving) setIsLeavingForSso(false);
		});
		return () => {
			cancelled = true;
		};
	}, [modeState]);
	(0, react.useEffect)(() => {
		if (!mode) return;
		let cancelled = false;
		adapterRef.current.fetchUser().then((loaded) => {
			require_sso_sign_in.clearSsoReloadFlag(window.sessionStorage);
			if (!cancelled) setUser(loaded);
		}).catch(async (error) => {
			if (mode === "sso" && await require_sso_sign_in.recoverSsoSession(error)) {
				if (!cancelled) setIsLeavingForSso(true);
				return;
			}
			if (!cancelled) setUser(null);
		}).finally(() => {
			if (!cancelled) setIsUserLoading(false);
		});
		return () => {
			cancelled = true;
		};
	}, [mode]);
	const clearSession = (0, react.useCallback)(() => setUser(null), []);
	const login = (0, react.useCallback)(async (username, password) => {
		const { login: loginWithApi, onLocalSessionChange } = adapterRef.current;
		if (mode !== "local" || !loginWithApi) throw new Error("Login próprio só existe no modo local");
		const loggedIn = await loginWithApi(username, password);
		onLocalSessionChange?.();
		setUser(loggedIn);
	}, [mode]);
	const logout = (0, react.useCallback)(async () => {
		if (mode !== "local") {
			require_sso_sign_in.signOutOfSso();
			return;
		}
		const { logout: logoutWithApi, onLocalSessionChange } = adapterRef.current;
		try {
			await logoutWithApi?.();
		} finally {
			setUser(null);
			onLocalSessionChange?.();
		}
	}, [mode]);
	const value = (0, react.useMemo)(() => ({
		mode,
		modeStatus: modeState.status,
		isAuthenticated: user !== null,
		user,
		isLoading: isLeavingForSso || !!mode && isUserLoading,
		login,
		logout,
		clearSession
	}), [
		mode,
		modeState.status,
		user,
		isLeavingForSso,
		isUserLoading,
		login,
		logout,
		clearSession
	]);
	return (0, react.createElement)(AuthContext.Provider, { value }, children);
}
/** Estado da sessão. `TUser` é o tipo que o `fetchUser` do adapter devolve. */
function useAuth() {
	const context = (0, react.useContext)(AuthContext);
	if (!context) throw new Error("useAuth precisa estar dentro do AuthProvider");
	return context;
}
//#endregion
exports.AuthProvider = AuthProvider;
exports.resolveAuthGate = resolveAuthGate;
exports.useAuth = useAuth;
