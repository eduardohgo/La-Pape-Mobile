'use strict';

// Read only the JUnit files produced by the real Node.js test runners.
// Never fabricate passing cases or expose credentials from application logs.
const fs = require('node:fs');
const path = require('node:path');

const reports = [
  { name: 'Backend', file: 'backend.xml' },
  { name: 'Frontend', file: 'frontend.xml' },
  { name: 'Integracion HTTP local', file: 'integracion.xml' },
];
const directory = path.resolve('reportes/ci');
fs.mkdirSync(directory, { recursive: true });
const rows = [];
let incomplete = false;
let total = { cases: 0, passed: 0, failed: 0, skipped: 0 };

function occurrences(xml, tag) {
  return [...xml.matchAll(new RegExp('<' + tag + '(?=[\\s>])', 'g'))].length;
}

for (const report of reports) {
  const file = path.join(directory, report.file);
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    rows.push({ ...report, state: 'NO GENERADO', cases: null });
    incomplete = true;
    continue;
  }
  const xml = fs.readFileSync(file, 'utf8');
  const cases = occurrences(xml, 'testcase');
  const failures = occurrences(xml, 'failure') + occurrences(xml, 'error');
  const skipped = occurrences(xml, 'skipped');
  if (!xml.includes('<testsuites') || cases === 0) incomplete = true;
  if (failures > 0) incomplete = true;
  const passed = Math.max(0, cases - failures - skipped);
  total.cases += cases;
  total.passed += passed;
  total.failed += failures;
  total.skipped += skipped;
  rows.push({ ...report, state: failures ? 'FALLAS' : cases ? 'GENERADO' : 'SIN CASOS',
    cases, passed, failures, skipped });
}

const lines = [
  '# CI — Pruebas de La Pape Mobile',
  '',
  'Los conteos se obtuvieron de los XML JUnit **generados realmente** en esta ejecucion.',
  'No se cuentan archivos locales que no formen parte del commit publicado.',
  '',
  '| Suite | Casos | Aprobados | Fallidos | Omitidos | Reporte |',
  '|---|---:|---:|---:|---:|---|',
];
for (const r of rows) {
  lines.push(r.cases === null
    ? `| ${r.name} | — | — | — | — | ${r.state}: ${r.file} |`
    : `| ${r.name} | ${r.cases} | ${r.passed} | ${r.failures} | ${r.skipped} | ${r.state}: ${r.file} |`);
}
lines.push(
  `| **Total** | **${total.cases}** | **${total.passed}** | **${total.failed}** | **${total.skipped}** | |`,
  '',
  incomplete ? '**Evidencia incompleta o pruebas fallidas.**' : '**Reportes de pruebas generados sin fallos registrados.**',
  'El resultado completo requiere tambien aprobar instalacion de dependencias, TypeScript, ESLint y cada paso de GitHub Actions.',
  '',
  'Las pruebas de integracion usan Express en loopback; no implican pruebas contra Neon ni contra servicios productivos.',
  ''
);
const markdown = lines.join('\n');
fs.writeFileSync(path.join(directory, 'resumen.md'), markdown, 'utf8');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown, 'utf8');
process.stdout.write(markdown + '\n');
if (incomplete) process.exitCode = 1;
