"""One unattended sync. Task Scheduler owns timing and missed starts."""
import json
import logging
import os
from datetime import datetime
from pathlib import Path

import agent

LOG = Path(__file__).with_name('scheduled-sync.log')


def main():
    logging.basicConfig(filename=LOG, encoding='utf8', level=logging.WARNING,
                        format='%(asctime)s %(levelname)s %(message)s')
    os.environ['MIN_AGE_DAYS'] = '7'
    os.environ['ADJACENT_DAYS'] = '0'
    logging.warning('START pid=%d time=%s', os.getpid(), datetime.now(agent.TZ).isoformat())
    try:
        report = agent.run(dry=False)
        rows = report['results']
        failures = [row for row in rows if row['status']=='FAILED']
        logging.warning('END %s', json.dumps({
            'matched': len(rows), 'verified_cells': sum(len(row['changes']) for row in rows),
            'errors': [(row['row'], row['metrics'].get('error')) for row in failures],
            'partial': [row['row'] for row in rows if row['status']=='PARTIAL']
        }))
        return int(bool(failures))
    except Exception as exc:
        logging.error('FAILED %s', str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__)
        return 1


if __name__=='__main__':
    raise SystemExit(main())
