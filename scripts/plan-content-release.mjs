#!/usr/bin/env node
/** B086: deterministic, read-only release plan. Never modifies live content. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/plan-content-release.mjs <candidate.json>'); process.exit(2); }
const absolute = path.resolve(file);
const validation = spawnSync(process.execPath, [path.join(root,'scripts/validate-content-package.mjs'),absolute], { encoding:'utf8' });
let preflight;
try { preflight = JSON.parse(validation.stdout); } catch { console.error(validation.stderr || validation.stdout || 'Preflight unavailable'); process.exit(2); }
if (!preflight.valid || validation.status !== 0) { console.log(JSON.stringify({stage:'REJECTED',preflight},null,2)); process.exit(1); }
const candidate = JSON.parse(fs.readFileSync(absolute,'utf8'));
const digest = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const baselineFiles = ['data/questions/prelims.json','data/questions/assam_history.json','data/questions/upsc_mains.json','data/papers/index.json'];
const baseline = baselineFiles.map(relativePath => ({path:relativePath,sha256:digest(path.join(root,relativePath))}));
const ids = a => (a||[]).map(x => x.id || x.paperId || x.examId);
const plan = {
 schemaVersion:1, stage:'PLAN_ONLY_NOT_APPROVED', candidateSha256:digest(absolute),
 counts:preflight.counts, questionIds:ids(candidate.questions), paperIds:ids(candidate.papers), examIds:ids(candidate.exams),
 baseline, preflightLimitations:['Nested APSC Mains and auxiliary banks are not exhaustively checked','Academic correctness, official answer keys and competency tagging are not verified','No runtime importer or automatic rollback is implemented'],
 releaseStages:[
  {stage:'REVIEW',required:'Human academic and identity approval, including nested-bank collision review'},
  {stage:'SNAPSHOT',required:'Copy complete current deployment and student-state backup; record hashes before any mutation'},
  {stage:'STAGE',required:'Prepare new content in an isolated branch; never overwrite existing IDs or reorder papers'},
  {stage:'VERIFY',required:'Validate academic answers, references, TypeScript build, browser workflows and persistence compatibility'},
  {stage:'RELEASE',required:'Deploy approved immutable artifact; retain prior release and rollback instructions'},
  {stage:'ROLLBACK',required:'Restore previous deployment artifact; do not overwrite newer student activity'}
 ],
 rollback:{strategy:'REDEPLOY_PREVIOUS_IMMUTABLE_ARTIFACT', studentState:'PRESERVE_EXISTING_AND_NEWER_STUDENT_STATE', automatic:false}
};
console.log(JSON.stringify(plan,null,2));
