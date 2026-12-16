import { describe, expect, it } from "vitest";
import { canManageAdministrativeTarget } from "../../supabase/functions/_shared/admin-target";
import { isTrustedPushEndpoint } from "../../supabase/functions/_shared/push-endpoint";
import { subscriptionEndIso } from "../../supabase/functions/_shared/plan-detection";

describe("hierarquia administrativa", () => {
  it("impede um administrador de alterar a senha de superadministrador", () => {
    expect(canManageAdministrativeTarget(false, ["user", "super_admin"])).toBe(false);
    expect(canManageAdministrativeTarget(true, ["super_admin"])).toBe(true);
  });
  it("reserva a criação e gestão de administradores ao superadministrador", () => {
    expect(canManageAdministrativeTarget(false, ["admin"])).toBe(false);
    expect(canManageAdministrativeTarget(false, ["user"])).toBe(true);
  });
});

describe("destinos de notificações", () => {
  it("aceita provedores reais de Web Push", () => {
    for (const url of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2.notify.windows.com/a"])
      expect(isTrustedPushEndpoint(url)).toBe(true);
  });
  it("recusa rede privada, sites arbitrários e domínios disfarçados", () => {
    for (const url of ["http://fcm.googleapis.com/a", "https://127.0.0.1/a", "https://169.254.169.254/a", "https://example.com/a", "https://fcm.googleapis.com.evil.test/a", "https://fcm.googleapis.com@evil.test/a", "https://fcm.googleapis.com:8443/a"])
      expect(isTrustedPushEndpoint(url)).toBe(false);
  });
});

describe("período de assinatura Stripe", () => {
  it("lê o período do item na API Basil", () => {
    expect(subscriptionEndIso({ items: { data: [{ current_period_end: 1798761600 }] } })).toBe("2027-01-01T00:00:00.000Z");
  });
  it("não converte campo ausente ou inválido em data", () => {
    expect(subscriptionEndIso({})).toBeNull();
    expect(subscriptionEndIso({ current_period_end: NaN })).toBeNull();
  });
});