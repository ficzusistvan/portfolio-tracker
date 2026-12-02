import type { QueuedWrite } from "../types";
import { withRetry, type RetryOptions } from "./retry";

export class StorageWriteError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
    readonly queued = true,
  ) {
    super(message);
    this.name = "StorageWriteError";
  }
}

/**
 * Runs sheet writes with retries. On failure, keeps the write in a queue so
 * nothing is silently dropped; callers must surface pendingWriteCount to the user.
 */
export class WriteQueue {
  private queue: QueuedWrite[] = [];
  private seq = 0;
  private readonly retryOptions: RetryOptions;

  constructor(retryOptions: RetryOptions = {}) {
    this.retryOptions = retryOptions;
  }

  size(): number {
    return this.queue.length;
  }

  list(): Omit<QueuedWrite, "retry">[] {
    return this.queue.map(({ id, description, createdAt }) => ({
      id,
      description,
      createdAt,
    }));
  }

  async run(description: string, fn: () => Promise<void>): Promise<void> {
    try {
      await withRetry(fn, this.retryOptions);
    } catch (error) {
      const id = `wq-${++this.seq}`;
      this.queue.push({
        id,
        description,
        createdAt: new Date().toISOString(),
        retry: fn,
      });
      throw new StorageWriteError(
        `Could not write to Google Sheets (${description}). Change queued; fix connectivity and retry.`,
        error,
        true,
      );
    }
  }

  async flush(): Promise<{ flushed: number; remaining: number }> {
    const pending = [...this.queue];
    this.queue = [];
    let flushed = 0;

    for (const item of pending) {
      try {
        await withRetry(item.retry, this.retryOptions);
        flushed += 1;
      } catch {
        this.queue.push(item);
      }
    }

    return { flushed, remaining: this.queue.length };
  }
}
