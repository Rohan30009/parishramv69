/** B079: read-only source audit. No fuzzy matching or inferred competency IDs. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const read = path => JSON.parse(readFileSync(join(root,path),'utf8'));
const subjects = ['mathematics','history','polity','geography','economics','science','environment','english','dilr'];
const taxonomy = subjects.map(subject => {
  const source = `data/taxonomy-v2/${subject}.json`;
  const data = read(source);
  const topics = Array.isArray(data.topics) ? data.topics : [];
  const microtopics = topics.flatMap(t => Array.isArray(t.microtopics) ? t.microtopics : []);
  const tier2 = Array.isArray(data.tier2_competencies) ? data.tier2_competencies : [];
  const ids = new Set([...tier2.map(c=>c.competency_id ?? c.id),...microtopics.flatMap(m=>m.tier2_competency_ids ?? [])].filter(Boolean));
  return { subject, source, status: data.status ?? null, topics:topics.length, microtopics:microtopics.length, distinctTier2Ids:ids.size };
});
const questionSources = ['prelims','assam_history','apsc_mains','upsc_mains'];
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const rows = questionSources.map(name => {
  const source=`data/questions/${name}.json`, raw=read(source);
  const questions=Array.isArray(raw) ? raw : isRecord(raw) ? Object.values(raw).filter(isRecord) : [];
  const withTopic=questions.filter(q=>typeof q.topic==='string' && q.topic.trim()).length;
  const withMicrotopic=questions.filter(q=>typeof q.microtopic==='string' && q.microtopic.trim()).length;
  const explicit=questions.filter(q=>Array.isArray(q.competencyIds) && q.competencyIds.length || Array.isArray(q.competency_ids) && q.competency_ids.length).length;
  return {source, rootShape:Array.isArray(raw)?'array':typeof raw, rootEntries:Array.isArray(raw)?raw.length:isRecord(raw)?Object.keys(raw).length:0, inspectedQuestionRecords:questions.length, topicLabels:withTopic, microtopicLabels:withMicrotopic, explicitCompetencyLinks:explicit, note:!Array.isArray(raw)?'Nested structure requires dedicated recursive coverage pass; do not interpret as full question count.':undefined};
});
const report={ auditVersion:'B079', method:'Exact explicit field inventory only; labels are NOT validated taxonomy IDs', taxonomy, questionSources:rows, limitations:['Topic and microtopic text labels do not establish a canonical taxonomy link.','No semantic, substring, or name-based matches are counted as validated competency mappings.','Nested question sources are not fully counted by this initial top-level inventory.']};
mkdirSync(join(root,'migration'),{recursive:true});
writeFileSync(join(root,'migration/TAXONOMY_COVERAGE_B079.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({taxonomy:taxonomy.length,questionSources:rows},null,2));
