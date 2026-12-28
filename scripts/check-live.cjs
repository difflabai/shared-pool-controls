"use strict";
// Run with a local copy of the pinned CDN file and Playwright. The page, RPC,
// manifest and injected provider are all fixtures. No network or credentials.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const origin = "http://localhost:4747";
const ui = join(__dirname, "../ui");
const actor = "actor.example.testnet";
const contract = "pool.example.testnet";
const codeHash = "fixture-hash";
const pool = { version: 37, config: { recipes: [{ name: "Book capacity", actor }] } };

function connector(file) {
  const html = readFileSync(join(ui, "live.html"), "utf8");
  const tag = html.match(/<script [^>]*hot-connect\.iife\.js[^>]*>/)?.[0];
  assert(tag, "missing connector script");
  const url = tag.match(/src="([^"]+)"/)?.[1];
  assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/gh\/azbang\/near-connect@[a-f0-9]{40}\/cdn\/hot-connect\.iife\.js$/);
  const body = readFileSync(file);
  const digest = createHash("sha384").update(body).digest("base64");
  assert(tag.includes('integrity="sha384-' + digest + '"'), "connector integrity mismatch");
  return { url, body };
}

async function exercise(browser, asset) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  const page = await ctx.newPage();
  const sent = [], previews = [], errors = [];
  let hash = codeHash, allowed = true, refuse = false;

  page.on("pageerror", e => errors.push(e.message));
  await page.exposeFunction("collectFixture", tx => { sent.push(tx); return refuse; });
  await page.addInitScript(accountId => {
    window.addEventListener("near-selector-ready", () => {
      const accounts = [{ accountId, publicKey: "fixture" }];
      const provider = {
        manifest: {
          id: "synthetic", name: "Offline fixture", website: "https://fixture.invalid",
          icon: "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
          features: { testnet: true, signInWithoutAddKey: true, signAndSendTransaction: true },
        },
        async signIn(options) {
          if (options.network !== "testnet" || options.addFunctionCallKey) throw Error("unexpected sign-in");
          return accounts;
        },
        async getAccounts() { return accounts; },
        async signOut() {},
        async signAndSendTransaction(tx) {
          if (await window.collectFixture(tx)) throw Error("Rejected by fixture");
          return { transaction: { hash: "fixture" } };
        },
      };
      window.dispatchEvent(new CustomEvent("near-wallet-injected", { detail: provider }));
    });
  }, actor);

  await ctx.routeWebSocket("**/*", socket => { errors.push("unexpected WebSocket"); socket.close(); });
  await ctx.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    const headers = { "access-control-allow-origin": "*" };
    if (url.href === asset.url)
      return route.fulfill({ headers, contentType: "application/javascript", body: asset.body });
    if (url.pathname.endsWith("/repository/manifest.json"))
      return route.fulfill({ headers, json: { wallets: [], version: "1.0.0" } });
    if (url.origin === origin && ["/live.html", "/live.js", "/base.css"].includes(url.pathname))
      return route.fulfill({ path: join(ui, url.pathname) });
    if (url.origin === origin && url.pathname === "/rpc") {
      const { method, params } = req.postDataJSON();
      assert.equal(method, "query");
      assert.equal(params.account_id, contract);
      assert.equal(params.finality, "final");
      let result;
      if (params.request_type === "view_account") {
        result = { code_hash: hash };
      } else {
        assert.equal(params.request_type, "call_function");
        assert(["get_pool", "preview"].includes(params.method_name));
        const preview = params.method_name === "preview";
        if (preview) previews.push(JSON.parse(Buffer.from(params.args_base64, "base64")));
        const value = preview ? { allowed, reason: "Fixture" } : pool;
        result = { result: Array.from(Buffer.from(JSON.stringify(value))) };
      }
      return route.fulfill({ json: { jsonrpc: "2.0", id: "pool", result } });
    }
    errors.push(req.url());
    return route.abort();
  });

  async function click(selector) {
    await page.locator(selector).click();
    await page.waitForFunction(() => !busy);
  }

  await page.goto(origin + "/live.html");
  await page.locator("#rpc").fill(origin + "/rpc");
  await page.locator("#hash").fill(codeHash);
  await page.locator("#contract").fill(contract);
  await click("#read");
  assert.deepEqual(JSON.parse(await page.textContent("#state")), pool);
  await page.locator("#connect").click();
  await click('.connect-item[data-type="synthetic"]');
  assert.equal(await page.textContent("#identity"), actor);
  await page.locator("#units").fill("3");
  await click("#preview");
  assert.equal(previews.at(-1).actor, actor);
  await click("#submit");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].actions[0].params.args.request, previews.at(-1).request);
  assert.equal(previews.at(-1).request.units, 3);
  assert.equal(previews.at(-1).request.version, pool.version);

  await page.locator("#id").fill("42");
  for (const method of ["dispatch", "cancel", "reconcile"]) {
    await click('[data-method="' + method + '"]');
    assert.deepEqual(sent.at(-1).actions[0].params.args, { id: 42 });
  }
  assert.deepEqual(sent.map(tx => tx.actions[0].params.methodName), ["submit", "dispatch", "cancel", "reconcile"]);
  for (const tx of sent) {
    assert.equal(tx.receiverId, contract);
    assert.equal(tx.actions.length, 1);
    assert.equal(tx.actions[0].type, "FunctionCall");
    assert.equal(tx.actions[0].params.deposit, "0");
    assert.equal(tx.actions[0].params.gas, "150000000000000");
  }

  hash = "other";
  await click("#submit");
  assert.equal(await page.textContent("#status"), "Code hash mismatch");
  hash = codeHash;
  await page.locator("#hash").fill("");
  await click('[data-method="dispatch"]');
  assert.match(await page.textContent("#status"), /expected code hash/);
  await page.locator("#hash").fill(codeHash);
  allowed = false;
  await click("#submit");
  assert.match(await page.textContent("#status"), /Rejected by current policy/);
  assert.equal(sent.length, 4);

  allowed = true;
  refuse = true;
  await click("#submit");
  assert.match(await page.textContent("#status"), /Rejected by fixture/);
  assert.equal(sent.length, 5);
  assert.deepEqual(errors, []);
}

async function main() {
  const [file, engine = "chromium"] = process.argv.slice(2);
  assert(file && ["chromium", "webkit"].includes(engine), "check-live.cjs <connector.js> [chromium|webkit]");
  const asset = connector(file);
  const browser = await require("playwright")[engine].launch({ executablePath: process.env.BROWSER_BIN });
  try {
    await exercise(browser, asset);
    console.log(engine, browser.version(), "passed offline connector checks. No signatures produced.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
