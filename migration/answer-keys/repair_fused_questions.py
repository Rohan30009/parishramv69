#!/usr/bin/env python3
"""Repairs questions whose scans joined two printed questions together. Already applied on 26 Dec 2026
to the 6.63 bank; kept as the record of how the change was made. Do not run it again on this bank.
Text is moved back to where it was printed. Nothing is invented: wording that had to come from outside
the bank is marked with its source, and what could not be rebuilt is withheld, not guessed."""
import csv, json, re
F='data/questions/prelims.json'
bank=json.load(open(F,encoding='utf8')); by={q['id']:q for q in bank}
T=lambda x:re.sub(r'\s+',' ',x or '').strip()
snap=lambda q:{k:json.loads(json.dumps(q.get(k))) for k in ('stem','options','answer','answerStatus','qaStatus','expl')}
before={}; notes={}; actions={}
def touch(i,action,note):
    before.setdefault(i,snap(by[i])); actions.setdefault(i,action); notes.setdefault(i,[]).append(note); return by[i]
def O(*v): return dict(zip('ABCD',v))
BOTH=O('Both the statements are individually true and Statement II is the correct explanation of Statement I','Both the statements are individually true but Statement II is not the correct explanation of Statement I','Statement I is true but Statement II is false','Statement I is false but Statement II is true')
NO='A worked explanation has not been written yet.'
def answer(q,new,why,keep=True):
    """Change an answer that came from the CDS book. Not official, so it is labelled as an estimate."""
    q['answer']=new; q['answerStatus']='best_estimated'; q['answerSource']='Best estimate, 26 Dec 2026: '+why
    old=T(q.get('expl')) if keep else ''
    q['expl']=f"Best estimated answer, not official: ({new}) {T(q['options'][new])}. {why}"+(' '+old if old else '')

# 1. The right options were still inside the question text: move them back.
def lift(i,options,cut,note='options moved back from the question text; the options of the next question removed',tidy=()):
    q=touch(i,'repaired',note); s=q['stem']; k=re.search(cut,s); assert k,i
    head=s[:k.start()]
    for o in options:                                  # every option must be present in the scanned text
        assert re.sub(r'\W','',o).lower() in re.sub(r'\W','',before[i]['stem']).lower(),(i,o)
    for a,b in tidy: assert a in head,(i,a); head=head.replace(a,b)
    q['stem']=T(head); q['options']=O(*options)
