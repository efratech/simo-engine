#!/usr/bin/env node
// Scaffold a new NestJS module following the simo-engine structure.
//
// Usage:  node scripts/create-module.js <module-name> [--route <route-prefix>]
// Examples:
//   node scripts/create-module.js notifications
//   node scripts/create-module.js audit-log --route audit

const fs = require('fs');
const path = require('path');

// ─── args ────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const moduleNameRaw = args[0];
const routeIdx = args.indexOf('--route');
const routePrefix = routeIdx !== -1 ? args[routeIdx + 1] : null;

if (!moduleNameRaw) {
  console.error(
    'Usage: node scripts/create-module.js <module-name> [--route <route-prefix>]',
  );
  console.error(
    'Example: node scripts/create-module.js notifications --route notifications',
  );
  process.exit(1);
}

if (!/^[a-z][a-z0-9-]*$/.test(moduleNameRaw)) {
  console.error(
    'Module name must be lowercase kebab-case (e.g. "notifications", "audit-log")',
  );
  process.exit(1);
}

// ─── derived names ───────────────────────────────────────────────────────────

const moduleName = moduleNameRaw; // e.g. audit-log
const pascal = toPascal(moduleName); // e.g. AuditLog
const className = `${pascal}Module`; // AuditLogModule
const serviceClass = `${pascal}Service`;
const controllerClass = `${pascal}Controller`;
const dtoPrefix = pascal;

const MODULES_DIR = path.join(__dirname, '..', 'src', 'modules', moduleName);

// ─── helpers ─────────────────────────────────────────────────────────────────

function toPascal(str) {
  return str
    .split(/[-_]/)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');
}

function toCamel(str) {
  const p = toPascal(str);
  return p.charAt(0).toLowerCase() + p.slice(1);
}

