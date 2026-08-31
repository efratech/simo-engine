import { ToolDefinition } from 'src/common/types/mcp.types';

const ACCESS_DENIED_MESSAGE = 'Nu ai acces la acest modul.';
const ACTION_PREFIXES = [
  'add',
  'create',
  'delete',
  'edit',
  'get',
  'list',
  'remove',
  'update',
];

export function getInactiveModuleAccessMessage(
  message: string,
  allTools: ToolDefinition[],
  activeModules?: string[],
): string | null {
  if (!activeModules || activeModules.length === 0) return null;

  const activeModuleSet = new Set(activeModules.map(normalizeText));
  const inactiveModules = buildModuleSearchIndex(allTools).filter(
    (moduleIndex) => !activeModuleSet.has(moduleIndex.module),
  );

  if (inactiveModules.length === 0) return null;

  const messageTokens = tokenize(message);
  if (messageTokens.length === 0) return null;

  const matchedModule = inactiveModules.find((moduleIndex) =>
    moduleIndex.labels.some((label) => isLabelMentioned(label, messageTokens)),
  );

  return matchedModule ? ACCESS_DENIED_MESSAGE : null;
}

function buildModuleSearchIndex(tools: ToolDefinition[]) {
  const index = new Map<string, Set<string>>();

  for (const tool of tools) {
    if (!tool.module) continue;

    const moduleName = normalizeText(tool.module);
    if (!index.has(moduleName)) index.set(moduleName, new Set());

    const labels = index.get(moduleName)!;
    addLabels(labels, tool.module);
    addLabels(labels, getEntityNameFromToolName(tool.name));
    addLabels(labels, tool.description);

    for (const parameter of Object.values(tool.parameters || {})) {
      addLabels(labels, parameter.description);
    }
  }

  return Array.from(index.entries()).map(([module, labels]) => ({
    module,
    labels: Array.from(labels).filter((label) => label.length >= 3),
  }));
}

function getEntityNameFromToolName(toolName: string): string {
  const words = tokenize(toolName);
  const entityWords = words.filter((word) => !ACTION_PREFIXES.includes(word));

  return entityWords.length > 0 ? entityWords.join(' ') : words.join(' ');
}

function addLabels(labels: Set<string>, value?: string | null) {
  for (const token of tokenize(value || '')) {
    labels.add(token);
    labels.add(singularize(token));
  }

  const normalized = normalizeText(value || '').trim();
  if (normalized) labels.add(normalized);
}

function isLabelMentioned(label: string, messageTokens: string[]): boolean {
  const labelTokens = tokenize(label);
  if (labelTokens.length === 0) return false;

  if (labelTokens.length === 1) {
    const labelToken = labelTokens[0];

    return messageTokens.some(
      (messageToken) =>
        messageToken === labelToken ||
        singularize(messageToken) === labelToken ||
        isPrefixMatch(messageToken, labelToken) ||
        isCloseMatch(messageToken, labelToken),
    );
  }

  const labelText = labelTokens.join(' ');
  const messageText = messageTokens.join(' ');
  return messageText.includes(labelText);
}

function isPrefixMatch(messageToken: string, labelToken: string): boolean {
  return labelToken.length >= 4 && messageToken.startsWith(labelToken);
}

function isCloseMatch(messageToken: string, labelToken: string): boolean {
  if (labelToken.length < 5) return false;
  if (Math.abs(messageToken.length - labelToken.length) > 2) return false;

  return levenshteinDistance(messageToken, labelToken) <= 1;
}

function splitIdentifier(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ');
}

function tokenize(value: string): string[] {
  return normalizeText(splitIdentifier(value))
    .split(/[^a-z0-9]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function singularize(value: string): string {
  if (value.endsWith('ies') && value.length > 4) {
    return `${value.slice(0, -3)}y`;
  }

  if (value.endsWith('s') && value.length > 3) {
    return value.slice(0, -1);
  }

  return value;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function levenshteinDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  const current = Array(right.length + 1).fill(0);

  for (let i = 1; i <= left.length; i++) {
    current[0] = i;

    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + cost,
      );
    }

    for (let j = 0; j <= right.length; j++) {
      previous[j] = current[j];
    }
  }

  return previous[right.length];
}