A=r'\s*\(a\)'
lift('cds-disha-physics-q63',('AC voltage into DC voltage','DC voltage into AC voltage','sinusoidal pulse into square pulse','None of the above'),A)
lift('cds-disha-chemistry-q110',('Carbon dioxide','Nitrogen dioxide','Carbon monoxide','Sulphur dioxide'),A)
lift('cds-disha-chemistry-q136',('Green','White','Red','Blue'),A)
lift('cds-disha-biology-q221',('biome','community','abiotic environment','ecosystem'),A)
lift('cds-disha-history-q13',('Quit India Movement, Non-Cooperation Movement, Civil Disobedience Movement','Non-Cooperation Movement, Civil Disobedience Movement, Quit India Movement','Quit India Movement, Civil Disobedience Movement, Non-Cooperation Movement','Non-Cooperation Movement, Quit India Movement, Civil Disobedience Movement'),A)
q=touch('cds-disha-history-q100','repaired','options moved back from the question text, where two place names had slipped a line; the options of the next question removed')
q['stem']='Which one among the following pairs is correctly matched?'
q['options']=O('The Second Battle of Tarain : Defeat of Jaichand of Kannauj by Muhammad of Ghori','The First Battle of Panipat : Defeat of Sikander Lodhi by Babur','The Battle of Chausa : Defeat of Humayun by Sher Shah','The Battle of Khanwa : Defeat of Rana Pratap by Akbar')
lift('cds-disha-history-q173',('Glucose','Fertilizer','Medicine','Sodium chloride'),A)
lift('cds-disha-history-q194',('Gujarat','Bengal','Kashmir','Punjab'),A)
lift('cds-disha-history-q237',('1 only','2 only','Both 1 and 2','Neither 1 nor 2'),A,tidy=(('using. the','using the'),))
lift('cds-disha-history-q297',('4 3 2 1','1 3 2 4','1 2 3 4','4 2 3 1'),r'\s*\(a\) A B C D')
by['cds-disha-history-q297']['stem']+=' A B C D'
lift('cds-disha-history-q325',('the head of the Provisional Government in Russia before the October Revolution','a close confidant of Lenin, with whose help the Czar was dethroned',"the head of the Czar's army",'an advisor of Joseph Stalin'),A)
lift('cds-disha-history-q330',('Henry Dundas','Alexander Reed','David Ricardo','Mountstuart Elphinstone'),A)
lift('cds-disha-geography-q49',('In the South Atlantic Ocean','In the Mediterranean Sea','In Ghana, a West African country','At Greenwich Observatory in England'),A)
lift('cds-disha-geography-q99',('Low pressure','Low humidity','High wind velocity','High temperature'),A)
lift('cds-disha-geography-q224',('North America and South America','Asia and Africa','Africa and South America','Europe and Asia'),A)
lift('cds-disha-geography-q317',('polar satellite','stationary satellite','geostationary satellite','INSAT'),A,tidy=(('ouwn','own'),))
lift('cds-disha-geography-q365',('1 only','2 and 3 only','1, 2 and 3','1 and 3 only'),A,tidy=(('Ma1awi','Malawi'),))
lift('cds-disha-geography-q470',('4 2 1 3','4 1 2 3','3 1 2 4','3 2 1 4'),A)
lift('cds-disha-polity-q106',('This right covers both child and adult illiteracy and therefore, universally guarantees education to all citizens of India','This right is a child right covering the age group of 6 to 14 years and becomes operational from the year 2015','This right has been taken from the British Constitution which was the first Welfare State in the world','This right has been given to all Indian children between the ages of 6 to 14 years under the 86th Constitutional Amendment Act'),A)
lift('cds-disha-gk-q119',('1 only','2 only','2 and 3 only','1,2 and 3'),A,tidy=(('Nobel peace Prize his contributions in','Nobel Peace Prize for his contributions in'),))
by['cds-disha-gk-q119']['options']['D']='1, 2 and 3'
lift('pre-2024-q88',('(i) only','(ii) only','(ii) and (iii) only','(i), (ii), (iii) and (iv)'),r'\s*\(A\)',tidy=(('Station(s)_ in','Station(s) in'),('Maitri . (ii) Bharati','Maitri (iii) Bharati')))

# 2. Match-the-list grids that had spilled across the options.
def grid(i,stem,opts,note='answer grid put back in order, one row per option'):
    q=touch(i,'repaired',note); q['stem']=stem; q['options']=O(*opts)
grid('cds-disha-geography-q179','Match the following List I (Region) A. Selvas B. Savannas C. Tundra D. Monsoon lands List II (Characteristic Vegetation) 1. Mosses and lichens 2. Epiphytes 3. Tropophytes 4. Grasses and trees Codes : A B C D',('3 1 4 2','3 4 1 2','2 4 1 3','2 1 4 3'))
grid('cds-disha-geography-q294','Match the following List I (Dam) A. Ukai dam B. Bhakra dam C. Nagarjuna Sagar dam D. Pandoh dam List II (River) 1. Beas 2. Krishna 3. Sutlej 4. Tapi (Tapti) Codes : A B C D',('1 3 2 4','1 2 3 4','4 3 2 1','4 2 3 1'))
grid('cds-disha-geography-q332','Match the following List I (Irrigation/Power Projects) A. Bhakra Nangal B. Dul Hasti C. Hirakud D. Tehri List II (River) 1. Bhagirathi 2. Mahanadi 3. Chandra 4. Sutlej Codes : A B C D',('4 2 3 1','4 3 2 1','1 3 2 4','1 2 3 4'))
grid('cds-disha-geography-q434','Match List-I with List-II and select the correct answer using the code given below the Lists : List-I (Place) A. Bongaigaon B. Koraput C. Pinjore D. Sirpur List-II (Industry) 1. Paper 2. Machine tools 3. Aircraft 4. Petrochemical Code : A B C D',('4 2 3 1','4 3 2 1','1 2 3 4','1 3 2 4'))
grid('cds-disha-geography-q133','Match the following List I (River) A. Ganga B. Son C. Godavari D. Krishna List II (Source) 1. Amarkantak 2. Gaumukh 3. Mahabaleshwar 4. Trimbakeshwar Codes : A B C D',('1 2 4 3','2 1 3 4','4 3 1 2','2 1 4 3'),'answer grid put back in order; a "5" in option A read as 3, the only number left')
q=touch('cds-disha-misc-q67','repaired','tail of the previous question removed (its first half was never scanned); second question kept')
q['stem']='Match the following List I A. M F Hussain B. Zakir Hussain C. Ulhas Kashalkar D. Yamini Krishnamurty List II 1. Tabla 2. Classical dance 3. Painting 4. Vocal classical Codes : A B C D'

