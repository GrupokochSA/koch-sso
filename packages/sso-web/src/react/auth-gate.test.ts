import { describe, expect, it } from "vitest";
import { resolveAuthGate } from "./auth-gate.js";

describe("resolveAuthGate", () => {
	it("espera o modo antes de decidir qualquer coisa", () => {
		expect(
			resolveAuthGate({
				modeStatus: "pending",
				mode: undefined,
				isUserLoading: false,
				isAuthenticated: false,
			}),
		).toBe("loading");
	});

	it("espera o /auth/me depois do modo", () => {
		expect(
			resolveAuthGate({
				modeStatus: "success",
				mode: "local",
				isUserLoading: true,
				isAuthenticated: false,
			}),
		).toBe("loading");
	});

	it("sem saber o modo não há fluxo de login pra mostrar", () => {
		expect(
			resolveAuthGate({
				modeStatus: "error",
				mode: undefined,
				isUserLoading: false,
				isAuthenticated: false,
			}),
		).toBe("server-unavailable");
	});

	it("sso sem sessão validada não tem tela de login própria", () => {
		expect(
			resolveAuthGate({
				modeStatus: "success",
				mode: "sso",
				isUserLoading: false,
				isAuthenticated: false,
			}),
		).toBe("sso-session-unavailable");
	});

	it("local sem sessão entra no router (que manda pro /login)", () => {
		expect(
			resolveAuthGate({
				modeStatus: "success",
				mode: "local",
				isUserLoading: false,
				isAuthenticated: false,
			}),
		).toBe("router");
	});

	it.each(["sso", "local"] as const)(
		"%s autenticado entra no router",
		(mode) => {
			expect(
				resolveAuthGate({
					modeStatus: "success",
					mode,
					isUserLoading: false,
					isAuthenticated: true,
				}),
			).toBe("router");
		},
	);
});
