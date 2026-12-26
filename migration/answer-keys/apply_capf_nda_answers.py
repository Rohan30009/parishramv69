#!/usr/bin/env python3
"""Fill CAPF/NDA answers. Already applied. It ran once against the untouched 6.62 bank;
kept as the record of how the change was made. Do not run it again on this bank.
Official key first; clearly labelled best estimate where no official key was found;
rows whose scanned text is damaged stay out of use. Every change goes to the ledger."""
import csv, json, re
F='data/questions/prelims.json'
keys=json.load(open('migration/answer-keys/capf-nda-official-keys.json'))['papers']
bank=json.load(open(F,encoding='utf8'))
T=lambda x:re.sub(r'\s+',' ',x or '').strip()

FUSED='Two printed questions were joined during scanning, so the text and options do not belong together.'
FIGURE='Needs a table, figure or statement that is missing from the scanned text.'
MIXED='Text from a neighbouring question or a scanning error has corrupted the wording or options.'
hold={}
def H(reason,s):
    for i in s.split(): hold[i]=reason
H(FUSED,'capf-2015-q9 capf-2015-q14 capf-2015-q19 capf-2015-q36 capf-2015-q109 capf-2017-q72 capf-2017-q84 capf-2018-q30 capf-2018-q58 capf-2018-q83 capf-2023-q55 capf-2023-q113 capf-2023-q123 capf-2025-q119')
H(FIGURE,'capf-2015-q3 capf-2015-q70 capf-2015-q99 capf-2015-q116 capf-2015-q67 capf-2015-q72 capf-2015-q73 capf-2015-q79 capf-2017-q110 capf-2017-q111 capf-2017-q112 capf-2017-q116 capf-2023-q79 nda-2023-1-gat-q128 nda-2024-1-gat-q51 nda-2024-1-gat-q52 nda-2024-1-gat-q126 nda-2024-2-gat-q72')
H(MIXED,'capf-2015-q71 capf-2015-q77 capf-2016-q5 capf-2016-q30 nda-2022-2-gat-q110 nda-2023-1-gat-q58 nda-2023-1-gat-q66 nda-2023-1-gat-q82 nda-2023-1-gat-q87 nda-2023-1-gat-q93 nda-2023-1-gat-q96 nda-2023-1-gat-q132 nda-2023-1-gat-q134 nda-2024-1-gat-q82 nda-2024-1-gat-q112 nda-2024-1-gat-q130 nda-2024-2-gat-q63 nda-2024-2-gat-q123 nda-2025-1-gat-q114 nda-2025-2-gat-q51 nda-2025-2-gat-q53 nda-2025-2-gat-q55 nda-2025-2-gat-q60 nda-2025-2-gat-q61 nda-2025-2-gat-q66 nda-2025-2-gat-q91 nda-2025-2-gat-q104 nda-2025-2-gat-q112 nda-2025-2-gat-q113 nda-2025-2-gat-q116 nda-2025-2-gat-q123 nda-2025-2-gat-q129 nda-2025-2-gat-q136')
hold['capf-2018-q70']="UPSC's key says A (36th Amendment, 1975), but Sikkim became an Associate State through the 35th Amendment, 1974 (option C). Needs an owner decision."

# No official key found: reviewed one by one. None = earlier answer kept.
est={ # NDA 2022-II (76) and the last rows of 2024-II and 2023-II
 'nda-2022-2-gat-q58':('D','Statement 2 is wrong: waterways carry only a small share of cargo. Statements 1 and 3 hold.'),
 'nda-2022-2-gat-q73':('D','Nerve impulses depend on the movement of both sodium and potassium ions.'),
 'nda-2022-2-gat-q91':('D','Rocks made mostly of one mineral, such as marble and quartzite, are usually not foliated.'),
 'nda-2022-2-gat-q96':('D','Reconstructing maps of the Earth through geologic time is palaeogeography.'),
 'nda-2022-2-gat-q98':('A','The amplitude of a sound wave is expressed in units of pressure (or density).'),
 'nda-2022-2-gat-q108':('C','Vapour turning directly into a solid crust is deposition.'),
 'nda-2022-2-gat-q123':('A',"Alexander's army turned back at the Hyphasis (Beas) without crossing it."),
 'nda-2022-2-gat-q129':('A','The oceanic crust averages about 5 km, not 15 km, so statement 2 is wrong.'),
 'nda-2024-2-gat-q144':('B','The 2023 ASEAN-India Millet Festival was held in Jakarta, Indonesia.'),
 'nda-2024-2-gat-q145':('B','The heritage festival and the hydrogen bus flag-off were in New Delhi, so only statements 3 and 4 are correct.'),
}
both={'nda-2023-1-gat-q78':'A or C','nda-2025-2-gat-q58':'A or B'}
PLACE=re.compile(r'(Answer key unverified|unverified against|Provisional answer key|official key has not|flagged rather than guessed|not independently verified)',re.I)
NOEXPL='A worked explanation has not been written yet.'