# 3. Hints pages, lost words and stray text.
q=touch('cds-disha-polity-q339','repaired','a page of answer hints that had been scanned into the question removed')
q['stem']='Which of the following statements about the Ordinance-making power of the Governor is/are correct? 1. It is a discretionary power. 2. The Governor himself is not competent to withdraw the Ordinance at any time. Select the correct answer using the code given below.'; q['options']=O('1 only','2 only','Both 1 and 2','Neither 1 nor 2')
q=touch('cds-disha-economics-q141','repaired','a page of answer hints that had been scanned into the question removed')
q['stem']='Which of the following statements about the India Post Payments Bank (IPPB) is/are correct? 1. It has been incorporated as a Public Limited Company. 2. It started its operation by establishing two pilot branches at Hyderabad and Varanasi. Select the correct answer using the code given below.'
q=touch('cds-disha-chemistry-q60','repaired','four questions had been joined; this row keeps the one its answer belongs to, the others are recovered as new rows')
q['stem']='Which one of the following is not a periodic property i.e., does not show any trend on moving from one side to the other in the periodic table?'; q['options']=O('Atomic size','Valency','Radioactivity','Electronegativity')
q=touch('cds-disha-chemistry-q80','repaired','four questions had been joined; this row keeps the one its options belong to, the others are recovered as new rows')
q['stem']='Gypsum (CaSO4 . 2H2O) is added to clinker during cement manufacturing to'
q=touch('cds-disha-history-q328','repaired','options lost in scanning; restored from three public copies of the CDS (I) 2017 paper (testbook.com, edurev.in, prepp.in)')
q['options']=O('The All India Depressed Classes Association was formed in Nagpur with M. C. Rajah as its first elected President.','The All India Depressed Classes Association was not attended by Dr. B. R. Ambedkar in 1926.','Ambedkar resigned from the All India Depressed Classes Association and formed his own All India Depressed Classes Congress in 1930.','The All India Depressed Classes Association favoured Ambedkar’s demand for separate electorate for the depressed classes.')
q=touch('nda-2022-1-gat-q97','repaired','subscripts lost in scanning; restored from public copies of the NDA (I) 2022 paper (prepp.in, testbook.com) and checked by calculation')
q['stem']='Two resistors R₁ and R₂ arranged in parallel combination in an electrical closed circuit are made of the same material and of same thickness. If the length of R₂ is twice the length of R₁, then the total resistance R satisfies'; q['options']=O('3R = 2R₁','3R = 2R₂','2R = 3R₁','2R = 3R₂')
q=touch('nda-2022-1-gat-q63','repaired','text of question 64 removed from the options; topic corrected to the periodic table')
q['options']=O('Ne < Mg < N < Si','Si < N < Mg < Ne','Ne < N < Si < Mg','Mg < Ne < N < Si')
for k in ('microtopic','scienceParentId','scienceMicroId','scienceRecallModuleId'): 
    q['_old_'+k]=q[k]; q[k]=by['cds-disha-chemistry-q60'][k]
