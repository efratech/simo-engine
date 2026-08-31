import axios from 'axios';
import { DocumentChunk } from '../types/document.interface';
import { RagService } from '../services/rag.service';
import { generateSystemPrompt } from './generate-system-prompt.helper';

const MAX_CONTEXT_CHARS = Math.max(2000, Number(10000));
const MAX_HISTORY_MESSAGES = 4;
const OLLAMA_NUM_CTX = Math.max(4096, Number(8192));
const OLLAMA_NUM_PREDICT = Math.max(128, Number(800));
const DEFAULT_LOCAL_OLLAMA_URL = 'http://localhost:11434/api/chat';

interface ChatbotLlmSettings {
  provider?: 'ollama-local' | 'ollama-cloud' | 'openai';
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

function buildOllamaUrl(llm: ChatbotLlmSettings | undefined) {
  if (llm?.provider === 'ollama-cloud') return 'https://ollama.com/api/chat';
  if (!llm?.baseUrl) return DEFAULT_LOCAL_OLLAMA_URL;

  const trimmed = llm.baseUrl.replace(/\/$/, '');
  return trimmed.endsWith('/api/chat') ? trimmed : `${trimmed}/api/chat`;
}

function buildChatRequest({
  provider,
  model,
  messages,
}: {
  provider?: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
}) {
  if (provider === 'openai') {
    return {
      model,
      messages,
      temperature: 0.1,
    };
  }

  return {
    model,
    messages,
    stream: false,
    keep_alive: '24h',
    options: {
      temperature: 0.1,
      num_ctx: OLLAMA_NUM_CTX,
      num_predict: OLLAMA_NUM_PREDICT,
    },
  };
}

function extractAssistantContent(
  provider: string | undefined,
  responseData: any,
) {
  if (provider === 'openai') {
    return responseData?.choices?.[0]?.message?.content || '';
  }

  return responseData?.message?.content || '';
}

/**
 * Run the public orchestrator
 */
export async function runOrchestrator(
  message: string,
  kb: DocumentChunk[],
  conversationHistory: Array<{ role: string; content: string }>,
  systemPromptAddition: string = '',
  allowKBAnswer: boolean = true,
  kbMessage: string = '',
  generalContext: string = '',
  language: string = 'romanian',
  skipRetrieval: boolean = false,
  ragService: RagService,
  llm?: ChatbotLlmSettings,
): Promise<{ content: string; success: boolean; usedKbIds: number[] }> {
  const provider = llm?.provider || 'not-configured';
  const chatUrl =
    llm?.provider === 'openai'
      ? 'https://api.openai.com/v1/chat/completions'
      : buildOllamaUrl(llm);
  const chatModel = llm?.model;
  const chatApiKey =
    llm?.provider === 'openai' || llm?.provider === 'ollama-cloud'
      ? llm.apiKey
      : undefined;

  if (!chatModel) {
    return {
      content: 'LLM model is not configured.',
      success: false,
      usedKbIds: [],
    };
  }

  if (
    (llm?.provider === 'openai' || llm?.provider === 'ollama-cloud') &&
    !chatApiKey
  ) {
    return {
      content: 'LLM API key is not configured.',
      success: false,
      usedKbIds: [],
    };
  }

  // Check if input is nonsensical
  if (ragService.isNonsensicalInput(message)) {
    return {
      content: 'Îmi pare rău, nu înțeleg. Poți reformula întrebarea?',
      success: true,
      usedKbIds: [],
    };
  }

  let context = '';
  let usedKbIds: number[] = [];
  let systemPrompt: string;
  let currentAllowKb = allowKBAnswer;

  // If we have a custom prompt addition, skip KB entirely
  if (systemPromptAddition) {
    context = '';
    usedKbIds = [];
    systemPrompt = generateSystemPrompt(
      '',
      systemPromptAddition,
      currentAllowKb,
      kbMessage,
      generalContext,
      language,
    );
  } else if (skipRetrieval) {
    // Use ALL kb documents as context (for website content already filtered)
    context = ragService.buildContext(kb, MAX_CONTEXT_CHARS);
    usedKbIds = [
      ...new Set(
        kb
          .filter((doc: DocumentChunk) => doc.kbId !== null)
          .map((doc: DocumentChunk) => doc.kbId!),
      ),
    ];
    systemPrompt = generateSystemPrompt(
      context,
      systemPromptAddition,
      currentAllowKb,
      kbMessage,
      generalContext,
      language,
    );

    // FALLBACK: If context is empty, allow model to use general knowledge
    if (context.trim().length < 10) {
      currentAllowKb = true;
      systemPrompt = generateSystemPrompt(
        context,
        systemPromptAddition,
        currentAllowKb,
        kbMessage,
        generalContext,
        language,
      );
    }
  } else {
    // Normal KB flow — retrieve top 5 most relevant documents
    const retrieved = await ragService.retrieveDocuments(message, kb, 5);
    context = ragService.buildContext(retrieved, MAX_CONTEXT_CHARS);
    usedKbIds = [
      ...new Set(
        retrieved
          .filter((doc: DocumentChunk) => doc.kbId !== null)
          .map((doc: DocumentChunk) => doc.kbId!),
      ),
    ];
    systemPrompt = generateSystemPrompt(
      context,
      systemPromptAddition,
      currentAllowKb,
      kbMessage,
      generalContext,
      language,
    );
  }

  // FALLBACK: If context is empty or too small, allow general knowledge
  if (context.trim().length < 10) {
    currentAllowKb = true;
    systemPrompt = generateSystemPrompt(
      context,
      systemPromptAddition,
      currentAllowKb,
      kbMessage,
      generalContext,
      language,
    );
  }

  // Build messages for Ollama
  const ollamaMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt },
  ];

  // Add previous conversation messages
  if (conversationHistory && conversationHistory.length > 0) {
    ollamaMessages.push(...conversationHistory.slice(-MAX_HISTORY_MESSAGES));
  }

  // Add current user message
  ollamaMessages.push({ role: 'user', content: message });

  try {
    const headers: Record<string, string> = {};
    if (chatApiKey) {
      headers['Authorization'] = `Bearer ${chatApiKey}`;
    }

    const payload = buildChatRequest({
      provider: llm?.provider,
      model: chatModel,
      messages: ollamaMessages,
    });

    const response = await axios.post(chatUrl, payload, {
      headers,
      timeout: 300000,
    });

    const assistantMessage = extractAssistantContent(
      llm?.provider,
      response.data,
    );
    return {
      content: assistantMessage.trim(),
      success: true,
      usedKbIds,
    };
  } catch (error: any) {
    console.error('Ollama error:', {
      name: error.constructor?.name || 'Error',
      status: error.response?.status,
      statusText: error.response?.statusText,
      message: error.message,
      response: error.response?.data,
      provider,
      model: chatModel,
      url: chatUrl,
      promptChars: systemPrompt.length,
      historyMessages: Math.min(
        conversationHistory?.length ?? 0,
        MAX_HISTORY_MESSAGES,
      ),
      userMessageChars: message.length,
      numCtx: OLLAMA_NUM_CTX,
    });
    return {
      content: "Sorry, I couldn't process your request.",
      success: false,
      usedKbIds: [],
    };
  }
}