rows=[]
def expl_for(q,lead):
    e=T(q.get('expl'))
    return lead+' '+NOEXPL if (not e or PLACE.search(e)) else lead+' '+e
for q in bank:
    if q.get('examGroup') not in ('capf','nda'): continue
    i,ex,n,st=q['id'],q['exam'],str(q['qnum']),q.get('answerStatus')
    before={k:q.get(k) for k in ('answer','answerStatus','qaStatus','expl')}
    method=src=''
    k=keys.get(ex); L=k['key'].get(n) if k else None
    flagged=q.get('qaStatus') in ('needs_source_review','review_candidate')
    if flagged or hold.get(i)==FUSED:
        if flagged: continue          # already held before this batch; untouched
        q['priorQAStatus']=q['qaStatus']; q['qaStatus']='needs_source_review'; q['qaReason']=hold[i]
        method='held: damaged source, answer not changed'
    elif st=='verified' and not (L and L in 'ABCD' and L!=q['answer']): continue
    elif L:
        src=k['title']
        cite=f"Source: {k['title']}, Q{n} ({k['hostedBy']})."
        if L=='X':
            q['answer'],q['answerStatus']='X','dropped'; q['expl']=f'UPSC cancelled this question, so it has no answer. {cite}'; method='official key: cancelled by UPSC'
        elif i in both:
            q['answer'],q['answerStatus']=L[0],'best_estimated'
            q['expl']=expl_for(q,f"UPSC accepted {both[i]} for this question. The app can store only one letter, so it is for practice and not scored. {cite}"); method=f'official key accepts {both[i]}; practice only'
        else:
            method='official key' if st!='verified' else 'official key replaced an earlier AI-inferred answer'
            q['answer'],q['answerStatus']=L,'official_verified'
            q['expl']=expl_for(q,f"Official answer: ({L}) {T(q['options'].get(L))}. {cite}")
        q['answerSource']=k['title']+' - '+k['url']
        if i in hold:
            q['priorQAStatus']=q['qaStatus']; q['qaStatus']='needs_source_review'; q['qaReason']=hold[i]; method+='; held, not usable yet'
    elif st in ('unverified','provisional'):
        L,why=est.get(i,(q['answer'],''))
        src='Best estimate, no official key found'
        if i in hold:
            q['priorQAStatus']=q['qaStatus']; q['qaStatus']='needs_source_review'; q['qaReason']=hold[i]; method='held: damaged source, answer not changed'
        else:
            assert L in 'ABCD',i
            q['answer'],q['answerStatus']=L,'best_estimated'; q['answerSource']='Best estimate by subject reasoning, 26 Dec 2026. No official UPSC key found.'
            q['expl']=f"Best estimated answer, not official: ({L}) {T(q['options'].get(L))}."+(' '+why if why else ' '+NOEXPL)
            method='best estimate'+(' (earlier answer changed)' if L!=before['answer'] else ' (earlier answer kept after review)')
    else: continue
    after={k:q.get(k) for k in before}
    assert after!=before,i
    rows.append([i,ex,n,before['answer'],before['answerStatus'],before['qaStatus'],after['answer'],after['answerStatus'],after['qaStatus'],method,src,k['url'] if (k and src and 'Best' not in src) else '',q.get('qaReason',''),before['expl']])
# Six UPSC CSE rows were missing their isUpsc flag, so they leaked into APSC-only pools.
for q in bank:
    if q.get('examGroup')=='upsc' and not q.get('isUpsc'):
        q['isUpsc']=True
        rows.append([q['id'],q['exam'],q['qnum'],q['answer'],q.get('answerStatus'),q.get('qaStatus'),q['answer'],q.get('answerStatus'),q.get('qaStatus'),'flag repair: isUpsc set to true; answer unchanged','','','',''])
open(F,'w',encoding='utf8').write(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
with open('docs/ledgers/2026-12-26-capf-nda-answers.csv','w',newline='',encoding='utf8') as f:
    w=csv.writer(f,lineterminator='\n'); w.writerow('id,exam,question_no,old_answer,old_status,old_qa,new_answer,new_status,new_qa,method,source,source_url,hold_reason,old_explanation'.split(',')); w.writerows(rows)
import collections
print(len(rows)); [print(v,k) for k,v in collections.Counter(re.sub(r'accepts .*?;','accepts two;',r[9]) for r in rows).most_common()]
