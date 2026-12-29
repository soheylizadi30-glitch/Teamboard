import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Client = typeof import("./client");

/**
 * A fake API: accepts only `validToken`, and POST /api/auth/refresh issues a
 * new one after a short delay (so concurrent requests really overlap).
 */
function fakeApi({ refreshWorks = true } = {}) {
  const state = { validToken: "fresh-token", refreshCalls: 0 };

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/auth/refresh") {
      state.refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return refreshWorks
        ? json(200, { user: { id: "u1" }, accessToken: state.validToken })
        : json(401, { statusCode: 401, message: "Refresh token reuse detected" });
    }
    if (url === "/api/auth/login") {
      return json(401, { statusCode: 401, message: "Invalid email or password" });
    }
    if (url === "/api/empty") {
      return new Response(null, { status: 204 });
    }
    if (url === "/api/invalid") {
      return json(400, {
        statusCode: 400,
        message: ["email must be an email", "password is too short"],
      });
    }

    const auth = new Headers(init?.headers).get("Authorization");
    return auth === `Bearer ${state.validToken}`
      ? json(200, { ok: true, url })
      : json(401, { statusCode: 401, message: "Invalid or expired access token" });
  });

  return { state, fetchMock };
}

describe("apiFetch", () => {
  let client: Client;

  beforeEach(async () => {
    // Fresh module state (token, in-flight refresh) for every test.
    vi.resetModules();
    client = await import("./client");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the access token as a Bearer header", async () => {
    const { fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);
    client.setAccessToken("fresh-token");

    await expect(client.apiFetch("/workspaces")).resolves.toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("on a 401, refreshes once and retries with the new token", async () => {
    const { state, fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);
    client.setAccessToken("expired-token");

    await expect(client.apiFetch("/workspaces")).resolves.toMatchObject({ ok: true });
    expect(state.refreshCalls).toBe(1);
    expect(client.getAccessToken()).toBe("fresh-token");
  });

  it("shares one refresh between concurrent 401s (single-flight)", async () => {
    const { state, fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);
    client.setAccessToken("expired-token");

    const results = await Promise.all(
      ["/a", "/b", "/c", "/d", "/e"].map((path) => client.apiFetch(path)),
    );

    // One refresh: four more would replay a used refresh token and the API
    // would revoke the whole session.
    expect(state.refreshCalls).toBe(1);
    expect(results).toHaveLength(5);
    for (const result of results) {
      expect(result).toMatchObject({ ok: true });
    }
  });

  it("when the refresh fails, reports the expired session and does not loop", async () => {
    const { state, fetchMock } = fakeApi({ refreshWorks: false });
    vi.stubGlobal("fetch", fetchMock);
    const onExpired = vi.fn();
    client.setSessionExpiredHandler(onExpired);
    client.setAccessToken("expired-token");

    await expect(client.apiFetch("/workspaces")).rejects.toMatchObject({ status: 401 });
    expect(state.refreshCalls).toBe(1);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(client.getAccessToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2); // the request + one refresh, no retry
  });

  it("does not refresh on a 401 from an auth route (wrong password)", async () => {
    const { state, fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);

    const error = await client
      .apiFetch("/auth/login", { method: "POST", body: {} })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(client.ApiError);
    expect((error as InstanceType<Client["ApiError"]>).message).toBe(
      "Invalid email or password",
    );
    expect(state.refreshCalls).toBe(0);
  });

  it("keeps every validation message", async () => {
    const { fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.apiFetch("/invalid")).rejects.toMatchObject({
      status: 400,
      messages: ["email must be an email", "password is too short"],
    });
  });

  it("returns undefined for 204 No Content", async () => {
    const { fetchMock } = fakeApi();
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.apiFetch("/empty")).resolves.toBeUndefined();
  });
});
