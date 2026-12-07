//#region src/navigate-fallback-denylist.d.ts
declare const NAVIGATE_FALLBACK_DENYLIST: RegExp[];
//#endregion
//#region src/sso-recovery.d.ts
interface ReloadFlagStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
/**
 * Falha de rede, de axios ou de `fetch`. Timeout e cancelamento ficam de fora:
 * têm outra causa e outro remédio.
 *
 * O erro do axios é reconhecido por `isAxiosError`/`code`, sem importar o
 * axios: duas cópias dele no bundle quebrariam um `instanceof`, e app com
 * fetch puro nem o tem instalado.
 */
declare function isNetworkFailure(error: unknown): boolean;
/**
 * Recarrega uma única vez por sessão de aba. Se a página acabou de recarregar
 * por isso e falhou de novo, a rede está fora mesmo: desarma e deixa o chamador
 * seguir pro form de login. Storage bloqueado (modo privado, política) não
 * recarrega — sem a marca não há como impedir o loop.
 */
declare function reloadOnceForSso(storage: ReloadFlagStorage, reload: () => void): boolean;
declare function clearSsoReloadFlag(storage: ReloadFlagStorage): void;
//#endregion
//#region src/sso-sign-in.d.ts
/**
 * Caminhos do outpost do authentik, servidos no próprio host do app pelo
 * Traefik. Os dois estão no `NAVIGATE_FALLBACK_DENYLIST`: navegação até eles
 * sempre vai à rede, nunca ao index.html em cache do service worker.
 */
declare const SSO_START_PATH = "/outpost.goauthentik.io/start";
declare const SSO_SIGN_OUT_PATH = "/outpost.goauthentik.io/sign_out";
/** O pedaço de `window.location` que o pacote usa (injetável nos testes). */
interface SsoLocation {
  readonly href: string;
  assign(url: string): void;
}
type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;
/** `rd` é a página de volta depois do login; o outpost só aceita o mesmo host. */
declare function buildSsoSignInUrl(currentHref: string): string;
/**
 * Manda pro login do authentik e volta pra página atual.
 *
 * Não usa `location.reload()`: num PWA o service worker responde o reload com
 * o index.html em cache, o request nunca chega ao Traefik, o forwardAuth não
 * redireciona e a página volta igual — só Ctrl+Shift+R (que ignora o SW)
 * resolvia. O start do outpost está fora do fallback, então vai à rede.
 *
 * Uma tentativa por sessão de aba (mesma marca de `reloadOnceForSso`): se a
 * página voltou do login e falhou de novo, desarma e devolve `false` pro app
 * mostrar o erro em vez de entrar em loop.
 */
declare function signInThroughSso(options?: {
  storage?: ReloadFlagStorage;
  location?: SsoLocation;
}): boolean;
/**
 * `true` se a URL responde com redirect — o 302 do forwardAuth sem sessão do
 * outpost. `redirect: "manual"` vê o redirect sem segui-lo até o authentik
 * (onde o CORS derrubaria o fetch). Erro de rede ou resposta comum: `false`.
 */
declare function isSsoLoginRedirect(probeUrl: string, fetchFn?: FetchFn): Promise<boolean>;
interface RecoverSsoSessionOptions {
  /**
   * Só quando o app não sabe se há SSO na frente (um build servindo ambiente
   * com e sem authentik): uma URL da API que passa pelo forwardAuth. Sem ela,
   * toda falha de rede vai pro login.
   */
  probeUrl?: string;
  storage?: ReloadFlagStorage;
  location?: SsoLocation;
  fetchFn?: FetchFn;
}
/**
 * Trata o erro da chamada de "quem sou eu". Atrás do forwardAuth, sessão
 * vencida chega como falha de rede (302 cross-origin), não 401. `true` = a
 * página está saindo pro login; não renderize erro.
 */
declare function recoverSsoSession(error: unknown, options?: RecoverSsoSessionOptions): Promise<boolean>;
/** Sair = encerrar a sessão do outpost; o app não guarda sessão própria. */
declare function signOutOfSso(location?: SsoLocation): void;
//#endregion
export { NAVIGATE_FALLBACK_DENYLIST, type RecoverSsoSessionOptions, type ReloadFlagStorage, SSO_SIGN_OUT_PATH, SSO_START_PATH, type SsoLocation, buildSsoSignInUrl, clearSsoReloadFlag, isNetworkFailure, isSsoLoginRedirect, recoverSsoSession, reloadOnceForSso, signInThroughSso, signOutOfSso };