old63={k:q.pop('_old_'+k) for k in ('microtopic','scienceParentId','scienceMicroId','scienceRecallModuleId')}
q=touch('nda-2023-2-gat-q63','repaired','text of question 64 removed from the options')
q['options']=O('Evaporation of petrol','Dissolution of salt in water','Storing of oxygen gas under pressure in a gas cylinder','Burning of magnesium ribbon in air')
q=touch('pre-cce-2015-q59','repaired','scanned numerals corrected: option C is VIIth and option D is VIIIth; the marked answer (C) is unchanged')
q['options']['C']='VIIth Schedule'; q['options']['D']='VIIIth Schedule'
q=touch('capf-2019-q82','repaired','decimal points restored; 6 x 53 x 0.57 = 181.26')
q['options']=O('136.74','149.46','181.26','197.16')

# 4. Answers that do not survive the repair. Old values stay in the ledger.
answer(by['cds-disha-geography-q49'],'A','The equator and the prime meridian cross in the Gulf of Guinea, in the Atlantic; the book’s own explanation says the same.')
answer(by['cds-disha-biology-q221'],'D','A community together with its environment is an ecosystem; a biome is a large climatic region.',keep=False)
answer(by['cds-disha-gk-q119'],'D','Published solutions to CDS (I) 2016 (testbook.com, edurev.in) give 1, 2 and 3: his work paired new varieties with irrigation, fertilizers and pesticides.')
answer(by['cds-disha-misc-q67'],'A','Hussain was a painter, Zakir Hussain a tabla player, Kashalkar is a classical vocalist and Krishnamurty a dancer.',keep=False)
answer(by['cds-disha-history-q100'],'C','Sher Shah defeated Humayun at Chausa in 1539. Babur defeated Ibrahim Lodi, not Sikander, at Panipat.')
answer(by['cds-disha-chemistry-q80'],'A','Gypsum slows the setting of cement.')
by['cds-disha-history-q13']['expl']='The Non-Cooperation Movement (1920-22) came first, then the Civil Disobedience Movement (1930-34), then the Quit India Movement (1942).'
by['cds-disha-history-q328']['expl']=T(by['cds-disha-history-q328']['expl'])+' The Association did not support his demand for separate electorates.'

# 5. Cannot be rebuilt from what we have: withheld until the printed page is available.
MAP='The answer depends on a map that is missing from the scanned text.'
DUP='Two options are printed the same and both are right, so a student could be marked wrong. Needs the printed paper.'
for i,why in {'cds-disha-geography-q269':MAP,'cds-disha-geography-q285':MAP,'cds-disha-geography-q479':MAP,'pre-asst-architect-25-q69':DUP,'pre-ado-25-q43':DUP}.items():
    q=touch(i,'withheld',why); q['priorQAStatus']=q['qaStatus']; q['qaStatus']='needs_source_review'; q['qaReason']=why

# 6. Stray page footers such as "18 C-" and booklet codes.
FOOT=re.compile(r'\s*\b\d{1,3} C-(?= |$)'); TAIL=re.compile(r'\s*(?:\b\d{1,2}\s*’?\s*)?A\s*-?[-—–]+-?\s*GHY-F-BST.*$|\s*FWLB-F-GAI.*$')
KEEP3={'capf-2019-q24'}      # here the digit before the code is the option itself
for q in bank:
    if q.get('qaStatus') in ('needs_source_review','review_candidate'): continue
    i=q['id']; s=T(FOOT.sub('',q['stem'])) if FOOT.search(q['stem'] or '') else q['stem']
    o={k:('3' if i in KEEP3 and k=='D' else TAIL.sub('',FOOT.sub('',v))) if v and (FOOT.search(v) or TAIL.search(v)) else v for k,v in q['options'].items()}
    if s!=q['stem'] or o!=q['options']:
        assert all(T(v) for v in o.values()),i
        old=dict(q['options']); touch(i,'footer removed','stray page footer or booklet code removed'); q['stem']=s; q['options']=o
        for k in 'ABCD':
            if old[k]!=o[k] and old[k] and T(old[k]) in T(q.get('expl')): q['expl']=T(q['expl']).replace(T(old[k]),T(o[k]))
# explanations that quote an option must quote the repaired one
for i,b in before.items():
    q=by[i]
    for k in 'ABCD':
        a,c=T(b['options'].get(k)),T(q['options'].get(k))
        if a!=c and len(a)>6 and a in T(q.get('expl')): q['expl']=T(q['expl']).replace(a,c)
