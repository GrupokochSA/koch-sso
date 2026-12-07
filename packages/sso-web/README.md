# @koch/sso-web

Preset de frontend para apps atrás do forwardAuth do authentik: denylist do
service worker, login, logout e recuperação de sessão. Sem dependências
de runtime (o axios não é importado: o erro é reconhecido por duck typing).
Extraído do supply-message#134.

## Como adotar

1. **Compose:** a label do forwardAuth é do backend (ver `@koch/authentik-auth`); o frontend servido pelo mesmo host herda a proteção.
2. **Envs:** nenhuma no frontend. `AUTHENTIK_CLIENT_ID`/`AUTHENTIK_ISSUER` e o secret `AUTHENTIK_PROXY_CLIENT_SECRET` ficam só no backend.
3. **Dependência:** `"@koch/sso-web": "github:GrupokochSA/koch-sso#path:/packages/sso-web&v0.2.0"` (pnpm; ver o README da raiz).
4. **Service worker (só se o app tem):** passe `NAVIGATE_FALLBACK_DENYLIST` ao workbox (abaixo).
5. **Chamada de "quem sou eu":** em erro, chame `recoverSsoSession` (abaixo).
6. **Sair:** `signOutOfSso()`.

App React: os passos 5 e 6 já vêm prontos no `AuthProvider` de `@koch/sso-web/react` (abaixo).

## Service worker (VitePWA)

O fallback de navegação do workbox serve `/index.html` para qualquer rota. Atrás do
forwardAuth essa busca leva 302 cross-origin e falha por CORS (`ERR_FAILED` no
`/outpost.goauthentik.io/callback`, com a aba anônima funcionando).

```ts
// vite.config.ts
import { NAVIGATE_FALLBACK_DENYLIST } from "@koch/sso-web";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
	plugins: [
		VitePWA({
			registerType: "autoUpdate",
			workbox: { navigateFallbackDenylist: NAVIGATE_FALLBACK_DENYLIST },
		}),
	],
});
```

A lista barra `/outpost.goauthentik.io/*` e `/api/*`. Se a API do app não vive em
`/api`, acrescente o prefixo dela: `[...NAVIGATE_FALLBACK_DENYLIST, /^\/v1\//]`.

## Recuperação de sessão

Com a sessão do outpost expirada, o `fetch` da API segue o 302, cai no HTML do
`auth-dev` sem CORS e falha como **erro de rede**, não 401. Sem tratamento o app
mostraria o form de login próprio (ou "servidor indisponível") e o SSO nunca
apareceria. Só uma navegação de verdade faz o browser chegar ao login.

```ts
import { clearSsoReloadFlag, recoverSsoSession } from "@koch/sso-web";

async function loadSession() {
	try {
		const me = await api.get("/api/auth/me"); // axios ou fetch
		clearSsoReloadFlag(sessionStorage); // sessão carregou: rearma a tentativa
		return me;
	} catch (error) {
		if (await recoverSsoSession(error)) {
			return new Promise<never>(() => {}); // saindo pro login; não renderize erro
		}
		throw error; // rede fora de verdade, ou 401 de outro motivo
	}
}
```

- `recoverSsoSession(error, options?)`: só age em falha de rede (`isNetworkFailure`)
  e navega até `/outpost.goauthentik.io/start?rd=<página atual>`; o outpost devolve o
  usuário à mesma página depois do login. Devolve `true` quando a página está saindo.
- **Não use `location.reload()`**: num PWA o service worker responde o reload com o
  `index.html` em cache, o request não passa pelo Traefik e a tela fica presa no erro
  até um Ctrl+Shift+R. O start do outpost está no denylist e sempre vai à rede.
  (`reloadOnceForSso` continua exportado por compatibilidade com a 0.1.0.)
- **Uma tentativa por sessão de aba** (marca em `sessionStorage`): se voltou do login
  e falhou de novo, desarma e devolve `false`. Storage bloqueado não navega.
- **Build servindo ambiente com e sem SSO** (ex.: hml com authentik, produção com
  login próprio): passe `probeUrl` com uma URL da API. A sonda (`fetch` com
  `redirect: "manual"`) só segue pro login se a resposta for redirect; servidor fora
  devolve `false` e o app mostra o erro em vez de navegar pra um caminho que só
  existe onde há outpost.

```ts
await recoverSsoSession(error, { probeUrl: `${API_URL}/auth/mode` });
```

- `signInThroughSso()`: só a navegação (com a trava), para quem já decidiu que é SSO.
- `isSsoLoginRedirect(url)`: só a sonda.
- `clearSsoReloadFlag`: chame quando a sessão carregar.
- `SSO_START_PATH` / `SSO_SIGN_OUT_PATH` / `signOutOfSso()`: caminhos do outpost.

## React: `@koch/sso-web/react`

`AuthProvider` + `useAuth` + `resolveAuthGate` prontos: validação da sessão,
recuperação do SSO, logout pelo outpost e, opcionalmente, login próprio para
ambiente sem authentik. `react` é peer dependency (>=18); o pacote raiz continua
sem dependência. O app só informa as chamadas à própria API (`AuthAdapter`); o
provider não conhece axios, fetch nem React Query.

```tsx
// src/contexts/auth.ts
import { type AuthAdapter, useAuth as useKochAuth } from "@koch/sso-web/react";

export const authAdapter: AuthAdapter<AuthUser> = {
	fetchUser: async () => (await api.get("/auth/me")).data.data,
	// Só se o mesmo build serve ambiente com e sem authentik:
	fetchMode: async () => (await api.get("/auth/mode")).data.mode,
	probeUrl: `${API_URL}/auth/mode`,
	login: async (username, password) =>
		(await api.post("/auth/login", { username, password })).data.data,
	logout: async () => void (await api.post("/auth/logout")),
};

export const useAuth = () => useKochAuth<AuthUser>();
```

```tsx
// main.tsx
import { AuthProvider, resolveAuthGate } from "@koch/sso-web/react";

<AuthProvider adapter={authAdapter}>
	<App />
</AuthProvider>;

function App() {
	const auth = useAuth();
	switch (resolveAuthGate({ ...auth, isUserLoading: auth.isLoading })) {
		case "loading": return <Loader />;
		case "server-unavailable": return <ServerUnavailablePage />;
		case "sso-session-unavailable": return <SessionUnavailablePage />;
		case "router": return <RouterProvider context={{ auth }} />;
	}
}
```

- **Só SSO** (sem `fetchMode`): o modo é `sso` desde o início; basta `fetchUser`.
- `useAuth()` devolve `{ mode, modeStatus, user, isAuthenticated, isLoading, login, logout, clearSession }`.
- `logout` no sso navega pro sign_out do outpost; no local chama `adapter.logout`.
- `onLocalSessionChange` (opcional) roda depois de login/logout local.
- O adapter é lido uma vez na montagem: defina-o como constante de módulo.
- As telas (loader, erro) são do app; a lib só diz qual mostrar.

## Desenvolvimento

```bash
pnpm test    # vitest
pnpm build   # tsdown: ESM + CJS + d.ts em dist/
```
