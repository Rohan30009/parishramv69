#!/usr/bin/env python3
"""Reads the solved SBI PO and NDA Mathematics PDFs and writes content/packs/<pack>/.

Usage: python3 tools/content/packs/extract.py <folder with the five PDFs>
Needs pdfplumber and pdfimages (poppler). Nothing is invented: every string comes from a PDF.
Questions, answer keys and explanations are written to separate files so that the exam screen
never has to load an answer.
"""
import collections, hashlib, json, pathlib, re, subprocess, sys, tempfile
import pdfplumber

ROOT = pathlib.Path(__file__).resolve().parents[3]
FOOTER = 45  # points from the bottom of the page
MARKER = re.compile(r'^(?:[IVX]{1,4}\.|\d{1,2}[.)]\s|\([ivx]+\)|[A-F]\.\s|\([A-Ea-e]\)\s+[A-Z]|Column\b|Note\b|Statements?\s*[:IV0-9]|Conclusions?\b|Quantity\b|•|\*)')


def reflow(lines):
    """Joins printed lines back into paragraphs. A break is kept only where the source clearly has one."""
    out = ''
    prev = None
    for ln in lines:
        text = ln['text'].strip()
        if not text:
            continue
        if prev is None:
            out = text
        else:
            gap = ln['top'] - prev['top']
            short = prev['x1'] < ln['right'] - 90
            ended = prev['text'].rstrip().endswith(('.', '?', '!', ':'))
            para = prev['page'] == ln['page'] and gap > 1.9 * ln['size']
            out += ('\n' if para or MARKER.match(text) or prev['text'].rstrip().endswith(':') or (short and ended) else ' ') + text
        prev = ln
    return out


def items_of(pdf_path, images_dir):
    """The document as one ordered stream of text lines, boxes, data tables and pictures."""
    subprocess.run(['pdfimages', '-png', str(pdf_path), str(images_dir / 'im')], check=True)
    pictures = sorted(images_dir.glob('im-*.png'))
    out, used = [], 0
    with pdfplumber.open(pdf_path) as pdf:
        for n, page in enumerate(pdf.pages, 1):
            page = page.dedupe_chars()
            found = page.find_tables()
            tables = []
            for t in found:
                rows = t.extract()
                if rows:
                    tables.append((t.bbox, rows))
            here = []
            for bbox, rows in tables:
                kind = 'box' if len(rows[0]) == 1 else 'table'
                here.append({'kind': kind, 'page': n, 'top': bbox[1], 'bottom': bbox[3],
                             'rows': [[(c or '').strip() for c in r] for r in rows]})
            for im in page.images:
                here.append({'kind': 'image', 'page': n, 'top': im['top'], 'file': pictures[used]})
                used += 1
            body = page.filter(lambda o: o.get('top', 0) < page.height - FOOTER)
            for ln in body.extract_text_lines(strip=True, return_chars=True):
                mid = (ln['top'] + ln['bottom']) / 2
                if any(b[1] - 1 <= mid <= b[3] + 1 and b[0] - 1 <= ln['x0'] <= b[2] for b, _ in tables):
                    continue
                first = ln['chars'][0]
                here.append({'kind': 'line', 'page': n, 'top': ln['top'], 'x0': ln['x0'], 'x1': ln['x1'],
                             'text': ln['text'], 'size': round(first['size'], 1), 'bold': 'Bold' in first['fontname'],
                             'chars': ln['chars'], 'right': page.width - 42})
            out += sorted(here, key=lambda x: x['top'])
    assert used == len(pictures), (pdf_path, used, len(pictures))
    return out


def option_columns(lines, mid=297):
    """SBI options are printed in one or two columns. Two columns are read one at a time."""
    two = any(re.match(r'^\([a-e]\)', ''.join(c['text'] for c in ln['chars'] if c['x0'] >= mid).strip()) for ln in lines)
    if not two:
        mid = 10_000
    options, current = {}, {'L': None, 'R': None}
    for ln in lines:
        parts = {'L': '', 'R': ''}
        for side in parts:
            chars = [c for c in ln['chars'] if (c['x0'] < mid) == (side == 'L')]
            text, prev = '', None
            for c in chars:
                if prev and c['x0'] - prev['x1'] > 1.6 and not text.endswith(' '):
                    text += ' '
                text += c['text']
                prev = c
            parts[side] = text.strip()
        for side, text in parts.items():
            if not text:
                continue
            m = re.match(r'^\(([a-e])\)\s*(.*)$', text)
            if m:
                current[side] = m.group(1).upper()
                assert current[side] not in options, ('option twice', ln['text'])
                options[current[side]] = m.group(2)
            else:
                assert current[side], ('option text without a letter', ln['text'])
                options[current[side]] += ' ' + text
    return [{'key': k, 'text': options[k].strip()} for k in sorted(options)]