by['pre-2024-q88']['expl']=T(before['pre-2024-q88']['expl']).replace('Chaiduar','(ii) and (iii) only')
by['pre-cce-2015-q59']['expl']=T(before['pre-cce-2015-q59']['expl']).replace('(C) Vth Schedule','(C) VIIth Schedule')
by['nda-2022-1-gat-q97']['expl']=T(before['nda-2022-1-gat-q97']['expl']).replace('3R=2R,','3R = 2R₁')

# 7. Complete questions that existed only inside a damaged row become rows of their own.
TAX=('topic','topicShort','topicFull','topicSub','microtopic','stdTopic')
new=[]
def recover(i,n,host,like,stem,opts,ans,why,**extra):
    assert i not in by,i
    h=by[host]; base={k:h[k] for k in ('exam','examGroup','paperKey','isNda','isCce','isUpsc','isCds','isCapf','year','session','series','tbc','sourcePdf','assam') if k in h}
    l=by[like]; tax={k:v for k,v in l.items() if k in TAX or re.match(r'(history|geography|science|environment|economy|polity)(Parent|Micro|Secondary|Recall|Syllabus|Mapping)',k)}
    if like=='nda-2022-1-gat-q63': tax.update(old63)
    q={'id':i,**base,'qnum':n,**tax,'answer':ans,'stem':stem,'options':dict(opts),'answerStatus':'best_estimated','answerSource':'Best estimate, 26 Dec 2026. Question recovered from inside '+host+'.',
       'expl':f"Best estimated answer, not official: ({ans}) {T(opts[ans])}. {why}",'qaStatus':'structural_scan_pass','recoveredFrom':host}
    q.update(extra); by[i]=q; new.append((host,q))
S=lambda a,b:f'Statement I : {a} Statement II : {b}'
recover('cds-disha-history-q14',14,'cds-disha-history-q13','cds-disha-history-q13','‘The Musalman’, the handwritten daily newspaper in circulation since 1927, is published from which one of the following places?',O('Chennai','Hyderabad','Mysore','Lucknow'),'A','The Musalman is an Urdu daily published from Chennai, founded by Syed Azmatullah in 1927.')
recover('cds-disha-geography-q471',471,'cds-disha-geography-q470','upsc-pre-1738','‘Xeriscaping’ is a concept related to',O('landscaping related to save water','landscaping related to save soil','weathering of rock surface','All of the above'),'A','Xeriscaping is landscaping that needs little or no irrigation.')
recover('cds-disha-geography-q318',318,'cds-disha-geography-q317','cds-disha-geography-q448',S('Southern part of France is famous for wine making industry.','Southern part of France produces a variety of fruits due to Mediterranean climate.'),BOTH,'A','The Mediterranean climate suits grapes, the raw material of wine. Published solutions differ between (A) and (B).')
recover('cds-disha-gk-q120',120,'cds-disha-gk-q119','cds-disha-gk-q119','‘Citizenfour’, the 87th Academy Award winner in the category of documentary feature, is based on the life of',O('Abraham Lincoln','Albert Einstein','Edward Snowden','Laura Poitras'),'C','The film follows Edward Snowden; Laura Poitras directed it.')
recover('cds-disha-chemistry-q61',61,'cds-disha-chemistry-q60','cds-disha-chemistry-q80',S('During the setting of cement, the structure has to be cooled by spraying water.','The constituents of cement undergo hydration during setting of cement and it is an exothermic reaction.'),BOTH,'A','Hydration gives out heat, which is why water is sprayed.')
recover('cds-disha-chemistry-q60-r2',60,'cds-disha-chemistry-q60','cds-2025-2-q36',S('Superphosphate of lime can be assimilated by plants.','Superphosphate of lime is soluble in water.'),BOTH,'A','Plants take up phosphate dissolved in soil water.')
recover('cds-disha-chemistry-q60-r3',60,'cds-disha-chemistry-q60','cds-2025-2-q31',"The law enforcement agencies use a chemical test to approximate a person's blood alcohol level. The person undergoing the test blows into the mouthpiece of a bag containing sodium dichromate solution in acidic medium. A chemical reaction with ethanol changes the colour of the solution from",O('orange to green','orange to colourless','yellow to orange','colourless to orange'),'A','Ethanol reduces orange dichromate to green chromium(III).')
recover('cds-disha-chemistry-q81',81,'cds-disha-chemistry-q80','cds-disha-chemistry-q144',S('Oxides of sulphur and nitrogen present in high concentration in air are dissolved in rain drops.','Oxyacids of sulphur and nitrogen make rain water acidic.'),BOTH,'B','Both are true, but Statement II describes the result, not the reason the oxides dissolve.')
recover('cds-disha-chemistry-q80-r2',80,'cds-disha-chemistry-q80','cds-disha-chemistry-q80',S('On mixing with water, plaster of Paris hardens.','By combining with water, plaster of Paris is converted into gypsum.'),BOTH,'A','It sets hard because it turns back into gypsum.')
recover('cds-disha-chemistry-q80-r3',80,'cds-disha-chemistry-q80','cds-2025-2-q31',S('All liquids are conductors of electricity.','Under the condition of low pressure and high voltage, liquids can be made conducting.'),BOTH,'D','Only liquids with free ions or electrons conduct. Published solutions give (D).')
recover('nda-2023-2-gat-q64',64,'nda-2023-2-gat-q63','cds-2025-2-q31','Which one of the following metals does NOT react with cold water to liberate hydrogen gas?',O('Potassium','Iron','Calcium','Sodium'),'B','Iron reacts with steam, not with cold water.')
K=json.load(open('migration/answer-keys/nda-2022-1-official-key.json'))
assert K['key']['64']=='B' and K['key']['63']=='A' and K['key']['97']=='A'
recover('nda-2022-1-gat-q64',64,'nda-2022-1-gat-q63','nda-2022-1-gat-q63','The frequency of an alternating current is 3 Hz. It implies that',O('there are 6 cycles/s','there are 3 cycles/s','there are 2 cycles/s','there is only 1 cycle/s'),'B','',answerStatus='official_verified',answerSource=K['title']+' - '+K['url'],expl=f"Official answer: (B) there are 3 cycles/s. Source: {K['title']}, Q64 ({K['hostedBy']}). Frequency is the number of cycles each second.")

