import type { AuthMode } from "./auth.types.js";

export type AuthGate =
	| "loading"
	| "server-unavailable"
	| "sso-session-unavailable"
	| "router";

interface AuthGateInput {
	modeStatus: "pending" | "error" | "success";
	mode: AuthMode | undefined;
	isUserLoading: boolean;
	isAuthenticated: boolean;
}

/**
 * O que o app renderiza antes do router. No modo local, sem sessão, o router
 * sobe e o guard das rotas manda pro /login. No sso não há /login: quem chega
 * sem sessão é porque a validação falhou, não porque precisa logar.
 */
export function resolveAuthGate({
	modeStatus,
	mode,
	isUserLoading,
	isAuthenticated,
}: AuthGateInput): AuthGate {
	if (modeStatus === "pending" || isUserLoading) {
		return "loading";
	}
	if (modeStatus === "error" || !mode) {
		return "server-unavailable";
	}
	if (mode === "sso" && !isAuthenticated) {
		return "sso-session-unavailable";
	}
	return "router";
}