def steps(text):
    """'1. Do this 2. Then that' becomes a list."""
    parts = re.split(r'(?:^|\s)(?=\d\.\s)', text.strip())
    return [re.sub(r'^\d\.\s*', '', p).strip() for p in parts if p.strip()]


def flat(s):
    return re.sub(r'\s+', ' ', s).strip()


def save_image(src, pack_dir):
    data = src.read_bytes()
    name = hashlib.sha256(data).hexdigest()[:16] + '.png'
    (pack_dir / 'img').mkdir(parents=True, exist_ok=True)
    (pack_dir / 'img' / name).write_bytes(data)
    return name


def table_block(rows):
    return {'type': 'table', 'head': [flat(c) for c in rows[0]], 'rows': [[flat(c) for c in r] for r in rows[1:]]}


def blocks_of(parts, pack_dir):
    out, run = [], []

    def close():
        if run:
            out.append({'type': 'text', 'text': reflow(run)})
            run.clear()
    for p in parts:
        if p['kind'] == 'line':
            run.append(p)
        else:
            close()
            if p['kind'] == 'image':
                out.append({'type': 'image', 'file': save_image(p['file'], pack_dir), 'alt': 'Chart from the source paper'})
            else:
                block = table_block(p['rows'])
                if p['kind'] == 'table':
                    # a table that runs over a page break repeats its heading
                    if out and out[-1]['type'] == 'table' and out[-1]['head'] == block['head']:
                        out[-1]['rows'] += block['rows']
                        continue
                    out.append(block)
    close()
    return without_table_copies(out)


def without_table_copies(blocks):
    """Some pages print a table's words as running text just before the table. The copy is dropped;
    nothing is removed unless it repeats the table word for word."""
    for text, table in zip(blocks, blocks[1:]):
        if text['type'] == 'text' and table['type'] == 'table':
            copy = flat(' '.join(table['head'] + [c for r in table['rows'] for c in r])).split()
            words = list(re.finditer(r'\S+', text['text']))
            if len(words) > len(copy) and [w.group() for w in words[-len(copy):]] == copy:
                text['text'] = text['text'][:words[-len(copy)].start()].rstrip()
    return blocks


SBI_SECTIONS = {'English Language': 'english', 'Quantitative Aptitude': 'quantitative', 'Reasoning Ability': 'reasoning'}
BOX_LABELS = [('CORRECT ANSWER:', 'correct'), ('PROVISIONAL ANSWER:', 'provisional'), ('ANSWER STATUS:', 'status'),
              ('ACADEMIC REVIEW:', 'review'), ('GUIDE ME:', 'guide'), ('GIVE ME A HINT:', 'hint'), ('SHOW SOLUTION:', 'solution')]


