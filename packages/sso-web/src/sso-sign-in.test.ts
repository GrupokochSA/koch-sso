import { describe, expect, it, vi } from "vitest";
import { NAVIGATE_FALLBACK_DENYLIST } from "./navigate-fallback-denylist.js";
import {
	buildSsoSignInUrl,
	isSsoLoginRedirect,
	recoverSsoSession,
	SSO_SIGN_OUT_PATH,
	SSO_START_PATH,
	signInThroughSso,
	signOutOfSso,
} from "./sso-sign-in.js";

const FLAG_KEY = "koch-sso:reload";
const PAGE = "https://app-hml.superkoch.com.br/orders?store=18#topo";
const PROBE = "https://app-hml.superkoch.com.br/api/auth/mode";
const networkError = new TypeError("Failed to fetch");

function memoryStorage(initial: Record<string, string> = {}) {
	const map = new Map(Object.entries(initial));
	return {
		map,
		getItem: (key: string) => map.get(key) ?? null,
		setItem: (key: string, value: string) => void map.set(key, value),
		removeItem: (key: string) => void map.delete(key),
	};
}

function fakeLocation(href = PAGE) {
	return { href, assign: vi.fn<(url: string) => void>() };
}

const redirectProbe = () =>
	vi.fn().mockResolvedValue({ type: "opaqueredirect" } as Response);

describe("buildSsoSignInUrl", () => {
	it("aponta pro start do outpost com a página atual em rd", () => {
		expect(buildSsoSignInUrl(PAGE)).toBe(
			`${SSO_START_PATH}?rd=${encodeURIComponent(PAGE)}`,
		);
	});

	it("start e sign_out ficam fora do fallback do service worker", () => {
		for (const path of [SSO_START_PATH, SSO_SIGN_OUT_PATH]) {
			expect(NAVIGATE_FALLBACK_DENYLIST.some((rule) => rule.test(path))).toBe(
				true,
			);
		}
	});
});

describe("signInThroughSso", () => {
	it("navega pro start do outpost (não recarrega) e marca a tentativa", () => {
		const storage = memoryStorage();
		const location = fakeLocation();

		expect(signInThroughSso({ storage, location })).toBe(true);
		expect(location.assign).toHaveBeenCalledWith(buildSsoSignInUrl(PAGE));
		expect(storage.map.get(FLAG_KEY)).toBe("1");
	});

	it("2ª falha seguida desarma e não navega (sem loop)", () => {
		const storage = memoryStorage({ [FLAG_KEY]: "1" });
		const location = fakeLocation();

		expect(signInThroughSso({ storage, location })).toBe(false);
		expect(location.assign).not.toHaveBeenCalled();
		expect(storage.map.has(FLAG_KEY)).toBe(false);
	});
});

describe("isSsoLoginRedirect", () => {
	it("redirect do forwardAuth é SSO, sem seguir o redirect", async () => {
		const fetchFn = redirectProbe();

		await expect(isSsoLoginRedirect(PROBE, fetchFn)).resolves.toBe(true);
		expect(fetchFn).toHaveBeenCalledWith(
			PROBE,
			expect.objectContaining({ redirect: "manual", cache: "no-store" }),
		);
	});

	it("resposta comum (502 do proxy) não é SSO", async () => {
		const fetchFn = vi.fn().mockResolvedValue({ type: "basic" } as Response);

		await expect(isSsoLoginRedirect(PROBE, fetchFn)).resolves.toBe(false);
	});

	it("rede fora de verdade não é SSO", async () => {
		const fetchFn = vi.fn().mockRejectedValue(networkError);

		await expect(isSsoLoginRedirect(PROBE, fetchFn)).resolves.toBe(false);
	});
});

describe("recoverSsoSession", () => {
	it("erro que não é de rede (401, bug) não sai da página", async () => {
		const location = fakeLocation();
		const fetchFn = redirectProbe();

		await expect(
			recoverSsoSession(new Error("401"), {
				storage: memoryStorage(),
				location,
				probeUrl: PROBE,
				fetchFn,
			}),
		).resolves.toBe(false);
		expect(fetchFn).not.toHaveBeenCalled();
		expect(location.assign).not.toHaveBeenCalled();
	});

	it("sem sonda (app já sabe que é SSO) vai direto ao login", async () => {
		const location = fakeLocation();

		await expect(
			recoverSsoSession(networkError, { storage: memoryStorage(), location }),
		).resolves.toBe(true);
		expect(location.assign).toHaveBeenCalledWith(buildSsoSignInUrl(PAGE));
	});

	it("com sonda, só vai ao login se a API redireciona", async () => {
		const location = fakeLocation();

		await expect(
			recoverSsoSession(networkError, {
				storage: memoryStorage(),
				location,
				probeUrl: PROBE,
				fetchFn: redirectProbe(),
			}),
		).resolves.toBe(true);
		expect(location.assign).toHaveBeenCalledOnce();
	});

	it("com sonda, servidor fora (sem outpost) fica na página", async () => {
		const location = fakeLocation();

		await expect(
			recoverSsoSession(networkError, {
				storage: memoryStorage(),
				location,
				probeUrl: PROBE,
				fetchFn: vi.fn().mockRejectedValue(networkError),
			}),
		).resolves.toBe(false);
		expect(location.assign).not.toHaveBeenCalled();
	});
});

describe("signOutOfSso", () => {
	it("navega pro sign_out do outpost", () => {
		const location = fakeLocation();

		signOutOfSso(location);

		expect(location.assign).toHaveBeenCalledWith(SSO_SIGN_OUT_PATH);
	});
});
