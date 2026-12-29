import { writeFileSync } from 'node:fs';
import { docsPage } from '../src/docs-page.ts';
import { createOpenApi } from '../src/openapi.ts';
writeFileSync(new URL('../docs/openapi.json',import.meta.url),JSON.stringify(createOpenApi('development',true),null,2)+'\n');
writeFileSync(new URL('../docs/reference.html',import.meta.url),docsPage('development',true,true,true).html.replace(/[ \t]+$/gm,''));
console.log('Wrote docs/openapi.json and docs/reference.html');
