"""Prepare and commit one immutable, campaign-scoped Sheets preview."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import traceback

import agent

OUT = Path('cloud-output')
SHEET = 'B3_Lịch nội dung'
URL = f'https://sheets.googleapis.com/v4/spreadsheets/{agent.SID}'


class SyncError(RuntimeError):
    """Only fixed diagnostic codes or HTTP status numbers may be logged."""


def write_enabled(env):
    return all(env.get(name, '').lower() == 'true'
               for name in ('CLOUD_WRITE_ENABLED', 'REQUEST_WRITE'))


def validate_preview(report):
    seen = set()
    plan = []
    for item in report['results']:
        if item['status'] == 'FAILED':
            raise SyncError('PREVIEW_ROW_FAILED')
        row = item['row']
        changes = item['changes']
        if type(row) is not int or not 6 <= row <= 31 or row in seen or set(changes) - set(agent.WRITE_COLUMNS):
            raise SyncError('OUT_OF_SCOPE')
        seen.add(row)
        metrics = item['metrics']
        expected = {'L': 'Đã đăng', 'M': item['url'], 'N': metrics.get('views'),
                    'O': agent.engagement(*(metrics.get(k) for k in ('reactions','comments','shares')))}
        for col, value in changes.items():
            if col in 'NO' and (type(value) is not int or value < 0):
                raise SyncError('INVALID_METRIC')
            if value != expected[col] or (col == 'M' and not agent.fb_url(value)):
                raise SyncError('SOURCE_VALUE_MISMATCH')
        if changes:
            plan.append({'row': row, 'old': item['source_row'], 'new': dict(changes)})
    return plan


def snapshot(session):
    response = session.get(URL, params={'includeGridData': 'true'}, timeout=90)
    if not response.ok:
        raise SyncError(f'SNAPSHOT_HTTP_{response.status_code}')
    return response.content


def index_cells(raw):
    book = json.loads(raw)
    if book['spreadsheetId'] != agent.SID:
        raise SyncError('WRONG_WORKBOOK')
    cells = {}
    if SHEET not in [s['properties']['title'] for s in book['sheets']]:
        raise SyncError('MISSING_SHEET')
    for sheet in book['sheets']:
        for grid in sheet.get('data', []):
            for i, row in enumerate(grid.get('rowData', []), 1 + grid.get('startRow', 0)):
                for j, cell in enumerate(row.get('values', []), 1 + grid.get('startColumn', 0)):
                    if 'userEnteredValue' in cell or 'effectiveValue' in cell:
                        cells[sheet['properties']['title'], i, j] = cell
    return cells


def targets(plan, cells):
    result = {}
    for entry in plan:
        row = entry['row']
        if not agent.valid_target(row, entry['new']):
            raise SyncError('OUT_OF_SCOPE')
        for col in 'ACGILMNO':
            j = ord(col) - 64
            cell = cells.get((SHEET, row, j), {})
            if cell.get('formattedValue', '') != entry['old'][j-1]:
                raise SyncError('SOURCE_ROW_CHANGED')
        for col, value in entry['new'].items():
            key = SHEET, row, ord(col) - 64
            cell = cells.get(key, {})
            original = cell.get('userEnteredValue', {})
            if 'formulaValue' in original or (not original and 'effectiveValue' in cell):
                raise SyncError('FORMULA_PROTECTED')
            result[key] = value
    return result


def entered(cells):
    return {key: cell['userEnteredValue'] for key, cell in cells.items() if 'userEnteredValue' in cell}


def save(name, value):
    (OUT/name).write_text(json.dumps(value, ensure_ascii=False), encoding='utf8')


def prepare(session):
    report = agent.run(dry=True, last_row=31)
    plan = validate_preview(report)
    raw = snapshot(session)
    cells = index_cells(raw)
    values = targets(plan, cells)
    OUT.mkdir(exist_ok=True)
    (OUT/'before.json.gz').write_bytes(gzip.compress(raw))
    save('plan.json', plan)
    digest = hashlib.sha256((OUT/'plan.json').read_bytes()).hexdigest()
    summary = {'mode':'dry-run', 'matched':report['matched'], 'issues':len(report['issues']),
               'partial_rows':sum(x['status']=='PARTIAL' for x in report['results']),
               'rows_to_update':len(plan), 'cells_to_update':len(values), 'plan_sha256':digest,
               'backup_sha256':hashlib.sha256(raw).hexdigest()}
    save('summary.json', summary)
    print(json.dumps(summary))


def commit(session):
    summary = json.loads((OUT/'summary.json').read_bytes())
    frozen = (OUT/'plan.json').read_bytes()
    raw = gzip.decompress((OUT/'before.json.gz').read_bytes())
    if hashlib.sha256(frozen).hexdigest()!=summary['plan_sha256'] or hashlib.sha256(raw).hexdigest()!=summary['backup_sha256']:
        raise SyncError('PREVIEW_CHANGED')
    plan = json.loads(frozen)
    before = entered(index_cells(raw))
    live = index_cells(snapshot(session))
    if before != entered(live):
        raise SyncError('WORKBOOK_CHANGED')
    values = targets(plan, live)
    data = [{'range':agent.sheet_range(f'{chr(64+j)}{i}'), 'values':[[v]]}
            for (_, i, j), v in values.items()]
    if data:
        response = session.post(URL+'/values:batchUpdate', json={'valueInputOption':'RAW','data':data}, timeout=60)
        if not response.ok:
            raise SyncError(f'WRITE_HTTP_{response.status_code}')
    after = entered(index_cells(snapshot(session)))
    expected = before.copy()
    for key, value in values.items():
        expected[key] = {'numberValue' if type(value) is int else 'stringValue': value}
    if expected != after:
        raise SyncError('WORKBOOK_READBACK_MISMATCH')
    summary.update(mode='write', verified_cells=len(values),
                   formulas_verified=sum('formulaValue' in v for v in before.values()))
    save('summary.json', summary)
    print(json.dumps(summary))


def main(stage):
    if agent.SHEET != SHEET or os.environ.get('MIN_AGE_DAYS')!='7' or os.environ.get('ADJACENT_DAYS')!='0':
        raise SyncError('CONFIGURATION_MISMATCH')
    with tempfile.TemporaryDirectory() as tmp:
        key = Path(tmp)/'key.json'
        key.write_text(os.environ['GOOGLE_SERVICE_ACCOUNT_JSON'], encoding='utf8')
        os.environ['GOOGLE_CREDENTIALS'] = str(key)
        if stage == 'prepare':
            prepare(agent.sheets())
        elif stage == 'commit' and write_enabled(os.environ):
            commit(agent.sheets())
        else:
            raise SyncError('WRITE_DISABLED_OR_UNKNOWN_STAGE')


if __name__=='__main__':
    try:
        main(sys.argv[1])
    except Exception as exc:
        frame = traceback.extract_tb(exc.__traceback__)[-1]
        print('Sync failed', str(exc) if isinstance(exc, SyncError) else type(exc).__name__,
              Path(frame.filename).name, frame.name, frame.lineno)
        raise SystemExit(1) from None
