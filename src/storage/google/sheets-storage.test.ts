import { describe, expect, it } from "vitest";
import { targetsSumTo100 } from "@/src/domain/targets";
import { EXAMPLE_COMPONENTS, HEADERS, SHEET_NAMES, SPREADSHEET_NAME } from "../schema";
import { FakeSheetsBackend } from "./fake-backend";
import { isRetryableGoogleError, withRetry } from "./retry";
import { GoogleSheetsStorage } from "./sheets-storage";
import { StorageWriteError, WriteQueue } from "./write-queue";

describe("withRetry", () => {
  it("retries retryable errors then succeeds", async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw Object.assign(new Error("rate"), { code: 429 });
        }
        return "ok";
      },
      { sleep: async () => undefined, baseDelayMs: 1 },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("does not retry non-retryable errors", async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts += 1;
          throw Object.assign(new Error("bad request"), { code: 400 });
        },
        { sleep: async () => undefined },
      ),
    ).rejects.toThrow(/bad request/);
    expect(attempts).toBe(1);
  });

  it("detects rate limit reasons", () => {
    expect(
      isRetryableGoogleError({
        errors: [{ reason: "rateLimitExceeded" }],
      }),
    ).toBe(true);
  });
});

const fastRetry = { sleep: async () => undefined, baseDelayMs: 1 };

describe("WriteQueue", () => {
  it("queues failed writes and flushes later", async () => {
    const queue = new WriteQueue(fastRetry);
    let shouldFail = true;

    await expect(
      queue.run("test write", async () => {
        if (shouldFail) throw Object.assign(new Error("down"), { code: 503 });
      }),
    ).rejects.toBeInstanceOf(StorageWriteError);

    expect(queue.size()).toBe(1);

    shouldFail = false;
    const result = await queue.flush();
    expect(result.flushed).toBe(1);
    expect(result.remaining).toBe(0);
  });
});

