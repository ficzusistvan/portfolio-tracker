import { calculateRebalance } from "@/src/domain/rebalance";
import type { BitcoinBoostInput } from "@/src/domain/types";
import { loadPortfolioSnapshot } from "@/src/server/portfolio";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";


export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      depositEur?: number;
      bitcoinPrice?: number;
      bitcoinAverage200d?: number;
    };

    const storage = await getStorage();
    const snapshot = await loadPortfolioSnapshot(storage);
    if (!snapshot.targetsValid) {
      return jsonError("Target percents must sum to 100% before rebalancing");
    }

    const depositEur =
      body.depositEur != null
        ? Number(body.depositEur)
        : snapshot.settings.defaultDeposit;

    let bitcoinBoost: BitcoinBoostInput | undefined;
    if (snapshot.settings.bitcoinRule.enabled) {
      const btc = snapshot.holdings.find(
        (h) => h.component.toLowerCase() === "bitcoin" || h.type === "crypto",
      );
      const bitcoinComponent =
        snapshot.components.find((c) => c.name === "Bitcoin") ??
        snapshot.components.find((c) => c.type === "crypto");
      if (
        bitcoinComponent &&
        body.bitcoinPrice != null &&
        body.bitcoinAverage200d != null
      ) {
        bitcoinBoost = {
          bitcoinComponentName: bitcoinComponent.name,
          price: Number(body.bitcoinPrice),
          average200d: Number(body.bitcoinAverage200d),
          settings: snapshot.settings.bitcoinRule,
        };
      } else if (btc && body.bitcoinAverage200d != null) {
        bitcoinBoost = {
          bitcoinComponentName: btc.component,
          price: btc.priceEur,
          average200d: Number(body.bitcoinAverage200d),
          settings: snapshot.settings.bitcoinRule,
        };
      }
    }

    const plan = calculateRebalance(snapshot.holdings, {
      depositEur,
      minOrderEur: snapshot.settings.minOrderEur,
      bitcoinBoost,
    });

    return jsonOk({ plan });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Rebalance failed";
    return jsonError(message, 400);
  }
}