function write(relPath, content) {
  const abs = path.join(MODULES_DIR, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (fs.existsSync(abs)) {
    console.warn(`  [skip]   ${abs} — already exists`);
    return;
  }
  fs.writeFileSync(abs, content, 'utf8');
  console.log(`  [create] src/modules/${moduleName}/${relPath}`);
}

// ─── templates ───────────────────────────────────────────────────────────────

const moduleFile = `\
import { Module } from '@nestjs/common';
import { ${serviceClass} } from './services/${moduleName}.service';
import { ${controllerClass} } from './controllers/${moduleName}.controller';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [${controllerClass}],
  providers: [${serviceClass}],
  exports: [${serviceClass}],
})
export class ${className} {}
`;

const controllerFile = `\
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ${serviceClass} } from '../services/${moduleName}.service';
import { Create${dtoPrefix}Dto, Update${dtoPrefix}Dto, Get${dtoPrefix}ByIdDto } from '../dto/${moduleName}.dto';

@Controller()
export class ${controllerClass} {
  constructor(private readonly ${toCamel(moduleName)}Service: ${serviceClass}) {}

  @Get()
  async getAll() {
    try {
      return this.${toCamel(moduleName)}Service.getAll();
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':id')
  async getById(@Param() params: Get${dtoPrefix}ByIdDto) {
    try {
      return this.${toCamel(moduleName)}Service.getById(params.id);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post()
  async create(@Body() body: Create${dtoPrefix}Dto) {
    try {
      return this.${toCamel(moduleName)}Service.create(body);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Put(':id')
  async update(@Param() params: Get${dtoPrefix}ByIdDto, @Body() body: Update${dtoPrefix}Dto) {
    try {
      return this.${toCamel(moduleName)}Service.update(params.id, body);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Delete(':id')
  async remove(@Param() params: Get${dtoPrefix}ByIdDto) {
    try {
      return this.${toCamel(moduleName)}Service.remove(params.id);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
`;

const serviceFile = `\
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Create${dtoPrefix}Dto, Update${dtoPrefix}Dto } from '../dto/${moduleName}.dto';

@Injectable()
export class ${serviceClass} {
  constructor(private readonly prisma: PrismaService) {}

  private readonly logger = new Logger(${serviceClass}.name);

  async getAll() {
    // TODO: replace with actual Prisma model
    // return this.prisma.${toCamel(moduleName)}.findMany();
    throw new Error('Not implemented');
  }

  async getById(id: number) {
    // const record = await this.prisma.${toCamel(moduleName)}.findUnique({ where: { id } });
    // if (!record) throw new NotFoundException(\`${pascal} \${id} not found\`);
    // return record;
    throw new Error('Not implemented');
  }

  async create(data: Create${dtoPrefix}Dto) {
    // return this.prisma.${toCamel(moduleName)}.create({ data });
    throw new Error('Not implemented');
  }

  async update(id: number, data: Update${dtoPrefix}Dto) {
    // return this.prisma.${toCamel(moduleName)}.update({ where: { id }, data });
    throw new Error('Not implemented');
  }

  async remove(id: number) {
    // return this.prisma.${toCamel(moduleName)}.delete({ where: { id } });
    throw new Error('Not implemented');
  }
}
`;

const dtoFile = `\
import { IsInt, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class Get${dtoPrefix}ByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  id: number;
}

export class Create${dtoPrefix}Dto {
  @IsString()
  name: string;
}

export class Update${dtoPrefix}Dto {
  @IsString()
  @IsOptional()
  name?: string;
}
`;

// ─── patch app.module.ts ─────────────────────────────────────────────────────

function patchAppModule() {
  const appModulePath = path.join(__dirname, '..', 'src', 'app.module.ts');
  if (!fs.existsSync(appModulePath)) {
    console.warn('  [warn] src/app.module.ts not found — skip patch');
    return;
  }

  let src = fs.readFileSync(appModulePath, 'utf8');
  const importLine = `import { ${className} } from './modules/${moduleName}/${moduleName}.module';`;

  if (src.includes(importLine)) {
    console.log('  [skip patch] import already present in app.module.ts');
    return;
  }

  // Insert import after last import block
  const lines = src.split('\n');
  let lastImportIdx = -1;
  lines.forEach((l, i) => {
    if (l.startsWith('import ')) lastImportIdx = i;
  });
  if (lastImportIdx !== -1) lines.splice(lastImportIdx + 1, 0, importLine);
  src = lines.join('\n');

  // Insert into @Module imports array — find the last module entry before the RouterModule
  const routerPos = src.indexOf('RouterModule.register');
  if (routerPos !== -1) {
    // Find the line before RouterModule.register and insert after it
    const before = src.lastIndexOf('\n', routerPos);
    src = src.slice(0, before) + `\n    ${className},` + src.slice(before);
  }

  // Add RouterModule path entry if route prefix provided
  if (routePrefix) {
    const routerEntries = src.lastIndexOf("path: '/',\n        children: [");
    // Just add a comment placeholder — safe since router structure varies
    const hookPos = src.indexOf('// prettier-ignore');
    if (hookPos !== -1) {
      const lineEnd = src.indexOf('\n', hookPos);
      src =
        src.slice(0, lineEnd + 1) +
        `      // TODO: add RouterModule entry for ${className} with path '${routePrefix}'\n` +
        src.slice(lineEnd + 1);
    }
  }

  fs.writeFileSync(appModulePath, src, 'utf8');
  console.log('  [patch]  src/app.module.ts');
}

// ─── main ────────────────────────────────────────────────────────────────────

console.log(`\nScaffolding NestJS module: ${moduleName} (${pascal})\n`);

write(`${moduleName}.module.ts`, moduleFile);
write(`controllers/${moduleName}.controller.ts`, controllerFile);
write(`services/${moduleName}.service.ts`, serviceFile);
write(`dto/${moduleName}.dto.ts`, dtoFile);

patchAppModule();

const route = routePrefix || moduleName;
console.log(`
Done! Files created under src/modules/${moduleName}/:
  ${moduleName}.module.ts          ← NestJS @Module definition
  controllers/${moduleName}.controller.ts  ← GET / POST / PUT / DELETE handlers
  services/${moduleName}.service.ts        ← Business logic (fill in Prisma calls)
  dto/${moduleName}.dto.ts                 ← Validation DTOs

Next steps:
  1. Add the Prisma model to prisma/schema.prisma, then run: yarn prisma generate
  2. Fill in the Prisma calls in services/${moduleName}.service.ts
  3. Register the route in src/app.module.ts RouterModule:
       {
         path: '${route}',
         children: [{ path: '/', module: ${className} }],
       }
  4. Start the app: yarn start:dev
`);
