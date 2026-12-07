//#region src/sso-recovery.ts
/**
* Atrás do forwardAuth do authentik, uma chamada à API sem sessão do outpost
* leva 302 cross-origin (auth-dev), não 401. O fetch segue o redirect, bate em
* HTML sem CORS e falha como erro de rede — e o app mostraria o form de login
* próprio, sem o SSO nunca ter chance de aparecer. Só uma navegação de verdade
* (reload) faz o browser seguir o 302 até o login do authentik.
*/
const RELOAD_FLAG_KEY = "koch-sso:reload";
const FETCH_NETWORK_MESSAGE = /failed to fetch|networkerror when attempting to fetch|load failed|network request failed/i;
/**
* Falha de rede, de axios ou de `fetch`. Timeout e cancelamento ficam de fora:
* têm outra causa e outro remédio.
*
* O erro do axios é reconhecido por `isAxiosError`/`code`, sem importar o
* axios: duas cópias dele no bundle quebrariam um `instanceof`, e app com
* fetch puro nem o tem instalado.
*/
function isNetworkFailure(error) {
	if (typeof error !== "object" || error === null) return false;
	if (error instanceof TypeError) return FETCH_NETWORK_MESSAGE.test(error.message);
	const candidate = error;
	return candidate.isAxiosError === true && candidate.response === void 0 && candidate.code === "ERR_NETWORK";
}
/**
* Recarrega uma única vez por sessão de aba. Se a página acabou de recarregar
* por isso e falhou de novo, a rede está fora mesmo: desarma e deixa o chamador
* seguir pro form de login. Storage bloqueado (modo privado, política) não
* recarrega — sem a marca não há como impedir o loop.
*/
function reloadOnceForSso(storage, reload) {
	try {
		if (storage.getItem(RELOAD_FLAG_KEY) === "1") {
			storage.removeItem(RELOAD_FLAG_KEY);
			return false;
		}
		storage.setItem(RELOAD_FLAG_KEY, "1");
	} catch {
		return false;
	}
	reload();
	return true;
}
function clearSsoReloadFlag(storage) {
	try {
		storage.removeItem(RELOAD_FLAG_KEY);
	} catch {}
}
//#endregion
//#region src/sso-sign-in.ts
/**
* Caminhos do outpost do authentik, servidos no próprio host do app pelo
* Traefik. Os dois estão no `NAVIGATE_FALLBACK_DENYLIST`: navegação até eles
* sempre vai à rede, nunca ao index.html em cache do service worker.
*/
const SSO_START_PATH = "/outpost.goauthentik.io/start";
const SSO_SIGN_OUT_PATH = "/outpost.goauthentik.io/sign_out";
/** `rd` é a página de volta depois do login; o outpost só aceita o mesmo host. */
function buildSsoSignInUrl(currentHref) {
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
function signInThroughSso(options) {
	const location = options?.location ?? window.location;
	return reloadOnceForSso(options?.storage ?? window.sessionStorage, () => location.assign(buildSsoSignInUrl(location.href)));
}
/**
* `true` se a URL responde com redirect — o 302 do forwardAuth sem sessão do
* outpost. `redirect: "manual"` vê o redirect sem segui-lo até o authentik
* (onde o CORS derrubaria o fetch). Erro de rede ou resposta comum: `false`.
*/
async function isSsoLoginRedirect(probeUrl, fetchFn = fetch) {
	try {
		return (await fetchFn(probeUrl, {
			redirect: "manual",
			credentials: "include",
			cache: "no-store"
		})).type === "opaqueredirect";
	} catch {
		return false;
	}
}
/**
* Trata o erro da chamada de "quem sou eu". Atrás do forwardAuth, sessão
* vencida chega como falha de rede (302 cross-origin), não 401. `true` = a
* página está saindo pro login; não renderize erro.
*/
async function recoverSsoSession(error, options = {}) {
	if (!isNetworkFailure(error)) return false;
	if (options.probeUrl !== void 0 && !await isSsoLoginRedirect(options.probeUrl, options.fetchFn)) return false;
	return signInThroughSso(options);
}
/** Sair = encerrar a sessão do outpost; o app não guarda sessão própria. */
function signOutOfSso(location = window.location) {
	location.assign(SSO_SIGN_OUT_PATH);
}
//#endregion
Object.defineProperty(exports, "SSO_SIGN_OUT_PATH", {
	enumerable: true,
	get: function() {
		return SSO_SIGN_OUT_PATH;
	}
});
Object.defineProperty(exports, "SSO_START_PATH", {
	enumerable: true,
	get: function() {
		return SSO_START_PATH;
	}
});
Object.defineProperty(exports, "buildSsoSignInUrl", {
	enumerable: true,
	get: function() {
		return buildSsoSignInUrl;
	}
});
Object.defineProperty(exports, "clearSsoReloadFlag", {
	enumerable: true,
	get: function() {
		return clearSsoReloadFlag;
	}
});
Object.defineProperty(exports, "isNetworkFailure", {
	enumerable: true,
	get: function() {
		return isNetworkFailure;
	}
});
Object.defineProperty(exports, "isSsoLoginRedirect", {
	enumerable: true,
	get: function() {
		return isSsoLoginRedirect;
	}
});
Object.defineProperty(exports, "recoverSsoSession", {
	enumerable: true,
	get: function() {
		return recoverSsoSession;
	}
});
Object.defineProperty(exports, "reloadOnceForSso", {
	enumerable: true,
	get: function() {
		return reloadOnceForSso;
	}
});
Object.defineProperty(exports, "signInThroughSso", {
	enumerable: true,
	get: function() {
		return signInThroughSso;
	}
});
Object.defineProperty(exports, "signOutOfSso", {
	enumerable: true,
	get: function() {
		return signOutOfSso;
	}
});
