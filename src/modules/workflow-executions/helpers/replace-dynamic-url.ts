export async function replaceDynamicUrl(params: {
  method: string;
  url: string;
  fields: any;
}): Promise<string> {
  const { method, url, fields } = params;

  // if (method !== 'PUT' && method !== 'DELETE') {
  //   return url;
  // }

  if (!url.includes(':')) {
    return url;
  }

  const replacementId = replaceIdField(fields);

  if (!replacementId) {
    return url;
  }

  return url.replace(/(\/):\w+\b/, `$1${replacementId}`);
}

function replaceIdField(fields: Record<string, any>): string | null {
  for (const [key, value] of Object.entries(fields)) {
    if (
      value !== null &&
      value !== undefined &&
      String(value).length > 0 &&
      /(id|refUuid)/i.test(key)
    ) {
      // Convert to string to ensure the URL replacement works correctly
      return String(value);
    }
  }
  return null;
}
