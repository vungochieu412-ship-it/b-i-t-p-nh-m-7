import subprocess
import sys
import unittest
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

import agent
from operations import SyncLock


class OperationTests(unittest.TestCase):
    def test_local_write_rejects_protected_columns_and_rows(self):
        session = Mock()
        for row, col in [(5,'L'), (32,'O'), (6,'P'), (31,'Q'), (6,'K')]:
            with self.subTest(row=row, col=col), self.assertRaises(RuntimeError):
                agent.write(session, row, {col:1})
        session.get.assert_not_called()
        session.post.assert_not_called()

    def test_process_lock(self):
        lock = SyncLock()
        self.assertTrue(lock.acquire())
        command = [sys.executable, '-c', 'from operations import SyncLock; print(SyncLock().acquire())']
        try:
            self.assertEqual(subprocess.check_output(command).strip(), b'False')
        finally:
            lock.release()
        self.assertEqual(subprocess.check_output(command).strip(), b'True')

    def test_seven_day_boundary(self):
        now = datetime(2026, 11, 29, 8, tzinfo=agent.TZ)
        for age, expected in [(timedelta(days=7), True), (timedelta(days=7, seconds=-1), False)]:
            published = now - age
            row = [''] * 19
            post = {'id':'1','url':'https://www.facebook.com/posts/1','kind':'post',
                    'date':published.date(),'created':published.isoformat()}
            with self.subTest(age=age), patch.object(agent,'datetime',wraps=datetime) as clock, patch.object(agent,'sheets'), patch.object(agent,'read',return_value=[row]), patch.object(agent,'validate_header'), patch.object(agent,'collect',return_value=([],{})), patch.object(agent,'match',return_value=([({'row':6,'old':row},post)],[])), patch.object(agent,'LOG'), patch.object(agent,'metrics',return_value={'views':0,'engagement':0}) as metrics, patch.dict('os.environ',MIN_AGE_DAYS='7'):
                clock.now.return_value = now
                changes = agent.run()['results'][0]['changes']
                self.assertEqual(metrics.called, expected)
                self.assertEqual(set(changes), set('LMNO' if expected else 'LM'))

    def test_backup_and_verification(self):
        session = Mock()
        session.get.return_value.json.return_value = {'sheets':[{'properties':{'sheetId':1},
            'data':[{'rowData':[{'values':[{}, {}, {}, {'userEnteredValue':{'numberValue':5}}]}]}]}]}
        with patch.object(agent,'save_backup',side_effect=OSError), self.assertRaises(OSError):
            agent.write(session,6,{'O':10})
        session.post.assert_not_called()
        with patch.object(agent,'save_backup',return_value='backup.json') as backup, patch.object(agent,'read',return_value=[['','','',5]]), self.assertRaisesRegex(RuntimeError,'VERIFY_FAILED O6'):
            agent.write(session,6,{'O':10})
        self.assertEqual(backup.call_args.args[0]['cells'],{'O6':{'numberValue':5}})