def sbi(pdf_path, pack_dir, paper_id):
    with tempfile.TemporaryDirectory() as tmp:
        items = items_of(pdf_path, pathlib.Path(tmp))
        section, questions, keys, stimuli, index_key = None, [], [], [], {}
        q = None
        stimulus = None
        state, parts, mode = None, None, 'front'
        last_label = None

        def finish():
            nonlocal q
            if not q:
                return
            # The options begin at the last "(a)" line: a question may quote its own "(a)" statements first.
            body = q.pop('body')
            starts = [i for i, x in enumerate(body) if x['kind'] == 'line' and re.match(r'^\(a\)', x['text'].strip())]
            assert starts, ('no options', q.get('id'))
            stem_parts, opts = body[:starts[-1]], body[starts[-1]:]
            assert all(x['kind'] == 'line' for x in opts), ('table or image inside options', q.get('id'))
            blocks = blocks_of(stem_parts, pack_dir)
            q['stem'] = '\n'.join(b['text'] for b in blocks if b['type'] == 'text')
            extra = [b for b in blocks if b['type'] != 'text']
            if extra:
                q['blocks'] = blocks
            q['options'] = option_columns(opts)
            box = q.pop('boxes')
            tail = q.pop('tail')
            m = re.search(r'Exam shortcut:(.*?)(?:Common mistake:(.*))?$', reflow(tail).replace('\n', ' '), re.S) if tail else None
            key = {'id': q['id'], 'answer': None, 'status': 'unresolved'}
            text = {k: flat(v) for k, v in box.items()}
            for label, status in (('correct', 'provisional'), ('provisional', 'review')):
                if label in text:
                    a = re.match(r'Option \(([A-E])\)', text[label])
                    assert a, (q['id'], text[label])
                    key['answer'] = a.group(1)
                    key['status'] = status
            if 'review' in text:
                key['reviewNote'] = text['review']
                if key['status'] == 'provisional':
                    key['status'] = 'review'
                s = re.search(r'Source option: ([A-E])', text['review'])
                if s:
                    key['sourceAnswer'] = s.group(1)
            key['guide'] = steps(text.get('guide', ''))
            key['hint'] = text.get('hint', '')
            key['solution'] = text.get('solution', '')
            if m:
                key['shortcut'] = flat(m.group(1))
                if m.group(2):
                    key['mistake'] = flat(m.group(2))
            questions.append(q)
            keys.append(key)
            q = None

        for it in items:
            if it['kind'] == 'table' and it['rows'][0][0] == 'Question / answer':
                for row in it['rows'][1:]:
                    for cell in row:
                        m = re.match(r'(\d+):\s*(\S+)', cell or '')
                        if m:
                            index_key[int(m.group(1))] = m.group(2)
                continue
            if it['kind'] == 'line':
                t = it['text'].strip()
                if t == 'Priority review register':
                    finish()
                    mode = 'end'
                    continue
                if mode == 'end':
                    continue
                m = re.match(r'^QUESTION (\d+) \| (.+)$', t)
                if m:
                    finish()
                    mode = 'q'
                    n = int(m.group(1))
                    q = {'number': n, 'section': section, 'subject': m.group(2).strip(), 'head': [], 'body': [], 'boxes': {}, 'tail': [], 'page': it['page']}
                    state, last_label = 'head', None
                    if stimulus and stimulus['_from'] <= n <= stimulus['_to']:
                        q['stimulusId'] = stimulus['id']
                    continue
                m = re.match(r'^Shared material \| Q(\d+)-Q(\d+)$', t)
                if m:
                    finish()
                    mode = 'stimulus'
                    stimulus = {'id': f'{paper_id}_STIM_Q{int(m.group(1)):03d}_Q{int(m.group(2)):03d}',
                                '_from': int(m.group(1)), '_to': int(m.group(2)), '_parts': []}
                    stimuli.append(stimulus)
                    continue
                if it['size'] > 10.5 and t in SBI_SECTIONS:
                    finish()
                    section, mode = SBI_SECTIONS[t], 'between'
                    continue
            if mode == 'stimulus':
                if it['kind'] == 'box':
                    raise AssertionError(('box inside shared material', it['rows']))
                stimulus['_parts'].append(it)
            elif mode == 'q' and q:
                if it['kind'] == 'line':
                    t = it['text'].strip()
                    labelled = next(((label, name) for label, name in BOX_LABELS if t.startswith(label)), None)
                    if state != 'head' and labelled:  # a label printed without a box around it
                        state, last_label = 'boxes', labelled[1]
                        q['boxes'][last_label] = t[len(labelled[0]):].strip()
                    elif state == 'head':
                        q['head'].append(t)
                        joined = ' '.join(q['head'])
                        m = re.search(r'(SBI_PO_PRE_\d{4}_\d\d_\d\d_S\d_Q\d{3})', joined.replace(' _', '_').replace('_ ', '_'))
                        if m:
                            q['id'] = m.group(1)
                            q['topic'] = joined.split('|')[0].strip()
                            del q['head']
                            state = 'stem'
                    elif state == 'stem':
                        q['body'].append(it)
                    elif t.startswith(('Exam shortcut:', 'Common mistake:')) or (state == 'tail' and it['size'] < 9):
                        state = 'tail'
                        q['tail'].append(it)
                    elif state in ('boxes', 'tail') and last_label:
                        q['boxes'][last_label] += ' ' + t
                    else:
                        raise AssertionError(('unexpected line', q.get('id'), t))
                elif it['kind'] == 'box':
                    state = 'boxes'
                    for row in it['rows']:
                        cell = row[0]
                        for label, name in BOX_LABELS:
                            if cell.startswith(label):
                                q['boxes'][name] = cell[len(label):].strip()
                                last_label = name
                                break
                        else:
                            assert last_label, ('box without a label', q.get('id'), cell)
                            q['boxes'][last_label] += ' ' + cell
                else:
                    assert state == 'stem', ('table or image after the answer', q.get('id'))
                    q['body'].append(it)
        finish()
        for s in stimuli:
            s['blocks'] = blocks_of(s.pop('_parts'), pack_dir)
            del s['_from'], s['_to']
        # The last page repeats every answer. It must agree with what was read question by question.
        by_number = {q['number']: k for q, k in zip(questions, keys)}
        disagreements = []
        for n, mark in sorted(index_key.items()):
            a = by_number[n]['answer']
            if mark in 'ABCDE' and mark != a:
                disagreements.append((n, mark, a))
        assert len(index_key) == 100 and not disagreements, (len(index_key), disagreements)
        return questions, keys, stimuli


