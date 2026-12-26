"""Second step after repair_fused_questions.py. Safe to run again.
Links recovered questions to their recall modules and flashcard mappings, and marks withheld ones as having no question card."""
import json,csv
P='data/questions/prelims.json'
B=json.load(open(P,encoding='utf8')); b={q['id']:q for q in B}
def save(p,d,compact=False,nl=False):
    open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,**(dict(separators=(',',':')) if compact else dict(indent=2)))+('\n' if nl else ''))
# Topic corrections: the first pass borrowed these from the neighbouring question.
b['cds-disha-history-q14'].update(topicSub='Modern Indian History',microtopic='Modern Indian History (General)',stdTopic='Modern India',historyParentId='HIS-T14',historyMicroId='HIS-M027',historyRecallModuleId='HIS-M027',historyMappingConfidence='medium')
b['cds-disha-geography-q318'].update(geographyParentId='GEO-T02',geographyParentTitle='Climatology & Atmospheric Phenomena',geographyMicroId='GEO-M010',geographyMicroTitle='Air Masses, Fronts, Cyclones & World Climatic Regions',geographyRecallModuleId='GEO-M010')
for i in ('cds-disha-chemistry-q61','cds-disha-chemistry-q80-r2'): b[i]['stdTopic']='Chemistry'
b['nda-2022-1-gat-q64']['topicSub']='Physics — Electricity, Magnetism & Modern'
save(P,B,nl=True)

KEYS={'history':'historyRecallModuleId','geography':'geographyRecallModuleId','science':'scienceRecallModuleId','environment':'environmentRecallModuleId'}
touched=[i for i,q in b.items() if q.get('recoveredFrom')]+['nda-2022-1-gat-q63']
def nltail(p): return open(p,encoding='utf8').read().endswith('\n')
ip='data/recall/index.json'; it=nltail(ip); index=json.load(open(ip,encoding='utf8'))
for s,key in KEYS.items():
    p=f'data/recall/{s}.json'; t=nltail(p); d=json.load(open(p,encoding='utf8'))
    for root in (d,index[s]):
        for i in touched:
            want=b[i].get(key)
            for mid,m in root['modules'].items():
                a=m['associated_question_ids']
                if i in a and mid!=want: a.remove(i); m['question_count']-=1; root['total_mapped_questions']-=1
                elif i not in a and mid==want: a.append(i); m['question_count']+=1; root['total_mapped_questions']+=1
    save(p,d,s=='science',t)
save(ip,index,nl=it)

withheld=[r['id'] for r in csv.DictReader(open('docs/ledgers/2026-12-26-fused-question-repairs.csv',encoding='utf8')) if r['action']=='withheld']
for s,topic,new in (('history','ii','cds-disha-history-q14'),('geography','iii','cds-disha-geography-q318'),('economy','v',None)):
    p=f'data/flashcards/{s}-question-mappings.json'; t=nltail(p); d=json.load(open(p,encoding='utf8')); M=d['mappings']
    for i in withheld:
        if i in M and M[i]['eligible_question_card']:
            M[i].update(eligible_question_card=False,ineligible_reason='Question flagged for source or reconstruction review'); d['eligible_question_cards']-=1
    if new and new not in M:
        q=b[new]; mid=q[KEYS[s]]
        cards=[c['card_id'] for c in json.load(open(f'data/flashcards/{s}.json',encoding='utf8'))['cards'] if c['recall_module_id']==mid][:8]
        M[new]=dict(question_id=new,module_id=mid,parent_topic_id=q[s+'ParentId'],microtopic_id=mid,eligible_question_card=True,ineligible_reason=None,mapping_level='module_fallback',recommended_concept_card_ids=cards,answer_key_status='best_estimated')
        d['eligible_question_cards']+=1; d['total_questions']+=1; d['fallback_mappings']+=1
    save(p,d,nl=t)
