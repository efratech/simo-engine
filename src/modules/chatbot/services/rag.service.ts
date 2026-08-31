import { Injectable } from "@nestjs/common";
import { DocumentChunk } from "../types/document.interface";
import { EmbeddingService } from "./embedding.service";

/**
 * RAG (Retrieval-Augmented Generation) service.
 *
 * Exact port of the Python public_mcp_server RAG engine:
 *   - chunk_text()
 *   - retrieve_documents()  — keyword-first + cosine similarity
 *   - build_context()
 *   - is_nonsensical_input()
 *
 * Semantic score: float(np.dot(query_embedding, doc.embedding))
 * Both vectors are L2-normalized by EmbeddingService (normalize: true)
 * so dot product == cosine similarity — identical to Python SentenceTransformer.
 */

// Stop words are stored without diacritics because search text is normalized.
const STOP_WORDS = new Set([
  "ce",
  "stii",
  "despre",
  "a",
  "an",
  "the",
  "is",
  "at",
  "by",
  "for",
  "in",
  "of",
  "on",
  "to",
  "with",
  "care",
  "este",
  "sunt",
  "pentru",
  "unui",
  "unei",
  "unor",
  "la",
  "din",
  "cu",
  "sau",
  "iar",
  "se",
  "pot",
  "cum",
  "unde",
  "si",
  "de",
  "in",
  "pe",
  "sa",
  "ca",
]);

const SINGLE_WORD_TESTS = new Set([
  "test",
  "hi",
  "hello",
  "hey",
  "oi",
  "yo",
  "yep",
  "nope",
  "x",
  "a",
  "b",
]);

@Injectable()
export class RagService {
  constructor(private embeddingService: EmbeddingService) {}

  /**
   * Split text into chunks by word count.
   * Port of Python: chunk_text(text, chunk_size=300)
   */
  chunkText(text: string, chunkSize = 220, overlapWords = 40): string[] {
    const words = text.split(/\s+/).filter((w) => w.length > 0);
    const chunks: string[] = [];
    const safeChunkSize = Math.max(1, chunkSize);
    const safeOverlap = Math.min(Math.max(0, overlapWords), safeChunkSize - 1);
    const step = safeChunkSize - safeOverlap;

    for (let i = 0; i < words.length; i += step) {
      chunks.push(words.slice(i, i + safeChunkSize).join(" "));
      if (i + safeChunkSize >= words.length) break;
    }
    return chunks;
  }

  /**
   * Create a DocumentChunk with pre-computed embedding.
   * Port of Python: Document(...) — __init__ calls embedding_model.encode(content)
   */
  async createDocument(
    content: string,
    kbId: number | null = null,
    kbName: string | null = null,
    sourceTitle: string | null = null,
    sourceUrl: string | null = null,
  ): Promise<DocumentChunk> {
    const embedding = await this.embeddingService.encode(content);
    return { content, kbId, kbName, sourceTitle, sourceUrl, embedding };
  }

  /** Rank fragments using rare lexical terms plus semantic similarity. */
  async retrieveDocuments(
    query: string,
    docs: DocumentChunk[],
    topK = 4,
  ): Promise<DocumentChunk[]> {
    if (!docs || docs.length === 0) {
      console.warn("No KB documents available");
      return [];
    }

    const queryEmbedding = await this.embeddingService.encode(query);
    const minimumSemanticScore = Number(
      process.env.RAG_MIN_SEMANTIC_SCORE || 0.2,
    );
    const queryLower = this.normalizeForSearch(query);

    const keywords = [
      ...new Set(
        queryLower
          .split(/[^a-z0-9]+/)
          .filter((word) => !STOP_WORDS.has(word) && word.length > 2),
      ),
    ];
    const tokenizedDocs = docs.map((doc) => ({
      doc,
      normalizedContent: this.normalizeForSearch(doc.content),
      tokens: this.normalizeForSearch(doc.content)
        .split(/[^a-z0-9]+/)
        .filter(Boolean),
    }));
    const keywordWeights = new Map(
      keywords.map((keyword) => {
        const documentFrequency = tokenizedDocs.filter(({ tokens }) =>
          tokens.some((token) => this.tokensMatch(keyword, token)),
        ).length;
        const inverseDocumentFrequency =
          Math.log((docs.length + 1) / (documentFrequency + 1)) + 1;
        return [keyword, inverseDocumentFrequency];
      }),
    );
    const totalKeywordWeight = [...keywordWeights.values()].reduce(
      (sum, weight) => sum + weight,
      0,
    );

    const ranked = tokenizedDocs
      .map(({ doc, normalizedContent, tokens }) => {
        const keywordsFound = keywords.filter((keyword) =>
          tokens.some((token) => this.tokensMatch(keyword, token)),
        );
        const matchedWeight = keywordsFound.reduce(
          (sum, keyword) => sum + (keywordWeights.get(keyword) || 0),
          0,
        );
        const lexicalScore =
          totalKeywordWeight > 0 ? matchedWeight / totalKeywordWeight : 0;
        const semanticScore = this.dotProduct(queryEmbedding, doc.embedding);
        const exactQuestionBonus = normalizedContent.includes(queryLower)
          ? 0.2
          : 0;
        const combinedScore =
          lexicalScore * 0.75 +
          Math.max(0, semanticScore) * 0.25 +
          exactQuestionBonus;
        return {
          doc,
          semanticScore,
          lexicalScore,
          combinedScore,
          keywordsFound,
        };
      })
      .filter(
        (item) =>
          item.lexicalScore > 0 ||
          item.semanticScore >= minimumSemanticScore,
      )
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, topK);