describe("GoogleSheetsStorage with FakeSheetsBackend", () => {
  it("creates portfolio-tracker with example seed when missing", async () => {
    const backend = new FakeSheetsBackend();
    const store = new GoogleSheetsStorage({ backend });
    await store.ensureReady();

    expect(await backend.findSpreadsheetByName(SPREADSHEET_NAME)).toBeTruthy();
    const components = await store.listComponents();
    expect(components).toHaveLength(EXAMPLE_COMPONENTS.length);
    expect(targetsSumTo100(components)).toBe(true);

    const settings = await store.getSettings();
    expect(settings.baseCurrency).toBe("EUR");
    expect(settings.defaultDeposit).toBe(500);
  });

  it("does not overwrite existing data on second ensureReady", async () => {
    const backend = new FakeSheetsBackend();
    const store = new GoogleSheetsStorage({ backend });
    await store.ensureReady();

    await store.appendTransaction({
      date: "2024-01-01",
      component: "Bitcoin",
      units: 0.1,
      price: 40000,
      currency: "USD",
      note: "keep me",
    });

    const again = new GoogleSheetsStorage({
      backend,
      spreadsheetId: store.getSpreadsheetId()!,
    });
    await again.ensureReady();
    const txs = await again.listTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0].note).toBe("keep me");
  });

  it("appends a missing group column without dropping existing components", async () => {
    const backend = new FakeSheetsBackend();
    const id = await backend.createSpreadsheet(SPREADSHEET_NAME, [
      "Components",
      "Transactions",
      "Prices",
      "PriceHistory",
      "Settings",
      "RebalanceHistory",
    ]);
    const legacyHeaders = HEADERS.Components.filter((header) => header !== "group");
    await backend.writeSheet(id, "Components", legacyHeaders, [
      {
        name: "Bitcoin",
        type: "crypto",
        ticker: "bitcoin",
        currency: "USD",
        broker: "",
        target_percent: "100",
        fractional: "TRUE",
      },
    ]);

    const store = new GoogleSheetsStorage({ backend, spreadsheetId: id });
    await store.ensureReady();

    const headers = await backend.getHeaders(id, ["Components"]);
    expect(headers.Components).toEqual([...HEADERS.Components]);
    const components = await store.listComponents();
    expect(components).toEqual([
      expect.objectContaining({ name: "Bitcoin", targetPercent: 100, group: "" }),
    ]);
  });

  it("drops a leftover fees column without losing the other transaction fields", async () => {
    const backend = new FakeSheetsBackend();
    const id = await backend.createSpreadsheet(SPREADSHEET_NAME, [
      "Components",
      "Transactions",
      "Prices",
      "PriceHistory",
      "Settings",
      "RebalanceHistory",
    ]);
    const legacyHeaders: string[] = [...HEADERS.Transactions];
    legacyHeaders.splice(legacyHeaders.indexOf("note"), 0, "fees");
    await backend.writeSheet(id, "Transactions", legacyHeaders, [
      {
        date: "2024-01-01",
        component: "Bitcoin",
        units: "0.1",
        price: "40000",
        currency: "USD",
        fees: "2.5",
        note: "keep me",
      },
    ]);

    const store = new GoogleSheetsStorage({ backend, spreadsheetId: id });
    await store.ensureReady();

    const headers = await backend.getHeaders(id, ["Transactions"]);
    expect(headers.Transactions).toEqual([...HEADERS.Transactions]);
    const txs = await store.listTransactions();
    expect(txs).toEqual([
      {
        date: "2024-01-01",
        component: "Bitcoin",
        units: 0.1,
        price: 40000,
        currency: "USD",
        note: "keep me",
      },
    ]);
  });

  it("rejects renamed headers instead of guessing", async () => {
    const backend = new FakeSheetsBackend();
    const id = await backend.createSpreadsheet(SPREADSHEET_NAME, [
      "Components",
      "Transactions",
      "Prices",
      "PriceHistory",
      "Settings",
      "RebalanceHistory",
    ]);
    const badHeaders = ["asset", ...HEADERS.Components.slice(1)];
    await backend.writeSheet(id, "Components", badHeaders, []);

    const store = new GoogleSheetsStorage({ backend, spreadsheetId: id });
    await expect(store.ensureReady()).rejects.toThrow(/schema is invalid/);
  });

  it("queues writes when the sheet is unreachable", async () => {
    const backend = new FakeSheetsBackend();
    const store = new GoogleSheetsStorage({
      backend,
      writeQueue: new WriteQueue(fastRetry),
    });
    await store.ensureReady();

    backend.failNextWrites = 4; // exhaust retries (default 4)
    await expect(
      store.appendTransaction({
        date: "2024-01-02",
        component: "Bitcoin",
        units: 0.01,
        price: 1,
        currency: "USD",
        note: "",
      }),
    ).rejects.toBeInstanceOf(StorageWriteError);

    expect(store.pendingWriteCount()).toBe(1);
  });

  it("upserts prices and saves rebalance history", async () => {
    const backend = new FakeSheetsBackend();
    const store = new GoogleSheetsStorage({ backend });
    await store.ensureReady();

    await store.upsertPrices([
      {
        component: "Bitcoin",
        lastPrice: 50000,
        currency: "USD",
        priceEur: 46000,
        source: "test",
        updatedAt: "2024-01-01T00:00:00Z",
        status: "ok",
      },
    ]);
    await store.upsertPrices([
      {
        component: "Bitcoin",
        lastPrice: 51000,
        currency: "USD",
        priceEur: 47000,
        source: "test",
        updatedAt: "2024-01-02T00:00:00Z",
        status: "ok",
      },
    ]);
    const prices = await store.listPrices();
    expect(prices).toHaveLength(1);
    expect(prices[0].priceEur).toBe(47000);

    await store.appendRebalanceHistory({
      date: "2024-02-01",
      depositEur: 500,
      planJson: [],
      leftoverEur: 0,
      note: "",
    });
    expect(await store.listRebalanceHistory()).toHaveLength(1);
  });

  it("keeps sheet rows in the same order as the app tables", async () => {
    const backend = new FakeSheetsBackend();
    const id = await backend.createSpreadsheet(SPREADSHEET_NAME, [...SHEET_NAMES]);
    for (const sheet of SHEET_NAMES) {
      await backend.writeSheet(id, sheet, HEADERS[sheet], []);
    }
    await backend.writeSheet(id, "Components", HEADERS.Components, [
      {
        name: "Zebra",
        type: "etf",
        ticker: "Z",
        currency: "EUR",
        broker: "",
        target_percent: "10",
        fractional: "FALSE",
        group: "",
      },
      {
        name: "TVBETETF",
        type: "etf",
        ticker: "TVBETETF.RO",
        currency: "RON",
        broker: "",
        target_percent: "20",
        fractional: "FALSE",
        group: "Equities",
      },
      {
        name: "Bitcoin",
        type: "crypto",
        ticker: "bitcoin",
        currency: "USD",
        broker: "",
        target_percent: "70",
        fractional: "TRUE",
        group: "Crypto",
      },
    ]);
    await backend.writeSheet(id, "Transactions", HEADERS.Transactions, [
      {
        date: "2024-03-01",
        component: "Bitcoin",
        units: "1",
        price: "2",
        currency: "USD",
        note: "later",
      },
      {
        date: "2024-01-01",
        component: "TVBETETF",
        units: "3",
        price: "4",
        currency: "RON",
        note: "other",
      },
      {
        date: "2024-01-15",
        component: "Bitcoin",
        units: "1",
        price: "2",
        currency: "USD",
        note: "earlier",
      },
    ]);
    await backend.writeSheet(id, "Prices", HEADERS.Prices, [
      {
        component: "TVBETETF",
        last_price: "1",
        currency: "RON",
        price_eur: "1",
        source: "test",
        updated_at: "2024-01-01T00:00:00Z",
        status: "ok",
      },
      {
        component: "Bitcoin",
        last_price: "2",
        currency: "USD",
        price_eur: "2",
        source: "test",
        updated_at: "2024-01-01T00:00:00Z",
        status: "ok",
      },
    ]);
    await backend.writeSheet(id, "PriceHistory", HEADERS.PriceHistory, [
      { date: "2024-02-01", component: "Bitcoin", value_eur: "2", total_eur: "3" },
      { date: "2024-01-01", component: "TVBETETF", value_eur: "1", total_eur: "1" },
    ]);
    await backend.writeSheet(id, "RebalanceHistory", HEADERS.RebalanceHistory, [
      { date: "2024-05-01", deposit_eur: "1", plan_json: "[]", leftover_eur: "0", note: "new" },
      { date: "2024-01-01", deposit_eur: "1", plan_json: "[]", leftover_eur: "0", note: "old" },
    ]);

    const store = new GoogleSheetsStorage({ backend, spreadsheetId: id });
    await store.ensureReady();

    expect((await backend.readRows(id, "Components")).map((row) => row.name)).toEqual([
      "Bitcoin",
      "TVBETETF",
      "Zebra",
    ]);
    expect(
      (await backend.readRows(id, "Transactions")).map((row) => `${row.note}:${row.component}`),
    ).toEqual(["earlier:Bitcoin", "later:Bitcoin", "other:TVBETETF"]);
    expect((await backend.readRows(id, "Prices")).map((row) => row.component)).toEqual([
      "Bitcoin",
      "TVBETETF",
    ]);
    expect(
      (await backend.readRows(id, "PriceHistory")).map((row) => row.date),
    ).toEqual(["2024-01-01", "2024-02-01"]);
    expect(
      (await backend.readRows(id, "RebalanceHistory")).map((row) => row.note),
    ).toEqual(["old", "new"]);

    await store.appendTransaction({
      date: "2024-02-01",
      component: "Alpha",
      units: 3,
      price: 1,
      currency: "EUR",
      note: "inserted",
    });
    expect((await backend.readRows(id, "Transactions")).map((row) => row.component)).toEqual([
      "Alpha",
      "Bitcoin",
      "Bitcoin",
      "TVBETETF",
    ]);
    expect((await store.listTransactions()).find((tx) => tx.note === "earlier")?.units).toBe(1);
  });
});
