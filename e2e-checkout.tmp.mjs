// Reteste do P0: o create-checkout volta 200 e abre o Stripe?
import { chromium } from "playwright";
const BASE = "https://titanloterias.lovable.app";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "pt-BR" });
const p = await ctx.newPage();
const toasts = async () => (await p.locator('[data-sonner-toast]').allInnerTexts().catch(() => [])).map(t => t.replace(/\s+/g, " ").slice(0, 150));
const checkout = [];
p.on("response", async r => {
  if (r.url().includes("create-checkout")) checkout.push({ status: r.status(), body: (await r.text().catch(() => "")).slice(0, 220) });
});

// login
await p.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(2500);
await p.locator('input[type="email"]').fill("teste.e2e.titan@example.com");
await p.locator('input[type="password"]').fill("SenhaForte!2026");
await p.getByRole("button", { name: /entrar/i }).first().click();
await p.waitForTimeout(5000);
console.log("após login:", p.url().replace(BASE, ""));

// planos → compra
await p.goto(BASE + "/planos", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(3000);
await p.getByRole("button", { name: /ESCOLHER PLANO ANUAL/i }).first().click();
for (const t of [2000, 3000, 5000]) {
  await p.waitForTimeout(t === 2000 ? 2000 : 1500);
  const tt = await toasts();
  if (tt.length) { console.log(`toasts @~${t}ms:`, JSON.stringify(tt)); break; }
  if (t === 5000) console.log("sem toasts (bom sinal se redirecionou)");
}
await p.waitForTimeout(6000);
console.log("create-checkout:", JSON.stringify(checkout));
console.log("URL final:", p.url().slice(0, 120));
await p.screenshot({ path: "/home/user/e2e-shots/29-reteste-checkout.png" });
await b.close();
