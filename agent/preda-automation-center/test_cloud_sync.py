import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import cloud_sync as cloud


def report(views=12, reactions=4):
    metrics = {'views': views, 'reactions': reactions, 'comments': None, 'shares': None}
    changes = {k:v for k,v in [('N',views),('O',reactions)] if v is not None}
    item = {'status':'OK','row':6,'metrics':metrics,'changes':changes,
            'url':'https://www.facebook.com/posts/1','source_row':['']*19}
    return {'matched':1, 'issues':[], 'results':[item]}


def book(views=None, reactions=None):
    values = [{} for _ in range(16)]
    for col, v in [(13,views),(14,reactions)]:
        if v is not None:
            values[col] = {'userEnteredValue':{'numberValue':v}, 'formattedValue':str(v)}
    sheet = {'properties':{'title':cloud.SHEET},
             'data':[{'startRow':5,'rowData':[{'values':values}]}]}
    return json.dumps({'spreadsheetId':cloud.agent.SID,'sheets':[sheet]}).encode()


class CloudTests(unittest.TestCase):
    def test_write_gate(self):
        self.assertFalse(cloud.write_enabled({'REQUEST_WRITE':'true'}))
        self.assertFalse(cloud.write_enabled({'CLOUD_WRITE_ENABLED':'true'}))
        self.assertTrue(cloud.write_enabled({'REQUEST_WRITE':'true','CLOUD_WRITE_ENABLED':'true'}))

    def test_scope_and_values(self):
        for row, changes in [(32,{'N':12}),(5,{'O':4}),(6,{'P':0}),(6,{'Q':0}),
                             (6,{'N':13}),(6,{'O':-1}),(6,{'M':'wrong'}),(6,{'L':'wrong'})]:
            with self.subTest(row=row,changes=changes), self.assertRaises(cloud.SyncError):
                r = report()
                r['results'][0].update(row=row,changes=changes)
                cloud.validate_preview(r)

    def test_missing_metrics_and_unmatched(self):
        self.assertEqual(cloud.validate_preview(report(None,0))[0]['new'],{'O':0})
        self.assertEqual(cloud.validate_preview(report(None,None)),[])
        self.assertEqual(cloud.validate_preview({'results':[],'issues':[{'reason':'NOT_FOUND'}]}),[])

    def test_api_failure(self):
        session = Mock()
        session.get.return_value.ok = False
        session.get.return_value.status_code = 429
        with self.assertRaisesRegex(cloud.SyncError,'HTTP_429'):
            cloud.snapshot(session)
        r = report()
        r['results'][0]['status'] = 'FAILED'
        with self.assertRaisesRegex(cloud.SyncError,'PREVIEW_ROW_FAILED'):
            cloud.validate_preview(r)
        session.post.assert_not_called()

    def test_formula_and_spill(self):
        for protected in [{'userEnteredValue':{'formulaValue':'=A1'}},{'effectiveValue':{'numberValue':1}}]:
            with self.subTest(cell=protected), self.assertRaisesRegex(cloud.SyncError,'FORMULA_PROTECTED'):
                cloud.targets(cloud.validate_preview(report()),{(cloud.SHEET,6,14):protected})

    def test_metrics_change_between_runs(self):
        session = Mock()
        with tempfile.TemporaryDirectory() as tmp, patch.object(cloud,'OUT',Path(tmp)), patch.object(
                cloud.agent,'run',side_effect=[report(12,4),report(15,7)]) as fetch, patch.object(
                cloud,'snapshot',side_effect=[book(),book(),book(12,4),book()]):
            cloud.prepare(session)
            cloud.commit(session)
            self.assertEqual(fetch.call_count,1)
            self.assertEqual([d['values'] for d in session.post.call_args.kwargs['json']['data']],[[[12]],[[4]]])
            cloud.prepare(session)
            plan = json.loads((Path(tmp)/'plan.json').read_bytes())
            self.assertEqual(plan[0]['new'],{'N':15,'O':7})

    def test_changed_sheet_blocks_write(self):
        session = Mock()
        with tempfile.TemporaryDirectory() as tmp, patch.object(cloud,'OUT',Path(tmp)), patch.object(
                cloud.agent,'run',return_value=report()), patch.object(cloud,'snapshot',side_effect=[book(),book(7)]):
            cloud.prepare(session)
            with self.assertRaisesRegex(cloud.SyncError,'WORKBOOK_CHANGED'):
                cloud.commit(session)
            session.post.assert_not_called()

    def test_no_changes(self):
        session = Mock()
        with tempfile.TemporaryDirectory() as tmp, patch.object(cloud,'OUT',Path(tmp)), patch.object(
                cloud.agent,'run',return_value=report(None,None)), patch.object(cloud,'snapshot',return_value=book()):
            cloud.prepare(session)
            cloud.commit(session)
            session.post.assert_not_called()
