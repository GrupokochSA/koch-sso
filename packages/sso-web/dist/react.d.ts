import { ReactNode } from "react";
//#region src/react/auth.types.d.ts
/**
 * `sso` = login do authentik via forwardAuth; `local` = tela de login do
 * próprio app (ambiente sem authentik na frente).
 */
type AuthMode = "sso" | "local";
/**
 * O que o app informa ao provider: as chamadas à própria API. O provider não
 * conhece axios, fetch nem React Query; só decide o fluxo.
 *
 * Defina o adapter fora do componente (constante de módulo): ele é lido uma
 * vez na montagem.
 */
interface AuthAdapter<TUser> {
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
type AuthModeStatus = "pending" | "error" | "success";
interface AuthContextValue<TUser> {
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
//#endregion
//#region src/react/auth-gate.d.ts
type AuthGate = "loading" | "server-unavailable" | "sso-session-unavailable" | "router";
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
declare function resolveAuthGate({ modeStatus, mode, isUserLoading, isAuthenticated }: AuthGateInput): AuthGate;
//#endregion
//#region src/react/auth-provider.d.ts
interface AuthProviderProps<TUser> {
  adapter: AuthAdapter<TUser>;
  children?: ReactNode;
}
/**
 * Valida a sessão (SSO ou login próprio, conforme o adapter) e expõe o estado
 * por `useAuth`. O app tipa o usuário uma vez, num hook próprio:
 *
 * ```ts
 * import { useAuth as useKochAuth } from "@koch/sso-web/react";
 * export const useAuth = () => useKochAuth<AuthUser>();
 * ```
 */
declare function AuthProvider<TUser>({ adapter, children }: AuthProviderProps<TUser>): import("react").FunctionComponentElement<import("react").ProviderProps<AuthContextValue<unknown> | null>>;
/** Estado da sessão. `TUser` é o tipo que o `fetchUser` do adapter devolve. */
declare function useAuth<TUser>(): AuthContextValue<TUser>;
//#endregion
export { type AuthAdapter, type AuthContextValue, type AuthGate, type AuthMode, type AuthModeStatus, AuthProvider, type AuthProviderProps, resolveAuthGate, useAuth };