// getTenantBlock: una transferencia informada pendiente evita el corte por
// vencimiento, pero no pisa una suspension explicita.
jest.mock("../../prisma", () => ({ __esModule: true, default: {} }));

import { getTenantBlock } from "../tenant";

const past = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

describe("getTenantBlock con transferencia pendiente", () => {
  it("bloquea un periodo pago vencido sin transferencia pendiente", () => {
    expect(getTenantBlock({ isActive: true, subscriptionStatus: "ACTIVE", trialEndsAt: null, paidUntil: past })?.code).toBe(
      "SUBSCRIPTION_EXPIRED"
    );
  });

  it("no bloquea un periodo pago vencido si informó una transferencia", () => {
    expect(
      getTenantBlock({ isActive: true, subscriptionStatus: "ACTIVE", trialEndsAt: null, paidUntil: past, pendingTransferAt: new Date() })
    ).toBeNull();
  });

  it("no bloquea una prueba vencida si informó una transferencia", () => {
    expect(
      getTenantBlock({ isActive: true, subscriptionStatus: "TRIAL", trialEndsAt: past, paidUntil: null, pendingTransferAt: new Date() })
    ).toBeNull();
  });

  it("respeta una suspension explicita aunque haya transferencia pendiente", () => {
    expect(
      getTenantBlock({ isActive: true, subscriptionStatus: "SUSPENDED", trialEndsAt: null, paidUntil: null, pendingTransferAt: new Date() })?.code
    ).toBe("TENANT_SUSPENDED");
  });

  it("vuelve a bloquear si la transferencia lleva mas del tope sin confirmarse", () => {
    const old = new Date(Date.now() - 16 * 24 * 60 * 60 * 1000);
    expect(
      getTenantBlock({ isActive: true, subscriptionStatus: "ACTIVE", trialEndsAt: null, paidUntil: past, pendingTransferAt: old })?.code
    ).toBe("SUBSCRIPTION_EXPIRED");
  });
});
