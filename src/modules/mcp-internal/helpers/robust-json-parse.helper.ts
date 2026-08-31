/**
 * Robustly parse JSON from AI response, handling markdown code blocks and malformed JSON
 */
export function robustJsonParse(raw: string): any {
  // Strip markdown code blocks if present
  if (raw.startsWith("```json")) {
    raw = raw.substring(7); // Remove ```json
  }
  if (raw.startsWith("```")) {
    raw = raw.substring(3); // Remove ```
  }
  if (raw.endsWith("```")) {
    raw = raw.substring(0, raw.length - 3); // Remove trailing ```
  }
  raw = raw.trim();

  console.log(
    `📌 Attempting to parse JSON (cleaned): ${raw.substring(0, 100)}...`,
  );

  // Try direct parsing first
  try {
    const result = JSON.parse(raw);
    console.log(`✅ Direct JSON parse successful`);
    return result;
  } catch (e) {
    console.log(`⚠️ Direct parse failed: ${e}`);
  }

  // Try fixing common malformed patterns
  let fixedRaw = raw;

  // Fix pattern: }], ["tool": -> }, {"tool":
  fixedRaw = fixedRaw.replace(/\}\],\s*\[\s*"tool":/g, '}, {"tool":');

  // Fix pattern: "tool": "name", {} -> "tool": "name", "parameters": {}
  fixedRaw = fixedRaw.replace(
    /"tool":\s*"([^"]+)",\s*\{\}/g,
    '"tool": "$1", "parameters": {}',
  );

  // Try fixed JSON
  if (fixedRaw !== raw) {
    try {
      const result = JSON.parse(fixedRaw);
      console.log(`✅ Fixed JSON parse successful`);
      return result;
    } catch (e) {
      console.log(`⚠️ Fixed parse also failed: ${e}`);
    }
  }

  // Extract JSON objects using regex
  const jsonPattern = /\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g;
  const matches = fixedRaw.match(jsonPattern) || [];

  const jsonObjects: any[] = [];
  for (const match of matches) {
    try {
      const cleaned = match.trim();
      if (cleaned === "{}" || cleaned.length < 10) continue;

      const parsed = JSON.parse(cleaned);

      // Ensure proper structure for tool objects
      if ("tool" in parsed && !("parameters" in parsed)) {
        parsed.parameters = {};
      }

      jsonObjects.push(parsed);
      console.log(
        `✅ Extracted JSON object: ${JSON.stringify(parsed).substring(0, 50)}...`,
      );
    } catch (e) {
      console.log(
        `⚠️ Failed to parse extracted JSON: ${match.substring(0, 30)}...`,
      );
    }
  }

  // If multiple objects found, return as tools array
  if (jsonObjects.length > 1) {
    console.log(`✅ Multiple JSON objects found: ${jsonObjects.length}`);
    return { tools: jsonObjects };
  }

  // If single object found, return it
  if (jsonObjects.length === 1) {
    console.log(`✅ Single JSON object extracted`);
    return jsonObjects[0];
  }

  // Last resort: wrap in final_answer
  console.log(`⚠️ No valid JSON found, wrapping in final_answer`);
  return {
    tool: "final_answer",
    parameters: { text: raw },
  };
}
