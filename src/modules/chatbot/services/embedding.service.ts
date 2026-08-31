import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

/**
 * EmbeddingService - wraps Transformers.js feature extraction.
 *
 * The model is downloaded and cached by @xenova/transformers on first use.
 * Network failures during startup must not crash the whole Nest app; callers
 * can still trigger a lazy retry through encode().
 */
@Injectable()
export class EmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingService.name);
  private extractor: any = null;
  private loadPromise: Promise<void> | null = null;
  private readonly modelName = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

  async onModuleInit() {
    this.logger.debug(
      `Loading embedding model (${this.modelName})... (first run downloads model files)`,
    );
    await this.loadModel(false);
  }

  async encode(text: string): Promise<number[]> {
    if (!this.extractor) {
      await this.loadModel(true);
    }

    if (!this.extractor) {
      throw new Error('Embedding model not initialized');
    }

    const output = await this.extractor(text, {
      pooling: 'mean',
      normalize: true,
    });

    return Array.from(output.data) as number[];
  }

  private async loadModel(throwOnFailure: boolean): Promise<void> {
    if (this.extractor) return;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = this.tryLoadModel(throwOnFailure).finally(() => {
      this.loadPromise = null;
    });

    return this.loadPromise;
  }

  private async tryLoadModel(throwOnFailure: boolean): Promise<void> {
    const maxAttempts = Math.max(
      1,
      Number(process.env.EMBEDDING_MODEL_RETRIES || 3),
    );

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const { env, pipeline } = await import('@xenova/transformers');

        if (process.env.TRANSFORMERS_CACHE) {
          env.cacheDir = process.env.TRANSFORMERS_CACHE;
        }

        this.extractor = await pipeline('feature-extraction', this.modelName);
        this.logger.debug('Embedding model ready');
        return;
      } catch (error: any) {
        const message = error?.message || String(error);
        const isLastAttempt = attempt === maxAttempts;

        if (!isLastAttempt) {
          this.logger.warn(
            `Failed to load embedding model (attempt ${attempt}/${maxAttempts}): ${message}. Retrying...`,
          );
          await this.sleep(1000 * attempt);
          continue;
        }

        this.extractor = null;
        this.logger.error(`Failed to load embedding model: ${message}`);

        if (throwOnFailure) {
          throw error;
        }
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