    console.log(
      `Retrieved ${ranked.length}/${docs.length} documents using hybrid lexical-semantic ranking`,
    );
    for (let i = 0; i < ranked.length; i++) {
      const result = ranked[i];
      console.log(
        `  ${i + 1}. ${result.doc.sourceTitle || result.doc.kbName} ` +
          `[Combined: ${result.combinedScore.toFixed(4)}, Lexical: ${result.lexicalScore.toFixed(4)}, Semantic: ${result.semanticScore.toFixed(4)}] ` +
          `- Keywords: ${result.keywordsFound.join(", ") || "NONE"}`,
      );
    }

    return ranked.map((result) => result.doc);
  }

  async retrieveDocumentsBySimilarity(
    query: string,
    docs: DocumentChunk[],
    topK = 4,
  ): Promise<DocumentChunk[]> {
    if (!docs || docs.length === 0) {
      console.warn("No KB documents available");
      return [];
    }

    const queryEmbedding = await this.embeddingService.encode(query);
    const ranked = docs
      .map((doc) => ({
        doc,
        score: this.dotProduct(queryEmbedding, doc.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    console.log(`Retrieved ${ranked.length}/${docs.length} documents by semantic similarity`);
    for (let i = 0; i < ranked.length; i++) {
      const result = ranked[i];
      console.log(
        `  ${i + 1}. ${result.doc.sourceTitle || result.doc.kbName} [Semantic: ${result.score.toFixed(4)}]`,
      );
    }

    return ranked.map((result) => result.doc);
  }

  /**
   * Build context string from retrieved documents.
   * Port of Python: build_context(docs, max_chars=2000)
   */
  buildContext(docs: DocumentChunk[], maxChars = 2000): string {
    let context = "";
    let total = 0;
    const includedDocs: string[] = [];

    for (const doc of docs) {
      let sourceInfo = "";
      if (doc.sourceTitle || doc.sourceUrl) {
        sourceInfo = `[Source: ${doc.sourceTitle || "Website"}`;
        if (doc.sourceUrl) {
          sourceInfo += ` - ${doc.sourceUrl}`;
        }
        sourceInfo += "]\n";
      }

      const chunk = sourceInfo + doc.content.trim() + "\n\n";
      const chunkSize = chunk.length;

      if (total === 0 && chunkSize > maxChars) {
        context += chunk.slice(0, maxChars);
        total = maxChars;
        includedDocs.push(doc.kbName || doc.sourceTitle || "Unknown");
        break;
      }

      if (total > 0 && total + chunkSize > maxChars) {
        continue;
      }

      context += chunk;
      total += chunkSize;
      includedDocs.push(doc.kbName || doc.sourceTitle || "Unknown");
    }

    const result = context.trim();
    console.log(
      `📦 Context built: ${result.length} chars from ${includedDocs.length} documents`,
    );
    console.log(`   Included: ${includedDocs.join(", ")}`);
    return result;
  }

  /**
   * Detect gibberish/test input.
   * Port of Python: is_nonsensical_input(message)
   */
  isNonsensicalInput(message: string): boolean {
    if (!message) return true;

    const cleaned = message.trim().toLowerCase();
    if (cleaned.length < 3) return true;

    const alphaCount = [...cleaned].filter((c) => /\p{L}/u.test(c)).length;
    if (cleaned.length > 0 && alphaCount / cleaned.length < 0.6) return true;

    const words = cleaned.split(/\s+/);
    if (words.length === 1) {
      const word = words[0];
      if (word.length >= 4) {
        const halfLen = Math.floor(word.length / 2);
        if (
          word.substring(0, halfLen) === word.substring(halfLen, halfLen * 2)
        ) {
          return true;
        }
        if (new Set(word).size === 1) return true;
      }
    }

    if (words.length === 1 && SINGLE_WORD_TESTS.has(cleaned)) return true;

    return false;
  }

  /**
   * Dot product of two vectors.
   * Equivalent to: float(np.dot(a, b))
   * On unit-normalized vectors this equals cosine similarity.
   */
  private dotProduct(a: number[], b: number[]): number {
    let sum = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  private normalizeForSearch(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  private tokensMatch(left: string, right: string): boolean {
    return (
      left === right ||
      (Math.min(left.length, right.length) >= 5 &&
        (left.startsWith(right) || right.startsWith(left)))
    );
  }
}
