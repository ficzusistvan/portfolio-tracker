import { findBitcoinPosition } from "@/src/domain/bitcoin-boost";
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
      preferredVenues?: Record<string, string>;
    };

    const storage = await getStorage();
    const snapshot = await loadPortfolioSnapshot(storage);
    if (!snapshot.targetsValid) {
      return jsonError(
        snapshot.targetError ??
          targetConflict(snapshot.components) ??
          "Target percents must sum to 100% before rebalancing",
      );
    }

    const depositEur =
      body.depositEur != null
        ? Number(body.depositEur)
        : snapshot.settings.defaultDeposit;
    if (!Number.isFinite(depositEur) || depositEur < 0) {
      return jsonError("Deposit must be a non-negative number.");
    }

    if (body.bitcoinPrice != null) {
      const parsedPrice = Number(body.bitcoinPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        return jsonError("Bitcoin price must be a positive number.");
      }
    }

    const rawAvg =
      body.bitcoinAverage200d != null
        ? Number(body.bitcoinAverage200d)
        : snapshot.settings.bitcoinAverage200d ?? undefined;
    if (body.bitcoinAverage200d != null && (!Number.isFinite(rawAvg) || (rawAvg ?? 0) <= 0)) {
      return jsonError("Bitcoin 200-day average must be a positive number.");
    }

    let bitcoinBoost: BitcoinBoostInput | undefined;
    if (snapshot.settings.bitcoinRule.enabled && rawAvg != null && rawAvg > 0) {
      const positions = aggregateByTicker(
        snapshot.holdings,
        body.preferredVenues,
      );
      const btc = findBitcoinPosition(positions);
      if (btc) {
        bitcoinBoost = {
          bitcoinComponentName: btc.component,
          price:
            body.bitcoinPrice != null
              ? Number(body.bitcoinPrice)
              : btc.priceEur,
          average200d: rawAvg,
          settings: snapshot.settings.bitcoinRule,
        };
      }
    }

    const plan = calculateRebalance(snapshot.holdings, {
      depositEur,
      minOrderEur: snapshot.settings.minOrderEur,
      bitcoinBoost,
      preferredVenues: body.preferredVenues,
      baseCurrency: snapshot.settings.baseCurrency,
    });

    const warnings: string[] = [];
    const staleComponents = snapshot.prices
      .filter((quote) => quote.status === "stale")
      .map((quote) => quote.component)
      .sort((a, b) => a.localeCompare(b));
    if (staleComponents.length > 0) {
      warnings.push(
        `Using stale price(s) for: ${staleComponents.join(", ")}. Refresh prices on the Dashboard for up-to-date figures.`,
      );
    }
    if (snapshot.orphanedTransactions.length > 0) {
      warnings.push(
        `Transactions exist for unknown component(s): ${snapshot.orphanedTransactions.join(", ")}. They are not counted in current holdings.`,
      );
    }

    return jsonOk({ plan: { ...plan, warnings } });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Rebalance failed";
    return jsonError(message, 400);
  }
}
