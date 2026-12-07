// @vitest-environment jsdom
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SSO_SIGN_OUT_PATH } from "../sso-sign-in.js";
import type { AuthAdapter } from "./auth.types.js";
import { AuthProvider, useAuth } from "./auth-provider.js";

interface User {
	username: string;
}

const ALICE: User = { username: "alice" };
const networkError = new TypeError("Failed to fetch");

let assign: ReturnType<typeof vi.fn>;

beforeEach(() => {
	sessionStorage.clear();
	assign = vi.fn();
	vi.stubGlobal("location", { href: "https://app/orders", assign });
});

afterEach(() => {
	vi.unstubAllGlobals();
});

function setup(adapter: AuthAdapter<User>) {
	const wrapper = ({ children }: { children: ReactNode }) =>
		createElement(AuthProvider<User>, { adapter }, children);
	return renderHook(() => useAuth<User>(), { wrapper });
}

describe("AuthProvider: só sso (sem fetchMode)", () => {
	it("carrega o usuário e rearma a tentativa de login", async () => {
		sessionStorage.setItem("koch-sso:reload", "1");
		const { result } = setup({ fetchUser: async () => ALICE });

		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current).toMatchObject({
			mode: "sso",
			modeStatus: "success",
			isAuthenticated: true,
			user: ALICE,
		});
		expect(sessionStorage.getItem("koch-sso:reload")).toBeNull();
	});

	it("sessão do outpost vencida (falha de rede) navega pro login, sem reload", async () => {
		const { result } = setup({ fetchUser: () => Promise.reject(networkError) });

		await waitFor(() => expect(assign).toHaveBeenCalledOnce());
		expect(assign.mock.calls[0]?.[0]).toMatch(
			/^\/outpost\.goauthentik\.io\/start\?rd=/,
		);
		expect(result.current.isLoading).toBe(true);
	});

	it("falha que não é de rede termina sem usuário", async () => {
		const { result } = setup({
			fetchUser: () => Promise.reject(new Error("500")),
		});

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current.isAuthenticated).toBe(false);
		expect(assign).not.toHaveBeenCalled();
	});

	it("logout navega pro sign_out do outpost", async () => {
		const { result } = setup({ fetchUser: async () => ALICE });
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		await act(() => result.current.logout());

		expect(assign).toHaveBeenCalledWith(SSO_SIGN_OUT_PATH);
	});

	it("login próprio não existe no sso", async () => {
		const { result } = setup({ fetchUser: async () => ALICE });
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		await expect(result.current.login("a", "b")).rejects.toThrow();
	});
});

describe("AuthProvider: modo do servidor (fetchMode)", () => {
	it("local sem sessão: termina sem usuário e sem sair da página", async () => {
		const { result } = setup({
			fetchMode: async () => "local",
			fetchUser: () => Promise.reject(networkError),
		});

		// Antes do modo, isLoading já é false (quem segura a tela é modeStatus).
		await waitFor(() => expect(result.current.mode).toBe("local"));
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current).toMatchObject({
			mode: "local",
			isAuthenticated: false,
		});
		expect(assign).not.toHaveBeenCalled();
	});

	it("local: login e logout passam pelo adapter e avisam a troca de sessão", async () => {
		const onLocalSessionChange = vi.fn();
		const logout = vi.fn().mockResolvedValue(undefined);
		const { result } = setup({
			fetchMode: async () => "local",
			fetchUser: () => Promise.reject(new Error("401")),
			login: async () => ALICE,
			logout,
			onLocalSessionChange,
		});
		await waitFor(() => expect(result.current.mode).toBe("local"));
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		await act(() => result.current.login("alice", "x"));
		expect(result.current.user).toEqual(ALICE);

		await act(() => result.current.logout());
		expect(logout).toHaveBeenCalledOnce();
		expect(result.current.user).toBeNull();
		expect(onLocalSessionChange).toHaveBeenCalledTimes(2);
	});

	it("clearSession descarta o usuário sem chamar a API", async () => {
		const logout = vi.fn();
		const { result } = setup({
			fetchMode: async () => "local",
			fetchUser: async () => ALICE,
			logout,
		});
		await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

		act(() => result.current.clearSession());

		expect(result.current.isAuthenticated).toBe(false);
		expect(logout).not.toHaveBeenCalled();
	});

	it("modo falha por rede e a sonda vê o redirect do SSO: navega pro login", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({ type: "opaqueredirect" } as Response),
		);
		const { result } = setup({
			fetchMode: () => Promise.reject(networkError),
			fetchUser: async () => ALICE,
			probeUrl: "https://app/api/auth/mode",
		});

		await waitFor(() => expect(assign).toHaveBeenCalledOnce());
		expect(result.current.isLoading).toBe(true);
	});

	it("modo falha e a sonda não vê redirect (servidor fora): erro, sem navegar", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(networkError));
		const { result } = setup({
			fetchMode: () => Promise.reject(networkError),
			fetchUser: async () => ALICE,
			probeUrl: "https://app/api/auth/mode",
		});

		await waitFor(() => expect(result.current.modeStatus).toBe("error"));
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(assign).not.toHaveBeenCalled();
	});
});

describe("useAuth fora do provider", () => {
	it("falha com mensagem clara", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(() => render(createElement(Probe))).toThrow(/AuthProvider/);
	});
});

function Probe() {
	useAuth<User>();
	return null;
}
