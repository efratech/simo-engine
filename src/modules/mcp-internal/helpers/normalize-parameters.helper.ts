import {
  normalizeDatetime,
  sanitizeParams,
} from 'src/common/helpers/datetime.helper';
import { fixRoleAlternation } from './fix-role-alternation.helper';

/**
 * Normalize date parameters in an object using normalizeDatetime()
 */
export function normalizeParameters(
  params: Record<string, any>,
): Record<string, any> {
  const dateFields = [
    'startDate',
    'dueDate',
    'endDate',
    'date',
    'validityStart',
    'validityEnd',
    'retentionPeriod',
    'issueDate',
    'registerDate',
    'solutionDate',
    'archiveDate',
    'archiveDateFrom',
    'archiveDateTo',
  ];
  const normalized: Record<string, any> = {};

  for (const [key, value] of Object.entries(params)) {
    try {
      // If it's a date field and has a value, normalize it
      if (dateFields.includes(key) && value) {
        normalized[key] = normalizeDatetime(value);
        console.log(`📅 Normalized ${key}: "${value}" → "${normalized[key]}"`);
      }
      // If it's a messages field, fix role alternation
      else if (key === 'messages' && Array.isArray(value) && value.length > 0) {
        normalized[key] = fixRoleAlternation(value);
        console.log(`🔧 Fixed role alternation in ${key} parameter`);
      } else {
        normalized[key] = value;
      }
    } catch (error) {
      console.warn(
        `⚠️ Failed to normalize ${key}: ${error}. Using original value.`,
      );
      normalized[key] = value;
    }
  }

  return sanitizeParams(normalized);
}

export function normalizeParameterValues(
  params: Record<string, any>,
  tool?: any,
): Record<string, any> {
  if (!tool?.parameters || !params) return params;

  const normalized = { ...params };

  for (const [paramName, definition] of Object.entries(
    tool.parameters as Record<string, any>,
  )) {
    if (!Object.prototype.hasOwnProperty.call(normalized, paramName)) continue;

    const allowedValues = getAllowedValues(definition);
    if (allowedValues.length === 0) continue;

    const currentValue = normalized[paramName];
    if (
      currentValue === null ||
      currentValue === undefined ||
      currentValue === ''
    ) {
      continue;
    }

    const aliases = getValueAliases(definition);
    const normalizedValue = Array.isArray(currentValue)
      ? normalizeAllowedValueArray(currentValue, allowedValues, aliases)
      : normalizeSingleAllowedValue(currentValue, allowedValues, aliases);

    if (
      normalizedValue !== undefined &&
      (!Array.isArray(normalizedValue) || normalizedValue.length > 0)
    ) {
      normalized[paramName] = normalizedValue;
      if (JSON.stringify(normalizedValue) !== JSON.stringify(currentValue)) {
        console.log(
          `Normalized '${tool.name}.${paramName}' value '${currentValue}' to '${normalizedValue}'`,
        );
      }
      continue;
    }

    if (definition.required) {
      throw new Error(
        `Invalid value for ${tool.name}.${paramName}. Allowed values: ${allowedValues.join(', ')}`,
      );
    }

    delete normalized[paramName];
    console.log(
      `Removed invalid optional value '${currentValue}' for '${tool.name}.${paramName}'`,
    );
  }

  return normalized;
}

function normalizeAllowedValueArray(
  values: any[],
  allowedValues: Array<string | number | boolean>,
  aliases: Record<string, string | number | boolean>,
): Array<string | number | boolean> | undefined {
  const normalizedValues = values
    .map((value) => normalizeSingleAllowedValue(value, allowedValues, aliases))
    .filter(isScalarAllowedValue);

  return normalizedValues.length > 0
    ? Array.from(new Set(normalizedValues))
    : undefined;
}

function getAllowedValues(definition: any): Array<string | number | boolean> {
  const candidates = [
    definition?.allowedValues,
    definition?.enumValues,
    definition?.enum,
    definition?.values,
  ];

  const values = candidates.find((candidate) => Array.isArray(candidate));
  return values ? values.filter(isScalarAllowedValue) : [];
}

function getValueAliases(
  definition: any,
): Record<string, string | number | boolean> {
  const aliases = {
    ...(definition?.aliases || {}),
    ...(definition?.valueAliases || {}),
    ...(definition?.enumAliases || {}),
  };

  return Object.fromEntries(
    Object.entries(aliases).filter(([, value]) => isScalarAllowedValue(value)),
  ) as Record<string, string | number | boolean>;
}

function normalizeSingleAllowedValue(
  value: any,
  allowedValues: Array<string | number | boolean>,
  aliases: Record<string, string | number | boolean>,
): string | number | boolean | undefined {
  const directMatch = allowedValues.find(
    (allowedValue) =>
      normalizeComparableValue(allowedValue) ===
      normalizeComparableValue(value),
  );
  if (directMatch !== undefined) return directMatch;

  const aliasMatch = Object.entries(aliases).find(
    ([alias]) =>
      normalizeComparableValue(alias) === normalizeComparableValue(value),
  );
  if (!aliasMatch) return undefined;

  const aliasValue = aliasMatch[1];
  return allowedValues.find(
    (allowedValue) =>
      normalizeComparableValue(allowedValue) ===
      normalizeComparableValue(aliasValue),
  );
}

function normalizeComparableValue(value: any): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function isScalarAllowedValue(value: any): value is string | number | boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}
