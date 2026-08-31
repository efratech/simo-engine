import { Injectable } from "@nestjs/common";
import axios from "axios";
import { DocumentChunk } from "../types/document.interface";
import { RagService } from "./rag.service";
import { SessionCacheService } from "./session-cache.service";

/**
 * Knowledge Base + Website content service.
 *
 * Port of Python functions:
 *   - fetch_knowledge_base_from_api()
 *   - build_website_documents()
 */
@Injectable()
export class KnowledgeBaseService {
  constructor(
    private ragService: RagService,
    private sessionCache: SessionCacheService,
  ) {}

  /**
   * Fetch knowledge base from API endpoint.
   * Port of Python fetch_knowledge_base_from_api().
   *
   * Expected response format:
   * {
   *   "data": [
   *     { "id": 1, "name": "test", "description": "...", "visibility": [1], ... }
   *   ],
   *   "totalCount": 3
   * }
   */
  async fetchFromApi(
    kbApiUrl: string,
    token?: string,
    visibility: string = "1",
  ): Promise<DocumentChunk[]> {
    const docs: DocumentChunk[] = [];

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const response = await axios.get(kbApiUrl, {
        params: { visibility },
        headers,
        timeout: 30000,
      });

      const kbData = response.data;

      // Extract KB items from the response
      let kbItems: any[] = [];
      if (kbData && typeof kbData === "object" && !Array.isArray(kbData)) {
        if (kbData.data && Array.isArray(kbData.data)) {
          kbItems = kbData.data;
        } else {
          const altItems = kbData.knowledgeBase || kbData.items || [];
          kbItems = Array.isArray(altItems) ? altItems : [altItems];
        }
      } else if (Array.isArray(kbData)) {
        kbItems = kbData;
      }

      // Create DocumentChunk objects from API response
      for (let idx = 0; idx < kbItems.length; idx++) {
        const item = kbItems[idx];

        if (item && typeof item === "object") {
          // Skip KB entries where status is explicitly false
          if (item.status === false) {
            console.log(
              `Skipping KB item '${item.name || `KB Item ${idx + 1}`}' - status is False`,
            );
            continue;
          }

          // Try multiple fields for content
          const content =
            item.content ||
            item.description ||
            item.text ||
            item.body ||
            JSON.stringify(item);

          const source = item.name || item.title || `KB Item ${idx + 1}`;
          const kbId = item.id || null;

          if (content && content.trim()) {
            docs.push(
              await this.ragService.createDocument(content, kbId, source),
            );
          }
        } else {
          const content = String(item);
          if (content && content.trim()) {
            docs.push(
              await this.ragService.createDocument(
                content,
                null,
                `KB Item ${idx + 1}`,
              ),
            );
          }
        }
      }

      console.log(`📚 Loaded ${docs.length} KB documents from API`);
    } catch (error: any) {
      if (error.response) {
        console.error(`KB API error ${error.response.status}`);
      } else if (error.code === "ECONNREFUSED") {
        console.error("Cannot connect to KB API");
      } else {
        console.error(`KB API failed: ${error.constructor?.name || "Error"}`);
      }
    }

    return docs;
  }

  /**
   * Build document objects from website pages sent from frontend.
   * Uses session cache to avoid refetching in same conversation.
   *
   * Port of Python build_website_documents().
   */
  async buildWebsiteDocuments(
    websites: Array<{
      title: string;
      pages: Array<{ url: string; content: string }>;
    }>,
    sessionId?: string,
  ): Promise<DocumentChunk[]> {
    const docs: DocumentChunk[] = [];

    for (const website of websites) {
      const title = website.title || "Unknown";
      const pages = website.pages || [];

      if (!pages.length) {
        console.log(`⏭️  ${title}: No pages`);
        continue;
      }

      console.log(`📄 Processing ${title} (${pages.length} pages)`);

      for (const page of pages) {
        const url = page.url || "";
        const content = page.content || "";

        // Check session cache first (avoid reprocessing in same conversation)
        if (sessionId) {
          const { chunks: cachedChunks } = this.sessionCache.getCachedWebsite(
            sessionId,
            url,
          );
          if (cachedChunks) {
            console.log(`   📌 Using session cache for ${url}`);
            docs.push(...cachedChunks);
            continue;
          }
        }

        // Use provided content only (skip Ollama refetch — matches Python behavior)
        console.log(`   ✓ Using provided content for ${url}`);

        // Create document chunks if content is substantial
        if (content && content.trim().length > 100) {
          const chunks = this.ragService.chunkText(content, 400);
          const pageDocs: DocumentChunk[] = [];

          for (const chunk of chunks) {
            const doc = await this.ragService.createDocument(
              chunk,
              null, // Website content, not KB
              title,
              title,
              url,
            );
            pageDocs.push(doc);
            docs.push(doc);
          }

          // Cache for this session
          if (sessionId) {
            this.sessionCache.cacheWebsite(sessionId, url, pageDocs, [url]);
          }
        }
      }

      const countForTitle = docs.filter((d) => d.sourceTitle === title).length;
      console.log(`   ✅ Created ${countForTitle} chunks for ${title}`);
    }

    console.log(`🎯 Total website documents: ${docs.length}`);
    return docs;
  }
}
