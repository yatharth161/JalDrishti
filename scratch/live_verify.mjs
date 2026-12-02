// Live verification script for Phase 3
// Run with BypassSandbox to access real .env and network
import app from "../server/src/app.js";
import { env } from "../server/src/config/env.js";
import { createServer } from "http";
import { setTimeout as delay } from "timers/promises";

async function main() {
  // Start server on a random available port
  const server = app.listen(0);
  await new Promise((res) => server.once("listening", res));
  const { port } = server.address();
  const base = `http://localhost:${port}`;
  console.log(`[VERIFY] Server started on ${base}`);

  // Helper for fetch with cookie store
  let cookieHeader = "";
  const fetchOpts = (opts = {}) => {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (cookieHeader) headers["Cookie"] = cookieHeader;
    return { ...opts, headers };
  };

  async function doFetch(url, opts) {
    const res = await fetch(url, fetchOpts(opts));
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookieHeader = setCookie.split(",")[0]; // keep first cookie
    const body = await res.text();
    return { status: res.status, body, headers: res.headers };
  }

  // 1. Register user
  const reg = await doFetch(`${base}/api/v1/auth/register`, {
    method: "POST",
    body: JSON.stringify({ name: "Live Test", email: "livetest@example.com", password: "Pass123!" }),
  });
  console.log("Register status", reg.status);

  // 2. Login
  const login = await doFetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    body: JSON.stringify({ email: "livetest@example.com", password: "Pass123!" }),
  });
  console.log("Login status", login.status);

  // 3. /me
  const me = await doFetch(`${base}/api/v1/auth/me`, { method: "GET" });
  console.log("Me status", me.status);

  // 4. Logout
  const logout = await doFetch(`${base}/api/v1/auth/logout`, { method: "POST" });
  console.log("Logout status", logout.status);

  // 5. Attempt admin endpoint as citizen (should be 403/401)
  const adminList = await doFetch(`${base}/api/v1/admin/users`, { method: "GET" });
  console.log("Citizen admin list status", adminList.status);

  // 6. Login as admin (credentials from .env)
  const adminLogin = await doFetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    body: JSON.stringify({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }),
  });
  console.log("Admin login status", adminLogin.status);

  // 7. Admin list users
  const adminList2 = await doFetch(`${base}/api/v1/admin/users`, { method: "GET" });
  console.log("Admin list status", adminList2.status);

  // Cleanup
  server.close();
}

main().catch((e) => {
  console.error("Verification error", e);
  process.exit(1);
});
