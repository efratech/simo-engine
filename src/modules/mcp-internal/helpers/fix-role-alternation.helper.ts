/**
 * Fix message role alternation - ensure messages alternate between user/assistant.
 */
export function fixRoleAlternation(messages: any[]): any[] {
  if (!messages || messages.length < 2) {
    return messages;
  }

  const fixed: any[] = [];
  let lastRole: string | null = null;

  for (const msg of messages) {
    const currentRole = msg.get?.('role') || msg.role || 'user';

    if (currentRole === lastRole) {
      fixed[fixed.length - 1] = msg;
      console.log(
        `Replaced consecutive ${currentRole} message with latest`,
      );
      continue;
    }

    fixed.push(msg);
    lastRole = currentRole;
  }

  if (fixed.length !== messages.length) {
    console.log(
      `Fixed role alternation: ${messages.length} messages -> ${fixed.length} messages`,
    );
    for (let i = 0; i < fixed.length; i++) {
      const msg = fixed[i];
      const role = msg.get?.('role') || msg.role || 'unknown';
      const contentPreview = (
        msg.get?.('content') ||
        msg.content ||
        ''
      ).substring(0, 40);
      console.log(`   [${i}] ${role}: ${contentPreview}...`);
    }
  }

  return fixed;
}
