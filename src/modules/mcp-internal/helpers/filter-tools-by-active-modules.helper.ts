export function filterToolsByActiveModules(
  allTools: any[],
  activeModules?: string[],
): any[] {
  // If no active modules specified, return all tools
  if (!activeModules || activeModules.length === 0) {
    console.log("📋 No active modules filter - returning all tools");
    return allTools;
  }

  console.log(
    `🔍 Filtering tools by active modules: ${activeModules.join(", ")}`,
  );
  const filtered = allTools.filter((tool) => {
    const toolModule = tool.module;

    // Always include final_answer (no module restriction)
    if (toolModule === null || toolModule === undefined) {
      return true;
    }

    // Include if module is in activeModules
    if (activeModules.includes(toolModule)) {
      return true;
    }

    console.log(`🚫 Excluding tool '${tool.name}' (module: '${toolModule}')`);
    return false;
  });

  console.log(
    `✅ Filtered: ${filtered.length} tools (from ${allTools.length} total)`,
  );
  return filtered;
}
