/**
 * `sso` = login do authentik via forwardAuth; `local` = tela de login do
 * próprio app (ambiente sem authentik na frente).
 */
export type AuthMode = "sso" | "local";

/**
 * O que o app informa ao provider: as chamadas à própria API. O provider não
 * conhece axios, fetch nem React Query; só decide o fluxo.
 *
 * Defina o adapter fora do componente (constante de módulo): ele é lido uma
 * vez na montagem.
 */
export interface AuthAdapter<TUser> {
	/** "Quem sou eu" (ex.: GET /api/auth/me). Rejeita sem sessão. */
	fetchUser(): Promise<TUser>;
	/**
	 * Modo do servidor (ex.: GET /api/auth/mode), para um build que serve
	 * ambiente com e sem authentik. Omitido = sempre `sso`.
	 */
	fetchMode?(): Promise<AuthMode>;
	/**
	 * Com `fetchMode`: URL da API atrás do forwardAuth usada como sonda quando
	 * o próprio modo falha por rede (ver `recoverSsoSession`). Sem ela, falha
	 * de rede no modo vira "servidor indisponível".
	 */
	probeUrl?: string;
	/** Só no modo `local`. */
	login?(username: string, password: string): Promise<TUser>;
	/** Só no modo `local`: encerra a sessão própria na API. */
	logout?(): Promise<void>;
	/** Sessão local começou ou terminou (ex.: rearmar aviso de expiração). */
	onLocalSessionChange?(): void;
}

export type AuthModeStatus = "pending" | "error" | "success";

export interface AuthContextValue<TUser> {
	/** `undefined` enquanto o modo não respondeu. */
	mode: AuthMode | undefined;
	modeStatus: AuthModeStatus;
	isAuthenticated: boolean;
	user: TUser | null;
	/** Validando a sessão (ou saindo pro login do SSO). */
	isLoading: boolean;
	/** Só no modo local: no sso o login é do authentik. */
	login: (username: string, password: string) => Promise<void>;
	/** Sso: navega pro sign_out do outpost. Local: chama `adapter.logout`. */
	logout: () => Promise<void>;
	/** Descarta a sessão local sem chamar a API — o token já não vale mais. */
	clearSession: () => void;
}
