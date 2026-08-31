import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { QueryChatbotDto } from '../dto/query-chatbot.dto';

const DEFAULT_SETTINGS = {
  name: 'Chatbot Alex',
  startTitle: '',
  startBody: '',
  AIWarning: '',
  allowKBAnswer: true,
  kbMessage: 'Nu am informatii despre acest subiect.',
  generalContext: 'Ești un asistent informativ util.',
  language: 'romanian',
};

const MIN_DIRECT_FETCH_CONTENT_CHARS = 40;

@Injectable()
export class ChatbotDataService {
  constructor(private prisma: PrismaService) {}

  private get db() {
    return this.prisma as any;
  }

  private pagination(query: QueryChatbotDto) {
    if (!query.page || !query.rowsPerPage) return {};
    return {
      skip: (query.page - 1) * query.rowsPerPage,
      take: query.rowsPerPage,
    };
  }

  private async getPageLastModified(url: string): Promise<Date | null> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const headers = {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
        'Accept-Language': 'ro-RO,ro;q=0.9,en-US;q=0.8,en;q=0.7',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      };

      let response = await fetch(url, {
        method: 'HEAD',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        response = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            ...headers,
            Range: 'bytes=0-0',
          },
        });
      }

      clearTimeout(timeoutId);

      const lastModifiedHeader = response.headers.get('last-modified');
      return lastModifiedHeader ? new Date(lastModifiedHeader) : null;
    } catch {
      return null;
    }
  }

  private async fetchUrlWithOllama(url: string, apiKey?: string): Promise<string | null> {
    if (!apiKey) return null;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);

      const response = await fetch('https://ollama.com/api/web_fetch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) return null;

      const data = (await response.json()) as { content?: string };
      return data.content && data.content.trim().length > 100
        ? data.content
        : null;
    } catch {
      return null;
    }
  }

  private htmlToText(html: string): string {
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const metaDescriptions = [
      ...html.matchAll(
        /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)["'][^>]*>/gi,
      ),
      ...html.matchAll(
        /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*>/gi,
      ),
    ].map((match) => match[1]);
    const metadata = [title, ...metaDescriptions]
      .map((value) => value.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n');

    const decoded = `${metadata}\n${html}`
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
      .replace(/<form[\s\S]*?<\/form>/gi, ' ')
      .replace(/<button[\s\S]*?<\/button>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/(h[1-6]|p|div|section|article|li|tr|br)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&ldquo;|&rdquo;/g, '"')
      .replace(/&lsquo;|&rsquo;/g, "'")
      .replace(/&icirc;/g, 'î')
      .replace(/&acirc;/g, 'â')
      .replace(/&Icirc;/g, 'Î')
      .replace(/&Acirc;/g, 'Â')
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));

    const seen = new Set<string>();
    return decoded
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => {
        if (line.length < 2) return false;

        const normalized = line.toLowerCase();
        if (
          normalized === 'citește mai multe' ||
          normalized === 'citeste mai multe' ||
          normalized === 'detalii' ||
          normalized === 'completează' ||
          normalized === 'completeaza'
        ) {
          return false;
        }

        if (seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      })
      .join('\n')
      .trim();
  }

  private async fetchUrlDirectly(url: string): Promise<string | null> {
    const headerAttempts: Record<string, string>[] = [
      {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7',
        'Accept-Language': 'ro-RO,ro;q=0.9,en-US;q=0.8,en;q=0.7',
        'Cache-Control': 'no-cache',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      },
      {
        Accept: 'text/html, text/plain, application/xhtml+xml',
        'User-Agent': 'simoChatbot/1.0',
      },
    ];

    for (const headers of headerAttempts) {
      let timeoutId: NodeJS.Timeout | null = null;
      const controller = new AbortController();

      try {
        timeoutId = setTimeout(() => controller.abort(), 60000);

        const response = await fetch(url, {
          method: 'GET',
          headers,
          redirect: 'follow',
          signal: controller.signal,
        });

        if (!response.ok) continue;

        const contentType = response.headers.get('content-type') || '';
        const body = await response.text();
        const content = contentType.includes('html') ? this.htmlToText(body) : body;
        const trimmedContent = content.trim();

        if (trimmedContent.length >= MIN_DIRECT_FETCH_CONTENT_CHARS) {
          return trimmedContent;
        }
      } catch {
        continue;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    return null;
  }

  private async buildWebsitePageData(page: any) {
    const url = typeof page === 'string' ? page.trim() : page?.url?.trim();
    if (!url) return null;

    const sourceLastModified =
      page?.sourceLastModified !== undefined
        ? page.sourceLastModified
          ? new Date(page.sourceLastModified)
          : null
        : await this.getPageLastModified(url);

    let content = typeof page === 'object' ? page.content ?? null : null;
    let lastUpdatedAt =
      typeof page === 'object' && page.lastUpdatedAt
        ? new Date(page.lastUpdatedAt)
        : null;

    if (!content || page?.shouldFetchContent) {
      const settings = await this.getSettings();
      const settingValue = (settings?.value ?? {}) as any;
      const useOllamaWebFetch = settingValue.llmProvider === 'ollama-cloud';
      const ollamaContent = useOllamaWebFetch
        ? await this.fetchUrlWithOllama(url, settingValue.llmApiKey)
        : null;
      const fetchedContent = ollamaContent ?? (await this.fetchUrlDirectly(url));
      if (fetchedContent) {
        content = fetchedContent;
        lastUpdatedAt = new Date();
      }
    }

    return {
      url,
      content,
      lastUpdatedAt,
      sourceLastModified,
    };
  }

  async findConversations(query: QueryChatbotDto) {
    const where = {
      ...(query.search && {
        OR: [
          { ip: { contains: query.search, mode: 'insensitive' } },
          { browser: { contains: query.search, mode: 'insensitive' } },
          { userType: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, totalCount] = await Promise.all([
      this.db.chatbotConversation.findMany({
        ...this.pagination(query),
        where,
        orderBy: [{ createdAt: 'desc' }],
        include: { _count: { select: { messages: true } } },
      }),
      this.db.chatbotConversation.count({ where }),
    ]);

    return { data, totalCount };
  }

  async findConversation(id: number) {
    const conversation = await this.db.chatbotConversation.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        _count: { select: { messages: true } },
      },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async createConversation(data: any) {
    return this.db.chatbotConversation.create({
      data: {
        type: data.type ?? (data.userId ? 1 : 0),
        userType: data.userType ?? (data.userId ? 'portal' : 'public'),
        ip: data.ip ?? null,
        browser: data.browser ?? null,
        userId: data.userId ?? null,
        createdByUserId: data.createdByUserId ?? data.userId ?? null,
        userAgentData: data.userAgentData,
      },
    });
  }

  async updateConversation(id: number, data: any) {
    await this.findConversation(id);
    return this.db.chatbotConversation.update({
      where: { id },
      data: {
        ...(data.type !== undefined && { type: data.type }),
        ...(data.userType !== undefined && { userType: data.userType }),
        ...(data.ip !== undefined && { ip: data.ip }),
        ...(data.browser !== undefined && { browser: data.browser }),
        ...(data.userId !== undefined && { userId: data.userId }),
        ...(data.userAgentData !== undefined && { userAgentData: data.userAgentData }),
      },
    });
  }

  async deleteConversation(id: number) {
    await this.findConversation(id);
    return this.db.chatbotConversation.delete({ where: { id } });
  }

  async addMessage(conversationId: number, role: string, content: string) {
    return this.db.chatbotMessage.create({ data: { conversationId, role, content } });
  }

  async recentMessages(conversationId: number, take = 3) {
    return this.db.chatbotMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take,
    }).then((messages: any[]) => messages.reverse());
  }

  async findKnowledgeBases(query: QueryChatbotDto) {
    const where = {
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
      ...(query.activeOnly && { status: true }),
    };
    const [data, totalCount] = await Promise.all([
      this.db.knowledgeBase.findMany({ where, orderBy: [{ createdAt: 'desc' }] }),
      this.db.knowledgeBase.count({ where }),
    ]);
    return { data, totalCount };
  }

  async findKnowledgeBase(id: number) {
    const item = await this.db.knowledgeBase.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Knowledge base not found');
    return item;
  }

  async createKnowledgeBase(data: any) {
    if (!data.name) throw new BadRequestException('Name is required');
    return this.db.knowledgeBase.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        status: data.status ?? true,
        createdByUserId: data.createdByUserId ?? null,
      },
    });
  }

  async updateKnowledgeBase(id: number, data: any) {
    await this.findKnowledgeBase(id);
    return this.db.knowledgeBase.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.status !== undefined && { status: data.status }),
        updatedByUserId: data.updatedByUserId ?? null,
        updatedAt: new Date(),
      },
    });
  }

  async deleteKnowledgeBase(id: number) {
    await this.findKnowledgeBase(id);
    return this.db.knowledgeBase.delete({ where: { id } });
  }

  async incrementKnowledgeBaseCount(id: number) {
    return this.db.knowledgeBase.update({ where: { id }, data: { count: { increment: 1 } } });
  }

  async findQuestions(query: QueryChatbotDto) {
    const where = {
      ...(query.search && {
        OR: [
          { question: { contains: query.search, mode: 'insensitive' } },
          { prompt: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
      ...(query.activeOnly && { status: true }),
    };
    const [data, totalCount] = await Promise.all([
      this.db.chatbotQuestion.findMany({ where, orderBy: [{ createdAt: 'desc' }] }),
      this.db.chatbotQuestion.count({ where }),
    ]);
    return { data, totalCount };
  }

  async findQuestion(id: number) {
    const item = await this.db.chatbotQuestion.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Question not found');
    return item;
  }

  async createQuestion(data: any) {
    if (!data.question) throw new BadRequestException('Question is required');
    if (!data.prompt) throw new BadRequestException('Prompt is required');
    return this.db.chatbotQuestion.create({
      data: {
        question: data.question,
        prompt: data.prompt,
        status: data.status ?? true,
        count: data.count ?? 0,
        createdByUserId: data.createdByUserId ?? null,
      },
    });
  }

  async updateQuestion(id: number, data: any) {
    await this.findQuestion(id);
    return this.db.chatbotQuestion.update({
      where: { id },
      data: {
        ...(data.question !== undefined && { question: data.question }),
        ...(data.prompt !== undefined && { prompt: data.prompt }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.count !== undefined && { count: data.count }),
        updatedByUserId: data.updatedByUserId ?? null,
        updatedAt: new Date(),
      },
    });
  }

  async incrementQuestion(id: number) {
    await this.findQuestion(id);
    return this.db.chatbotQuestion.update({
      where: { id },
      data: { count: { increment: 1 } },
    });
  }

  async deleteQuestion(id: number) {
    await this.findQuestion(id);
    return this.db.chatbotQuestion.delete({ where: { id } });
  }

  async getSettings(userId?: number) {
    let settings = await this.db.chatbotSetting.findFirst();
    if (!settings) {
      settings = await this.db.chatbotSetting.create({
        data: { value: DEFAULT_SETTINGS, createdByUserId: userId ?? null },
      });
    }
    return settings;
  }

  async updateSettings(data: any, userId?: number) {
    const settings = await this.getSettings(userId);
    return this.db.chatbotSetting.update({
      where: { id: settings.id },
      data: {
        value: { ...(settings.value ?? {}), ...data },
        updatedByUserId: userId ?? null,
      },
    });
  }

  async findWebsites(query: QueryChatbotDto) {
    const where = {
      ...(query.search && { title: { contains: query.search, mode: 'insensitive' } }),
      ...(query.activeOnly && { status: true }),
    };
    const [data, totalCount] = await Promise.all([
      this.db.chatbotWebsite.findMany({ where, include: { pages: true }, orderBy: [{ createdAt: 'desc' }] }),
      this.db.chatbotWebsite.count({ where }),
    ]);
    return { data, totalCount };
  }

  async findWebsite(id: number) {
    const item = await this.db.chatbotWebsite.findUnique({ where: { id }, include: { pages: true } });
    if (!item) throw new NotFoundException('Website not found');
    return item;
  }

  async createWebsite(data: any) {
    if (!data.title) throw new BadRequestException('Title is required');
    const pages = Array.isArray(data.pages)
      ? (await Promise.all(data.pages.map((page: any) => this.buildWebsitePageData(page)))).filter(Boolean)
      : [];

    return this.db.chatbotWebsite.create({
      data: {
        title: data.title,
        status: data.status ?? true,
        createdByUserId: data.createdByUserId ?? null,
        pages: pages.length ? { create: pages } : undefined,
      },
      include: { pages: true },
    });
  }

  async updateWebsite(id: number, data: any) {
    await this.findWebsite(id);
    const pages = Array.isArray(data.pages)
      ? (await Promise.all(data.pages.map((page: any) => this.buildWebsitePageData(page)))).filter(Boolean)
      : undefined;

    if (pages) {
      await this.db.chatbotWebsitePage.deleteMany({ where: { websiteId: id } });
    }

    return this.db.chatbotWebsite.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.status !== undefined && { status: data.status }),
        updatedByUserId: data.updatedByUserId ?? null,
        updatedAt: new Date(),
        ...(pages && { pages: { create: pages } }),
      },
      include: { pages: true },
    });
  }

  async deleteWebsite(id: number) {
    await this.findWebsite(id);
    return this.db.chatbotWebsite.delete({ where: { id } });
  }

  async findWebsitePages(query: QueryChatbotDto) {
    const where = { ...(query.websiteId && { websiteId: query.websiteId }) };
    const [data, totalCount] = await Promise.all([
      this.db.chatbotWebsitePage.findMany({ where, orderBy: [{ createdAt: 'desc' }] }),
      this.db.chatbotWebsitePage.count({ where }),
    ]);
    return { data, totalCount };
  }

  async findWebsitePage(id: number) {
    const item = await this.db.chatbotWebsitePage.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Page not found');
    return item;
  }

  async createWebsitePage(data: any) {
    if (!data.websiteId) throw new BadRequestException('websiteId is required');
    if (!data.url) throw new BadRequestException('URL is required');
    const pageData = await this.buildWebsitePageData(data);
    if (!pageData) throw new BadRequestException('URL is required');

    return this.db.chatbotWebsitePage.create({
      data: {
        websiteId: data.websiteId,
        ...pageData,
      },
    });
  }

  async updateWebsitePage(id: number, data: any) {
    await this.findWebsitePage(id);
    const pageData =
      data.shouldFetchContent || data.url || data.content !== undefined
        ? await this.buildWebsitePageData(data)
        : null;

    return this.db.chatbotWebsitePage.update({
      where: { id },
      data: {
        ...(data.websiteId !== undefined && { websiteId: data.websiteId }),
        ...(pageData && pageData),
        ...(!pageData && data.lastUpdatedAt !== undefined && { lastUpdatedAt: data.lastUpdatedAt ? new Date(data.lastUpdatedAt) : null }),
        ...(!pageData && data.sourceLastModified !== undefined && { sourceLastModified: data.sourceLastModified ? new Date(data.sourceLastModified) : null }),
      },
    });
  }

  async deleteWebsitePage(id: number) {
    await this.findWebsitePage(id);
    return this.db.chatbotWebsitePage.delete({ where: { id } });
  }
}