NDA_HEADINGS = {'GUIDE ME': 'guide', 'HINT': 'hint', 'SOLUTION': 'solution', 'EXAM SHORTCUT': 'shortcut',
                'COMMON MISTAKE': 'mistake', 'ACADEMIC DISCREPANCY': 'review'}


def pipe_blocks(lines):
    """Lines written as 'a | b | c' are a table."""
    out, run, rows = [], [], []

    def close_text():
        if run:
            out.append({'type': 'text', 'text': reflow(run)})
            run.clear()

    def close_table():
        if rows:
            out.append(table_block(rows.copy()))
            rows.clear()
    for ln in lines:
        cells = [c.strip() for c in ln['text'].split(' | ')]
        if len(cells) > 2 or (rows and len(cells) == len(rows[0])):
            close_text()
            rows.append(cells)
        else:
            close_table()
            run.append(ln)
    close_text()
    close_table()
    return out


def nda(pdf_path, pack_dir, paper_id):
    with tempfile.TemporaryDirectory() as tmp:
        items = items_of(pdf_path, pathlib.Path(tmp))
    questions, keys, stimuli = [], [], []
    q = None
    state = None
    stimulus = None

    def finish():
        nonlocal q
        if not q:
            return
        sec = q.pop('_sec')
        topic = flat(reflow(sec['topic']))
        q['topic'], _, q['microtopic'] = [x.strip() if isinstance(x, str) else x for x in topic.partition(' / ')]
        blocks = pipe_blocks(sec['stem'])
        q['stem'] = '\n'.join(b['text'] for b in blocks if b['type'] == 'text')
        if any(b['type'] != 'text' for b in blocks):
            q['blocks'] = blocks
        q['options'] = [{'key': k, 'text': flat(reflow(v))} for k, v in sec['options'].items()]
        answer_line = sec['answer']
        key = {'id': q['id'], 'answer': None, 'status': 'unresolved'}
        m = re.match(r'^Derived answer: ([A-D])$', answer_line)
        c = re.match(r'^Candidate answer: ([A-D]) \(academic review required\)$', answer_line)
        if m:
            key.update(answer=m.group(1), status='provisional')
        elif c:
            key.update(answer=c.group(1), status='review')
        else:
            assert answer_line == 'Unresolved - no final answer', (q['id'], answer_line)
        if sec['review']:
            key['reviewNote'] = flat(reflow(sec['review']))
            if key['status'] == 'provisional':
                key['status'] = 'review'
        key['guide'] = steps(flat(reflow(sec['guide'])))
        key['hint'] = reflow(sec['hint'])
        key['solution'] = reflow(sec['solution'])
        for name in ('shortcut', 'mistake'):
            if sec[name]:
                key[name] = flat(reflow(sec[name]))
        questions.append(q)
        keys.append(key)
        q = None

    for it in items:
        assert it['kind'] == 'line', ('unexpected table or image in a mathematics paper', it['kind'], it['page'])
        t = it['text'].strip()
        m = re.match(r'^Q(\d+)-Q(\d+): Shared information$', t)
        if m:
            finish()
            stimulus = {'id': f'{paper_id}_STIM_Q{int(m.group(1)):03d}_Q{int(m.group(2)):03d}',
                        '_from': int(m.group(1)), '_to': int(m.group(2)), '_lines': []}
            stimuli.append(stimulus)
            state = 'stimulus'
            continue
        m = re.match(r'^Q(\d+)\.$', t)
        if m and it['bold']:
            finish()
            n = int(m.group(1))
            q = {'id': f'{paper_id}_Q{n:03d}', 'number': n, 'section': 'mathematics', 'subject': 'Mathematics', 'page': it['page'],
                 '_sec': {'topic': [], 'stem': [], 'options': collections.OrderedDict(), 'answer': '', 'guide': [], 'hint': [],
                          'solution': [], 'shortcut': [], 'mistake': [], 'review': []}}
            if stimulus and stimulus['_from'] <= n <= stimulus['_to']:
                q['stimulusId'] = stimulus['id']
            state = 'topic'
            continue
        if state == 'stimulus':
            stimulus['_lines'].append(it)
            continue
        if not q:
            continue
        sec = q['_sec']
        option = re.match(r'^([A-D])\.(?:\s+(.*))?$', t)
        if state == 'topic':
            if it['size'] < 9:
                sec['topic'].append(it)
                continue
            state = 'stem'
        expected = 'ABCD'[len(sec['options'])] if len(sec['options']) < 4 else None
        if state in ('stem', 'option') and option and option.group(1) == expected and it['x0'] > 50:
            sec['options'][expected] = [{**it, 'text': option.group(2) or ''}]
            state = 'option'
        elif re.match(r'^(Derived answer:|Candidate answer:|Unresolved - no final answer)', t) and state in ('stem', 'option'):
            sec['answer'] = t
            state = 'after'
        elif t in NDA_HEADINGS and it['bold']:
            state = NDA_HEADINGS[t]
        elif state == 'stem':
            sec['stem'].append(it)
        elif state == 'option':
            sec['options'][list(sec['options'])[-1]].append(it)
        elif state in NDA_HEADINGS.values():
            sec[state].append(it)
        else:
            raise AssertionError(('unexpected line', q['id'], state, t))
    finish()
    for s in stimuli:
        s['blocks'] = pipe_blocks(s.pop('_lines'))
        del s['_from'], s['_to']
    return questions, keys, stimuli


