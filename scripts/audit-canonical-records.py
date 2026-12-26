#!/usr/bin/env python3
"""Read-only, deterministic inventory of canonical question records and paper references."""
import collections, hashlib, json, pathlib, sys
ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(path): return json.loads((ROOT/path).read_text(encoding='utf-8'))
def digest(x): return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
question_files=sorted((ROOT/'data/questions').glob('*.json'))
records={}; collisions=[]; missing_ids=[]; per_file={}
for f in question_files:
    rel=f.relative_to(ROOT).as_posix(); value=load(rel)
    if not isinstance(value,list): continue
    per_file[rel]=len(value)
    for n,q in enumerate(value):
        if not isinstance(q,dict) or not isinstance(q.get('id'),str) or not q['id'].strip():
            missing_ids.append({'file':rel,'index':n});continue
        key=q['id']; record={'file':rel,'index':n,'sha256':digest(q)}
        if key in records: collisions.append({'id':key,'first':records[key],'duplicate':record})
        else: records[key]=record
index=load('data/papers/index.json'); paper_entries=index.get('papers',[])
paper_summaries=[]; issues=[]; seen_papers={}
for p in paper_entries:
    pid=p.get('paperId'); path=p.get('path')
    if pid in seen_papers: issues.append({'type':'duplicate_paper_id','paperId':pid})
    seen_papers[pid]=path
    if not isinstance(path,str) or not (ROOT/path).is_file():
        issues.append({'type':'missing_paper_file','paperId':pid,'path':path});continue
    paper=load(path); items=paper.get('questions',[])
    if not isinstance(items,list):
        issues.append({'type':'invalid_paper_questions','paperId':pid});continue
    positions=[]; unresolved=[]; malformed=[]
    for n,item in enumerate(items):
        if not isinstance(item,dict):malformed.append(n);continue
        positions.append(item.get('position'))
        qid=item.get('questionId')
        if not isinstance(qid,str) or qid not in records:unresolved.append({'position':item.get('position'),'questionId':qid})
    if malformed:issues.append({'type':'malformed_entries','paperId':pid,'indexes':malformed})
    if len(positions)!=len(set(map(str,positions))):issues.append({'type':'duplicate_positions','paperId':pid})
    if unresolved:issues.append({'type':'unresolved_question_references','paperId':pid,'count':len(unresolved),'examples':unresolved[:10]})
    paper_summaries.append({'paperId':pid,'path':path,'declaredQuestions':paper.get('totalQuestions'),'manifestQuestions':len(items),'unresolvedReferences':len(unresolved),'manifestSha256':digest(items),'positionSequenceSha256':digest(positions),'questionIdSequenceSha256':digest([i.get('questionId') if isinstance(i,dict) else None for i in items])})
manifest={'schemaVersion':1,'questionFiles':per_file,'canonicalRecordCount':len(records),'missingIds':missing_ids,'duplicateIds':collisions,'canonicalRecords':records,'indexedPaperCount':len(paper_entries),'auditedPaperCount':len(paper_summaries),'papers':paper_summaries,'issues':issues}
out=ROOT/'migration/CANONICAL_RECORD_MANIFEST.json'
if '--check' in sys.argv:
    if not out.exists() or load('migration/CANONICAL_RECORD_MANIFEST.json') != manifest:
        print('Canonical record or paper manifest drift detected',file=sys.stderr);sys.exit(1)
    print('Canonical record and paper integrity PASS');sys.exit(0)
out.write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n')
report=ROOT/'migration/CANONICAL_SCHEMA_AUDIT.md'
counts=collections.Counter(x['type'] for x in issues)
report.write_text('# Canonical record and original-paper audit (Batch 003)\n\n'
+'This is a read-only schema and referential audit. It does not establish correctness of answers, official provenance, or printed-paper fidelity.\n\n'
+f'- Canonical question files: {len(per_file)}; rows: {sum(per_file.values())}; unique IDs: {len(records)}.\n'
+f'- Missing/invalid IDs: {len(missing_ids)}; duplicate ID occurrences: {len(collisions)}.\n'
+f'- Indexed papers: {len(paper_entries)}; readable manifests: {len(paper_summaries)}.\n'
+f'- Paper manifest issues: {dict(counts)}.\n'
+f'- Total unresolved paper question references: {sum(p["unresolvedReferences"] for p in paper_summaries)}.\n\n'
+'## Observed schemas\n\nCanonical question JSON files are top-level arrays with `id`; paper index uses `papers` with `paperId` and `path`; individual paper manifests contain `questions` with `position`, `questionId` and often `optionOrder`. Other fields vary and are not normalised in this batch.\n\n'
+'## Important limitations\n\nSome paper references may legitimately resolve through legacy loaders or external sources not represented in `data/questions/*.json`. They are reported as unresolved, not automatically classified as broken. `totalQuestions` can differ from included manifest entries for incomplete papers. No existing records were modified.\n')
print(json.dumps({'questionRows':sum(per_file.values()),'uniqueIds':len(records),'duplicateIds':len(collisions),'papers':len(paper_summaries),'issues':dict(counts),'unresolvedRefs':sum(p['unresolvedReferences'] for p in paper_summaries)}))
