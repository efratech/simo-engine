/**
 * Generate a friendly, formatted response for tool results (matches Python MCP exactly)
 * Converts raw tool results into user-friendly markdown with clickable links
 */
export function generateAiFriendlyResponse(
  tool: string,
  result: any,
  linkPattern?: string,
): string {
  // Helper: build a frontend link using linkPattern or fallback
  const buildLink = (
    id: any,
    fallbackEntity: string,
    source?: Record<string, any>,
  ): string => {
    if (!id) return '';

    if (linkPattern) {
      const values = { ...(source || {}), id };
      const link = linkPattern.replace(/\{([^}]+)\}/g, (match, key) => {
        const value = key.split('.').reduce((current: any, segment: string) => {
          if (!current || typeof current !== 'object') return undefined;
          return current[segment];
        }, values);

        return value === undefined || value === null ? match : String(value);
      });

      if (!link.includes('{')) return link;
    }

    return `/${fallbackEntity}/${id}`;
  };

  try {
    console.log(`🎨 Formatting tool response: ${tool}`);
    console.log(
      `📦 Result type: ${typeof result}, is array: ${Array.isArray(result)}`,
    );

    if (typeof result === 'object' && result !== null) {
      console.log(`🔍 Result keys: ${Object.keys(result).join(', ')}`);
    }

    // Helper to safely get value with proper default (Python-like behavior)
    const getValue = (obj: any, key: string, defaultVal: string): string => {
      if (!obj || typeof obj !== 'object') return defaultVal;
      // Only use default if key doesn't exist (not if it's falsy)
      if (!(key in obj)) return defaultVal;
      const val = obj[key];
      return val && typeof val === 'string' && val.trim() ? val : defaultVal;
    };

    // Helper to get name/title from object (checks multiple fields)
    const getDisplayName = (obj: any, defaultVal: string = 'Item'): string => {
      if (!obj || typeof obj !== 'object') return defaultVal;
      // Check multiple possible field names in order
      const possibleFields = ['title', 'name', 'subject'];
      for (const field of possibleFields) {
        if (
          field in obj &&
          obj[field] &&
          typeof obj[field] === 'string' &&
          obj[field].trim()
        ) {
          return obj[field];
        }
      }
      return defaultVal;
    };

    const getDisplayItem = (obj: any): any => {
      if (!obj || typeof obj !== 'object') return obj;

      if (obj.newRegister && obj.newSeries) {
        return {
          ...obj.newRegister,
          name: obj.newSeries.name,
          series: obj.newSeries,
        };
      }

      if (obj.archive && obj.series) {
        return {
          ...obj.archive,
          name: obj.series.name || obj.archive.name,
          series: obj.series,
        };
      }

      if (obj.series && typeof obj.series === 'object') {
        return {
          ...obj,
          name: obj.series.name || obj.name,
        };
      }

      return obj;
    };

    const normalizeItems = (value: any): any[] => {
      if (!value) return [];
      if (Array.isArray(value)) return value;
      if (typeof value !== 'object') return [];

      const possibleCollections = [
        value.data,
        value.items,
        value.deleted,
        value.deletedItems,
        value.deletedRows,
        value.results,
      ];

      for (const collection of possibleCollections) {
        if (Array.isArray(collection)) return collection;
      }

      const possibleSingleItems = [
        value.deletedRow,
        value.deletedItem,
        value.deletedRecord,
        value.item,
        value.record,
        value.data,
      ];

      for (const item of possibleSingleItems) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          return [item];
        }
      }

      return Object.keys(value).length > 0 ? [value] : [];
    };

    // Normalize camelCase to snake_case for pattern matching
    const normalizedTool = tool.replace(/([A-Z])/g, '_$1').toLowerCase();

    // === FINAL_ANSWER TOOL (Return as-is) ===
    if (tool === 'final_answer') {
      return typeof result === 'string' ? result : JSON.stringify(result);
    }

    // === OCR CREATE TOOL ===
    if (normalizedTool === 'create_ocr') {
      if (typeof result === 'object' && result !== null) {
        const ocrId = result.ocrId || result.id;
        const link = buildLink(ocrId, 'ocr', result);

        return link
          ? `Am creat si pornit OCR-ul pentru acest fisier: **[deschide OCR-ul](${link})**.`
          : 'Am creat si pornit OCR-ul pentru acest fisier.';
      }

      return 'Am creat si pornit OCR-ul pentru acest fisier.';
    }

    // === PUBLISH FORM VERSION TOOL ===
    if (normalizedTool === 'publish_form_version') {
      if (typeof result === 'object' && result !== null) {
        const formId = result.formId || result.id;
        const link = buildLink(formId, 'forms/manage', {
          ...result,
          id: formId,
        });

        return link
          ? `Am publicat formularul: **[${result.data.title || 'formularul'}](${link})**.`
          : 'Am publicat formularul.';
      }

      return 'Am publicat formularul.';
    }

    // === UPLOAD FILE TOOL (Success message with link) ===
    if (
      normalizedTool === 'upload_file' ||
      normalizedTool.startsWith('upload_')
    ) {
      if (typeof result === 'object' && result !== null) {
        const uploadedItem = getDisplayItem(result);
        const name = getDisplayName(uploadedItem, 'fisier');
        const link = buildLink(uploadedItem?.id, 'files', uploadedItem);
        return link
          ? `Am adaugat **[${name}](${link})** in fisierele tale.`
          : `Am adaugat **${name}** in fisierele tale.`;
      }

      return 'Am adaugat fisierul in fisierele tale.';
    }

    // === DELETE_* / REMOVE_* TOOLS (Simple success message) ===
    if (
      normalizedTool.startsWith('delete_') ||
      normalizedTool.startsWith('remove_')
    ) {
      const deletedItems = normalizeItems(result);
      const namedItems = deletedItems
        .map((item, i) => getDisplayName(getDisplayItem(item), `Item ${i + 1}`))
        .filter((name) => !/^Item \d+$/.test(name));

      if (namedItems.length === 1) {
        return `✅ Am sters **${namedItems[0]}**.`;
      }

      if (namedItems.length > 1) {
        const formattedItems = namedItems
          .map((name, i) => `${i + 1}. **${name}**`)
          .join('\n');
        return `✅ Am sters ${namedItems.length} elemente:\n\n${formattedItems}`;
      }

      return '✅ Sters cu succes!';
    }

    // === GET_ALL_* TOOLS (List with name links) ===
    if (
      normalizedTool.startsWith('get_all_') ||
      normalizedTool.startsWith('list_') ||
      (normalizedTool.startsWith('get_') && normalizedTool.endsWith('s'))
    ) {
      const dataList = Array.isArray(result)
        ? result
        : typeof result === 'object' &&
            result !== null &&
            'data' in result &&
            Array.isArray(result.data)
          ? result.data
          : null;

      if (dataList) {
        const total = result?.totalCount || dataList.length || 0;
        const displayItems = dataList;
        const entity = normalizedTool
          .replace('get_all_', '')
          .replace('list_', '')
          .replace(/^get_/, '')
          .replace(/_s$/, '');
        const formattedItems = displayItems
          .map((item: any, i: number) => {
            const displayItem = getDisplayItem(item);
            const name = getDisplayName(displayItem, `Item ${i + 1}`);
            const link = buildLink(displayItem?.id, entity, displayItem);
            return link
              ? `${i + 1}. **[${name}](${link})**`
              : `${i + 1}. **${name}**`;
          })
          .join('\n');
        return `📋 **Am gasit ${total} rezultate in total:**\n\n${formattedItems || 'Nu am gasit rezultate.'}`;
      }
      return typeof result === 'string'
        ? result
        : JSON.stringify(result, null, 2);
    }

    // === CREATE_* TOOLS (Success message with link) ===
    if (
      normalizedTool.startsWith('create_') ||
      normalizedTool.startsWith('add_')
    ) {
      if (typeof result === 'object' && result !== null) {
        const createdItem = getDisplayItem(result);
        const name = getDisplayName(createdItem, 'item');
        const entity = normalizedTool
          .replace('create_', '')
          .replace('add_', '');
        const link = buildLink(createdItem?.id, entity, createdItem);
        return link
          ? `✅ Am creat **[${name}](${link})**`
          : `✅ Am creat **${name}**`;
      }
      return '✅ Creat cu succes!';
    }

    // === DUPLICATE_* TOOLS (Success message with link to duplicated item) ===
    if (normalizedTool.startsWith('duplicate_')) {
      if (typeof result === 'object' && result !== null) {
        const duplicatedItem =
          result.template ||
          result.item ||
          result.record ||
          result.data ||
          result;
        const name = getDisplayName(duplicatedItem, 'item');
        const entity = normalizedTool.replace('duplicate_', '');
        const link = buildLink(duplicatedItem?.id, entity, duplicatedItem);
        return link
          ? `✅ Am duplicat **[${name}](${link})**`
          : `✅ Am duplicat **${name}**`;
      }
      return '✅ Duplicat cu succes!';
    }

    // === UPDATE_* / EDIT_* TOOLS (Success message with link) ===
    if (
      normalizedTool.startsWith('update_') ||
      normalizedTool.startsWith('edit_')
    ) {
      if (typeof result === 'object' && result !== null) {
        const displayItem = getDisplayItem(result);
        const name = getDisplayName(displayItem, 'item');
        const entity = normalizedTool
          .replace('update_', '')
          .replace('edit_', '');
        const link = buildLink(displayItem?.id, entity, displayItem);
        return link
          ? `✅ Am actualizat **[${name}](${link})**`
          : `✅ Am actualizat **${name}**`;
      }
      return '✅ Actualizat cu succes!';
    }

    // === GET_*_BY_ID / GET_* (Single item) ===
    if (normalizedTool.startsWith('get_')) {
      if (typeof result === 'object' && result !== null) {
        const displayItem = getDisplayItem(result);
        const name = getDisplayName(displayItem, 'Item');
        const desc = getValue(displayItem, 'description', '');
        const descText = desc ? ` — ${desc}` : '';
        const entity = normalizedTool.replace('get_', '').replace('_by_id', '');
        const link = buildLink(displayItem?.id, entity, displayItem);
        return link
          ? `📋 **[${name}](${link})**${descText}`
          : `📋 **${name}**${descText}`;
      }
      return typeof result === 'string'
        ? result
        : JSON.stringify(result, null, 2);
    }

    // === FALLBACK (Return as string) ===
    console.warn(`⚠️ No handler found for ${tool}, returning raw result`);
    return typeof result === 'string'
      ? result
      : JSON.stringify(result, null, 2);
  } catch (error) {
    console.error('Error generating friendly response:', error, 'tool:', tool);
    return typeof result === 'string'
      ? result
      : JSON.stringify(result, null, 2);
  }
}