PAPERS = [
    ('sbi-po-prelims', 'SBI_PO_PRE_2025_03_08_S1', '*SBI_PO_PRE_2025_03_08_S1*.pdf', sbi),
    ('sbi-po-prelims', 'SBI_PO_PRE_2026_08_01_S1', '*SBI_PO_PRE_2026_08_01_S1*.pdf', sbi),
    ('sbi-po-prelims', 'SBI_PO_PRE_2026_08_01_S2', '*SBI_PO_PRE_2026_08_01_S2*.pdf', sbi),
    ('upsc-nda-maths', 'UPSC_NDA_2026_I_MATH_A', '*NDA_I_2026_MATH*.pdf', nda),
    ('upsc-nda-maths', 'UPSC_NDA_2026_II_MATH_A', '*NDA_II_2026_MATH*.pdf', nda),
]


def write_lines(path, rows):
    path.write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n', encoding='utf-8')


def main(folder):
    for pack, paper_id, pattern, reader in PAPERS:
        found = sorted(pathlib.Path(folder).glob(pattern))
        assert len(found) == 1, (pattern, found)
        pack_dir = ROOT / 'content' / 'packs' / pack
        out = pack_dir / 'papers' / paper_id
        out.mkdir(parents=True, exist_ok=True)
        questions, keys, stimuli = reader(found[0], pack_dir, paper_id)
        want = 100 if reader is sbi else 120
        assert [q['number'] for q in questions] == list(range(1, want + 1)), (paper_id, len(questions))
        ids = {s['id'] for s in stimuli}
        used = {q.get('stimulusId') for q in questions} - {None}
        assert ids == used, (paper_id, ids ^ used)
        write_lines(out / 'questions.json', questions)
        write_lines(out / 'key.json', keys)
        write_lines(out / 'stimuli.json', stimuli)
        (out / 'source.json').write_text(json.dumps(
            {'file': re.sub(r'^[0-9a-f]{8}-', '', found[0].name), 'sha256': hashlib.sha256(found[0].read_bytes()).hexdigest()}, indent=1) + '\n')
        status = collections.Counter(k['status'] for k in keys)
        odd = [q['number'] for q, k in zip(questions, keys) if len(q['options']) != (5 if reader is sbi else 4)]
        empty = [q['number'] for q, k in zip(questions, keys) if not (k['guide'] and k['hint'] and k['solution'] and q['stem'] and all(o['text'] for o in q['options']))]
        print(paper_id, len(questions), 'questions', len(stimuli), 'stimuli', dict(status), 'odd options', odd, 'empty', empty)


if __name__ == '__main__':
    main(sys.argv[1])
