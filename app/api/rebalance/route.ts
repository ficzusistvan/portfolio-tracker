import { calculateRebalance } from "@/src/domain/rebalance";
import { targetConflict } from "@/src/domain/targets";
import { aggregateByTicker } from "@/src/domain/ticker";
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
      return jsonError(
        targetConflict(snapshot.components) ??
          "Target percents must sum to 100% before rebalancing",
      );
    }

    const depositEur =
      body.depositEur != null
        ? Number(body.depositEur)
        : snapshot.settings.defaultDeposit;

    let bitcoinBoost: BitcoinBoostInput | undefined;
    if (snapshot.settings.bitcoinRule.enabled) {
      const positions = aggregateByTicker(snapshot.holdings);
      const btc =
        positions.find((h) => h.ticker.toLowerCase() === "bitcoin") ??
        positions.find((h) => h.component.toLowerCase() === "bitcoin") ??
        positions.find((h) => h.type === "crypto");
      if (btc && body.bitcoinPrice != null && body.bitcoinAverage200d != null) {
        bitcoinBoost = {
          bitcoinComponentName: btc.component,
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