for host,q in reversed(new): bank.insert(next(n for n,x in enumerate(bank) if x['id']==host)+1,q)
assert len({q['id'] for q in bank})==len(bank)
open(F,'w',encoding='utf8').write(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
opt=lambda o:' | '.join(f'{k}. {T(v)}' for k,v in o.items())
rows=[[i,by[i]['exam'],by[i]['qnum'],actions[i],'; '.join(dict.fromkeys(notes[i])),b['answer'],by[i]['answer'],by[i].get('answerStatus') or '',T(b['stem']),T(by[i]['stem']),opt(b['options']),opt(by[i]['options']),T(b['expl'])] for i,b in before.items() if snap(by[i])!=b]
rows+=[[q['id'],q['exam'],q['qnum'],'recovered','new row; was hidden inside '+h,'',q['answer'],q['answerStatus'],'',q['stem'],'',opt(q['options']),''] for h,q in new]
listed=[r['id'] for r in csv.DictReader(open('docs/ledgers/possible-fused-questions.csv',encoding='utf8'))]
rows+=[[i,by[i]['exam'],by[i]['qnum'],'checked, no fault','question, options and answer read as sound; flagged only by pattern',by[i]['answer'],by[i]['answer'],by[i].get('answerStatus') or '',T(by[i]['stem']),T(by[i]['stem']),opt(by[i]['options']),opt(by[i]['options']),''] for i in listed if i not in before]
with open('docs/ledgers/2026-12-26-fused-question-repairs.csv','w',newline='',encoding='utf8') as f:
    w=csv.writer(f,lineterminator='\n'); w.writerow('id,exam,question_no,action,what_was_done,old_answer,new_answer,answer_status,old_stem,new_stem,old_options,new_options,old_explanation'.split(',')); w.writerows(rows)
import collections; print(collections.Counter(r[3] for r in rows),len(bank)); print('from your list:',collections.Counter(next(r[3] for r in rows if r[0]==i) for i in listed)); print('no fault:',[r[0] for r in rows if r[3].startswith('checked')])
