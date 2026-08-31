import * as vm from 'vm';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { resolveDynamicValue } from './resolve-dynamic-fields';

const placeholderRegex =
  /\$([a-zA-Z_][a-zA-Z0-9_-]*(?:\.[a-zA-Z_][a-zA-Z0-9_-]*)*)/g;

/**
 *evaluate a boolean expression (gateway condition / multi-instance completion
 *condition): resolve every `$ref` placeholder to its value, then evaluate the
 *resulting expression in a locked-down VM sandbox.
 */
export async function evaluateCondition(
  service: { prisma: PrismaService },
  params: { condition: string; token: WorkflowInstanceTokenWithInclude },
): Promise<boolean> {
  const { condition, token } = params;

  const matches = [...condition.matchAll(placeholderRegex)];
  const dynamicReferences = new Set(matches.map((m) => m[0]));

  let evalString = condition;
  for (const ref of dynamicReferences) {
    const value = await resolveDynamicValue(service, { value: ref, token });

    const resolved = value === ref || value === undefined ? null : value;

    evalString = evalString.replace(
      new RegExp(`\\${ref}`, 'g'),
      JSON.stringify(resolved),
    );
  }

  return !!safeEval(evalString);
}

function safeEval(code: string): any {
  const sandbox: any = {};
  const resultKey =
    'WORKFLOW_ENGINE_SAFE_EVAL_' + Math.floor(Math.random() * 1000000);
  sandbox[resultKey] = {};

  const clearContext = `
    (function() {
      Function = undefined;
      const keys = Object.getOwnPropertyNames(this).concat(['constructor']);
      keys.forEach((key) => {
        const item = this[key];
        if (!item || typeof item.constructor !== 'function') return;
        this[key].constructor = undefined;
      });
    })();
  `;

  const finalCode = clearContext + resultKey + '=' + code;
  vm.runInNewContext(finalCode, sandbox);
  return sandbox[resultKey];
}
