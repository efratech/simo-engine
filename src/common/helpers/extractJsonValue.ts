export function extractValue(obj: any, key: string): any {
  if (!obj || typeof obj !== 'object') return undefined;
  if (key in obj) return obj[key];
  for (const value of Object.values(obj)) {
    if (typeof value === 'object' && value !== null) {
      const found = extractValue(value, key);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}
