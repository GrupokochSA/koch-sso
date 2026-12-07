import {
	isNetworkFailure,
	type ReloadFlagStorage,
	reloadOnceForSso,
} from "./sso-recovery.js";

/**
 * Caminhos do outpost do authentik, servidos no próprio host do app pelo
 * Traefik. Os dois estão no `NAVIGATE_FALLBACK_DENYLIST`: navegação até eles
 * sempre vai à rede, nunca ao index.html em cache do service worker.
 */
export const SSO_START_PATH = "/outpost.goauthentik.io/start";
export const SSO_SIGN_OUT_PATH = "/outpost.goauthentik.io/sign_out";

/** O pedaço de `window.location` que o pacote usa (injetável nos testes). */
export interface SsoLocation {
	readonly href: string;
	assign(url: string): void;
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** `rd` é a página de volta depois do login; o outpost só aceita o mesmo host. */
export function buildSsoSignInUrl(currentHref: string): string {
	return `${SSO_START_PATH}?rd=${encodeURIComponent(currentHref)}`;
}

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
export function signInThroughSso(options?: {
	storage?: ReloadFlagStorage;
	location?: SsoLocation;
}): boolean {
	const location = options?.location ?? window.location;
	return reloadOnceForSso(options?.storage ?? window.sessionStorage, () =>
		location.assign(buildSsoSignInUrl(location.href)),
	);
}

/**
 * `true` se a URL responde com redirect — o 302 do forwardAuth sem sessão do
 * outpost. `redirect: "manual"` vê o redirect sem segui-lo até o authentik
 * (onde o CORS derrubaria o fetch). Erro de rede ou resposta comum: `false`.
 */
export async function isSsoLoginRedirect(
	probeUrl: string,
	fetchFn: FetchFn = fetch,
): Promise<boolean> {
	try {
		const response = await fetchFn(probeUrl, {
			redirect: "manual",
			credentials: "include",
			cache: "no-store",
		});
		return response.type === "opaqueredirect";
	} catch {
		return false;
	}
}

export interface RecoverSsoSessionOptions {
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
export async function recoverSsoSession(
	error: unknown,
	options: RecoverSsoSessionOptions = {},
): Promise<boolean> {
	if (!isNetworkFailure(error)) return false;

	if (
		options.probeUrl !== undefined &&
		!(await isSsoLoginRedirect(options.probeUrl, options.fetchFn))
	) {
		return false;
	}

	return signInThroughSso(options);
}

/** Sair = encerrar a sessão do outpost; o app não guarda sessão própria. */
export function signOutOfSso(location: SsoLocation = window.location): void {
	location.assign(SSO_SIGN_OUT_PATH);
}
