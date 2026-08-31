#!/usr/bin/env node
// Delete a NestJS module scaffolded by create-module.js
//
// Usage:  node scripts/delete-module.js <module-name>
// Example: node scripts/delete-module.js notifications

const fs   = require('fs');
const path = require('path');
const readline = require('readline');

// ─── args ────────────────────────────────────────────────────────────────────

const moduleName = process.argv[2];

if (!moduleName) {
  console.error('Usage: node scripts/delete-module.js <module-name>');
  console.error('Example: node scripts/delete-module.js notifications');
  process.exit(1);
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function toPascal(str) {
  return str.split(/[-_]/).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('');
}

function confirm(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
}

// ─── paths ───────────────────────────────────────────────────────────────────

const pascal    = toPascal(moduleName);
const className = `${pascal}Module`;

const MODULE_DIR    = path.join(__dirname, '..', 'src', 'modules', moduleName);
const APP_MODULE    = path.join(__dirname, '..', 'src', 'app.module.ts');

// ─── main ────────────────────────────────────────────────────────────────────

(async () => {
  // Check module exists
  if (!fs.existsSync(MODULE_DIR)) {
    console.error(`Module not found: src/modules/${moduleName}`);
    process.exit(1);
  }

  console.log(`\nModule to delete: ${moduleName} (${pascal})`);
  console.log(`  Directory: src/modules/${moduleName}/`);
  console.log(`  Will also remove import and registration from src/app.module.ts\n`);

  const answer = await confirm('Are you sure? This cannot be undone. (yes/no): ');
  if (answer !== 'yes' && answer !== 'y') {
    console.log('Aborted.');
    process.exit(0);
  }

  // Delete module directory
  fs.rmSync(MODULE_DIR, { recursive: true, force: true });
  console.log(`\n  [delete] src/modules/${moduleName}/`);

  // Patch app.module.ts
  if (!fs.existsSync(APP_MODULE)) {
    console.warn('  [warn] src/app.module.ts not found — skip patch');
  } else {
    let src = fs.readFileSync(APP_MODULE, 'utf8');
    const before = src;

    // Remove import line
    src = src.replace(
      new RegExp(`\\nimport \\{ ${className} \\} from '[^']+';`, 'g'),
      ''
    );

    // Remove from imports array (handles trailing comma)
    src = src.replace(new RegExp(`\\n\\s*${className},?`, 'g'), '');

    if (src !== before) {
      fs.writeFileSync(APP_MODULE, src, 'utf8');
      console.log('  [patch]  src/app.module.ts — removed import and registration');
    } else {
      console.log('  [skip]   src/app.module.ts — nothing to remove');
    }
  }

  console.log(`\nDone! Module "${moduleName}" has been deleted.`);
  console.log('Remember to remove any RouterModule.register entry for this module manually if it was added.\n');
})();
