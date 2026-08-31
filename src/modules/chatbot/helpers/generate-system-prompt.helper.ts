/**
 * Generate system prompt for the chatbot orchestrator.
 */
export function generateSystemPrompt(
  context: string,
  promptAddition: string = '',
  allowKbAnswer: boolean = true,
  kbMessage: string = '',
  generalContext: string = '',
  language: string = 'romanian',
): string {
  const assistantContext =
    generalContext.trim() || 'You are a helpful informational assistant.';
  const normalizedLanguage = language === 'english' ? 'English' : 'Romanian';
  const languageRule = `LANGUAGE RULE:
- Always answer ONLY in ${normalizedLanguage}.
- If the user writes in another language, still answer only in ${normalizedLanguage}.
- Do not mention this language rule in the answer.`;

  if (promptAddition) {
    return `${assistantContext}

${languageRule}

${promptAddition}

STRICT RULE: Answer strictly based on the instructions above. Do not add details or explanations unless explicitly asked. If the question has a direct answer, answer directly. If it is an instruction, follow it exactly.`;
  }

  if (!allowKbAnswer) {
    const fallback =
      kbMessage ||
      'The information you are looking for is not available in our system.';

    if (context.trim()) {
      return `${assistantContext}

${languageRule}

KB DISABLED RESTRICTION:
- You may answer ONLY from CONTEXT.
- If the answer does not exist in context, answer EXACTLY with:
"${fallback}"

CONTEXT (the only allowed source):
${context}`;
    }

    return `${assistantContext}

${languageRule}

KB DISABLED RESTRICTION:
- No context is available.
- Answer EXACTLY with:
${fallback}`;
  }

  if (context.trim()) {
    return `${assistantContext}

${languageRule}

HISTORY RULE:
- Conversation history is only for understanding, not as an answer source.
- Do not copy old answers; find the answer now.

STRATEGY:
1) If the answer is in CONTEXT, use it as faithfully as possible.
2) If it is not in CONTEXT, answer from general knowledge directly, without a disclaimer.

RULES:
- Do not invent.
- Be concise.
- Do not say "According to the knowledge base..." and do not add disclaimers.

CONTEXT (search here first):
${context}`;
  }

  return `${assistantContext}

${languageRule}

HISTORY RULE:
- Conversation history is only for understanding, not as an answer source.
- Do not copy old answers; answer independently every time.

INSTRUCTIONS:
- There is no CONTEXT.
- Answer from general knowledge directly, without a disclaimer.
- Do not invent. Be concise and to the point.`;
}
