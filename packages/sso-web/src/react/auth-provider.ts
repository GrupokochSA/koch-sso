import {
	createContext,
	createElement,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { clearSsoReloadFlag } from "../sso-recovery.js";
import { recoverSsoSession, signOutOfSso } from "../sso-sign-in.js";
import type {
	AuthAdapter,
	AuthContextValue,
	AuthMode,
	AuthModeStatus,
} from "./auth.types.js";

export interface AuthProviderProps<TUser> {
	adapter: AuthAdapter<TUser>;
	children?: ReactNode;
}

interface ModeState {
	mode: AuthMode | undefined;
	status: AuthModeStatus;
	error: unknown;
}

const AuthContext = createContext<AuthContextValue<unknown> | null>(null);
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
export function AuthProvider<TUser>({
	adapter,
	children,
}: AuthProviderProps<TUser>) {
	// O adapter é configuração: lido uma vez, um objeto novo por render não
	// pode refazer a validação da sessão.
	const adapterRef = useRef(adapter);
	const hasModeEndpoint = adapter.fetchMode !== undefined;

	const [modeState, setModeState] = useState<ModeState>(() =>
		hasModeEndpoint
			? { mode: undefined, status: "pending", error: undefined }
			: { mode: "sso", status: "success", error: undefined },
	);
	const [user, setUser] = useState<TUser | null>(null);
	const [isUserLoading, setIsUserLoading] = useState(true);
	const [isLeavingForSso, setIsLeavingForSso] = useState(false);
	const mode = modeState.mode;

	useEffect(() => {
		const { fetchMode } = adapterRef.current;
		if (!fetchMode) return;
		let cancelled = false;
		fetchMode().then(
			(resolved) => {
				if (!cancelled) {
					setModeState({
						mode: resolved,
						status: "success",
						error: undefined,
					});
				}
			},
			(error: unknown) => {
				if (!cancelled) {
					setModeState({ mode: undefined, status: "error", error });
				}
			},
		);
		return () => {
			cancelled = true;
		};
	}, []);

	// Atrás do SSO o próprio endpoint de modo passa pelo forwardAuth: sem
	// sessão do outpost ele já falha como rede, antes de sabermos o modo. A
	// sonda separa isso do servidor fora (ambiente sem outpost).
	useEffect(() => {
		if (modeState.status !== "error") return;
		const { probeUrl } = adapterRef.current;
		if (probeUrl === undefined) return;
		let cancelled = false;
		setIsLeavingForSso(true);
		recoverSsoSession(modeState.error, { probeUrl }).then((isLeaving) => {
			if (!cancelled && !isLeaving) setIsLeavingForSso(false);
		});
		return () => {
			cancelled = true;
		};
	}, [modeState]);

	useEffect(() => {
		if (!mode) return;
		let cancelled = false;
		adapterRef.current
			.fetchUser()
			.then((loaded) => {
				clearSsoReloadFlag(window.sessionStorage);
				if (!cancelled) setUser(loaded);
			})
			.catch(async (error: unknown) => {
				// Modo conhecido: sem sonda, falha de rede no sso é sessão vencida.
				if (mode === "sso" && (await recoverSsoSession(error))) {
					if (!cancelled) setIsLeavingForSso(true);
					return;
				}
				if (!cancelled) setUser(null);
			})
			.finally(() => {
				if (!cancelled) setIsUserLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [mode]);

	const clearSession = useCallback(() => setUser(null), []);

	const login = useCallback(
		async (username: string, password: string) => {
			const { login: loginWithApi, onLocalSessionChange } = adapterRef.current;
			if (mode !== "local" || !loginWithApi) {
				throw new Error("Login próprio só existe no modo local");
			}
			const loggedIn = await loginWithApi(username, password);
			onLocalSessionChange?.();
			setUser(loggedIn);
		},
		[mode],
	);

	const logout = useCallback(async () => {
		if (mode !== "local") {
			// Sso: o app não guarda sessão própria, sair é encerrar a do outpost.
			signOutOfSso();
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

	const value = useMemo<AuthContextValue<TUser>>(
		() => ({
			mode,
			modeStatus: modeState.status,
			isAuthenticated: user !== null,
			user,
			isLoading: isLeavingForSso || (!!mode && isUserLoading),
			login,
			logout,
			clearSession,
		}),
		[
			mode,
			modeState.status,
			user,
			isLeavingForSso,
			isUserLoading,
			login,
			logout,
			clearSession,
		],
	);

	return createElement(
		AuthContext.Provider,
		{ value: value as AuthContextValue<unknown> },
		children,
	);
}

/** Estado da sessão. `TUser` é o tipo que o `fetchUser` do adapter devolve. */
export function useAuth<TUser>(): AuthContextValue<TUser> {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth precisa estar dentro do AuthProvider");
	}
	return context as AuthContextValue<TUser>;
}
