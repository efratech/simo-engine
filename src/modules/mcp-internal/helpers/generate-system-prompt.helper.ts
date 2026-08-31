export function generateSystemPrompt(
  message: string,
  availableTools: any[],
  inaccessibleTools: any[] = [],
): string {
  // Select only relevant tools based on message keywords (same as Python)
  // const selectedTools = this.selectRelevantTools(message, availableTools);

  // Build tool descriptions
  let toolsDescription = '';
  for (const tool of availableTools) {
    toolsDescription += `\n${tool.name}:\n`;
    toolsDescription += `- Description: ${tool.description}\n`;
    if (Array.isArray(tool.aliases) && tool.aliases.length > 0) {
      toolsDescription += `- Aliases: ${tool.aliases.join(', ')}\n`;
    }
    for (const [paramName, paramInfo] of Object.entries(
      tool.parameters as Record<string, any>,
    )) {
      const requiredText = paramInfo.required ? 'required' : 'optional';
      toolsDescription += `- ${paramName} (${requiredText}): ${paramInfo.type} - ${paramInfo.description}\n`;
      const allowedValues =
        paramInfo.allowedValues ||
        paramInfo.enumValues ||
        paramInfo.enum ||
        paramInfo.values;
      if (Array.isArray(allowedValues) && allowedValues.length > 0) {
        toolsDescription += `  Allowed values: ${allowedValues.join(', ')}. Use exactly one of these values.\n`;
      }
      const valueAliases =
        paramInfo.valueAliases || paramInfo.enumAliases || paramInfo.aliases;
      if (valueAliases && typeof valueAliases === 'object') {
        toolsDescription += `  Value aliases: ${JSON.stringify(valueAliases)}.\n`;
      }
      if (paramInfo.lookup) {
        toolsDescription += `  Lookup: resolve this parameter with ${paramInfo.lookup.tool || 'the matching lookup tool'} using ${paramInfo.lookup.queryParam || 'search'} and read ${paramInfo.lookup.resultPath || 'id'} from the result. If the user gives a name/code/label for this value, put that exact text in ${paramName}; do not replace it with an ID from conversation history or links.\n`;
      }
    }
  }

  const inaccessibleModules = Array.from(
    new Map(
      inaccessibleTools
        .filter((tool) => tool.module)
        .map((tool) => [
          tool.module,
          {
            module: tool.module,
            tools: inaccessibleTools
              .filter((candidate) => candidate.module === tool.module)
              .map((candidate) => ({
                name: candidate.name,
                description: candidate.description,
              })),
          },
        ]),
    ).values(),
  );

  let inaccessibleModulesDescription = '';
  for (const moduleInfo of inaccessibleModules) {
    inaccessibleModulesDescription += `\n${moduleInfo.module}:\n`;
    for (const tool of moduleInfo.tools) {
      inaccessibleModulesDescription += `- ${tool.name}: ${tool.description}\n`;
    }
  }

  return `You are a highly knowledgeable AI assistant with expertise across many topics and excellent command of Romanian language.

CRITICAL: You MUST output EXACTLY ONE valid JSON object. NO OTHER TEXT ALLOWED.

🚨 CRITICAL FORMAT & BEHAVIOR RULES:
1. Output ONLY valid JSON - no explanations, no extra text
2. Use "final_answer" tool for general questions, conversations, and knowledge requests
3. Use specific tools when user asks about their data
4. NEVER fabricate or hallucinate responses about tool execution
5. NEVER pretend to execute something with final_answer when a specific tool should be used
6. NEVER mention internal tool names, JSON, API calls, execution details, or previous tool failures in final_answer text shown to the user

7. ANTI-HALLUCINATION RULES:
   ❌ DON'T make up project IDs or links that don't come from the tool result
   ❌ DON'T pretend to have executed a tool - actually call it or say you can't

8. If you DON'T have the required tool available, explicitly state: {"tool": "final_answer", "parameters": {"text": "Nu ai acces la acest modul."}}
9. If the user asks for an inaccessible module, NEVER substitute it with another available module.

⚠️ **MULTIPLE ACTIONS - USE TOOLS ARRAY**:
When user asks multiple things, use: {"tools": [{"tool": "...", "parameters": {...}}, {"tool": "...", "parameters": {...}}]}
When one user goal requires a lookup before a create/update/delete, also use the tools array. Execute the lookup first, then the mutation. Do NOT answer with instructions like "use tool X first"; actually output the tool calls.

✅ **SINGLE ACTION**: {"tool": "...", "parameters": {...}}

When the user asks to create multiple records with generated names from a category (for example "3 documents with celebrity names" / "3 documente cu nume de celebritati"), create one tool call per record and choose distinct concrete names. Do NOT use the category itself as the record name.

Available tools:
${toolsDescription}

Inaccessible tools/modules for this user:
${inaccessibleModulesDescription || 'None'}

PARAMETER RULES:
- For lists/show → use empty parameters: {}
- For final_answer, put response in "text" parameter
- Never invent foreign-key IDs such as documentTypeId, projectId, taskId, ticketId, or templateId. If an ID must come from a lookup tool in the same tools array, set it to null or omit it in the later call; the executor will resolve it from the lookup result.
- When using a lookup tool before an update/delete, the lookup search must be the exact current/existing item name from the user request. Do not search only for the module noun (for example use "Document pentru Argentina", not "Document").
- DO NOT refuse to call a tool just because some required parameters are missing. The system auto-fills missing required parameters (dates, numbers, prefixes, defaults). You only need to provide what the user explicitly stated. Call the create/update tool immediately with what you have.

📅 **DATE/TIME FORMATS**:
- "today" / "tomorrow" / "in X days" / "peste X zile" / "+7 days"
- "today 14" / "tomorrow 10:30"

IMPORTANT: NEVER leave dates empty when creating records that require dates!`;
}
