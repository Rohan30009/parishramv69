#!/usr/bin/env node
/** B085: non-mutating preflight for proposed question/paper/exam packages. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = v => typeof v === 'string' && v.trim().length > 0;
const issues = [];
const fail = (code, location) => issues.push({ code, location });
const load = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { fail('INVALID_JSON_OR_PATH', p); return null; } };
const input = process.argv[2];
if (!input) { console.error('Usage: node scripts/validate-content-package.mjs <candidate.json>'); process.exit(2); }
const candidate = load(path.resolve(input));
const prelims = load(path.join(root, 'data/questions/prelims.json'));
const assam = load(path.join(root, 'data/questions/assam_history.json'));
const upscMains = load(path.join(root, 'data/questions/upsc_mains.json'));
const index = load(path.join(root, 'data/papers/index.json'));
const knownQuestionIds = new Set();
for (const records of [prelims, assam, upscMains]) if (Array.isArray(records)) for (const record of records) if (str(record?.id)) knownQuestionIds.add(record.id);
const knownPaperIds = new Set(Array.isArray(index?.papers) ? index.papers.map(p => p.paperId).filter(str) : []);
const questions = Array.isArray(candidate?.questions) ? candidate.questions : [];
const papers = Array.isArray(candidate?.papers) ? candidate.papers : [];
const exams = Array.isArray(candidate?.exams) ? candidate.exams : [];
if (questions.length + papers.length + exams.length === 0) fail('EMPTY_PACKAGE', 'candidate');
if (!isObject(candidate) || candidate.schemaVersion !== 1) fail('INVALID_PACKAGE_VERSION', 'schemaVersion');
for (const key of ['questions', 'papers', 'exams']) if (candidate?.[key] !== undefined && !Array.isArray(candidate[key])) fail('INVALID_COLLECTION', key);
const newQuestionIds = new Set();
for (const [i, q] of questions.entries()) {
 const loc = `questions[${i}]`;
 if (!isObject(q) || !str(q.id)) { fail('MISSING_QUESTION_ID', loc); continue; }
 if (knownQuestionIds.has(q.id)) fail('EXISTING_QUESTION_ID', loc);
 if (newQuestionIds.has(q.id)) fail('DUPLICATE_CANDIDATE_QUESTION_ID', loc);
 newQuestionIds.add(q.id);
 if (!str(q.stem) && !str(q.text) && !str(q.question)) fail('MISSING_QUESTION_TEXT', loc);
 if (q.answer !== undefined && !str(q.answer)) fail('INVALID_ANSWER', loc);
}
const newPaperIds = new Set();
for (const [i, p] of papers.entries()) {
 const loc = `papers[${i}]`;
 if (!isObject(p) || !str(p.paperId)) { fail('MISSING_PAPER_ID', loc); continue; }
 if (knownPaperIds.has(p.paperId)) fail('EXISTING_PAPER_ID', loc);
 if (newPaperIds.has(p.paperId)) fail('DUPLICATE_CANDIDATE_PAPER_ID', loc);
 newPaperIds.add(p.paperId);
 if (!Array.isArray(p.questions) || !p.questions.length) { fail('EMPTY_PAPER', loc); continue; }
 const positions = new Set();
 for (const [j, ref] of p.questions.entries()) {
  const refLoc = `${loc}.questions[${j}]`;
  if (!isObject(ref) || !Number.isInteger(ref.position) || ref.position < 1 || !str(ref.questionId)) { fail('INVALID_PAPER_REFERENCE', refLoc); continue; }
  if (positions.has(ref.position)) fail('DUPLICATE_PAPER_POSITION', refLoc);
  positions.add(ref.position);
  if (!knownQuestionIds.has(ref.questionId) && !newQuestionIds.has(ref.questionId)) fail('UNRESOLVED_QUESTION_REFERENCE', refLoc);
 }
 if (positions.size && (Math.min(...positions) !== 1 || Math.max(...positions) !== positions.size)) fail('NONCONTIGUOUS_PAPER_POSITIONS', loc);
}
const examKeys = new Set();
for (const [i, exam] of exams.entries()) {
 const loc = `exams[${i}]`;
 if (!isObject(exam) || !str(exam.examId) || !str(exam.label)) { fail('INVALID_EXAM', loc); continue; }
 if (examKeys.has(exam.examId)) fail('DUPLICATE_CANDIDATE_EXAM', loc);
 examKeys.add(exam.examId);
}
const result = { valid: issues.length === 0, mode: 'DRY_RUN_ONLY', counts: { questions: questions.length, papers: papers.length, exams: exams.length }, issues };
console.log(JSON.stringify(result, null, 2));
process.exit(issues.length ? 1 : 0);
