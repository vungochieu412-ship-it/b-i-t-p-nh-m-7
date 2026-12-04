"""Windows process lock and durable, per-row recovery records."""
import errno
import json
import msvcrt
import os
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent


class SyncLock:
    def __init__(self):
        import threading
        self.local = threading.Lock()

    def acquire(self, blocking=False):
        if not self.local.acquire(blocking=blocking):
            return False
        try:
            self.handle = (ROOT / '.sync.lock').open('a+b')
            self.handle.seek(0)
            try:
                msvcrt.locking(self.handle.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                self.handle.close()
                if exc.errno != errno.EACCES:
                    raise
                self.local.release()
                return False
            return True
        except Exception:
            self.local.release()
            raise

    def release(self):
        try:
            self.handle.close()
        finally:
            self.local.release()


def save_backup(record):
    directory = ROOT / 'backups'
    directory.mkdir(exist_ok=True)
    path = directory / (record['time'][:10] + '-' + uuid4().hex + '.json')
    with path.open('x', encoding='utf8') as stream:
        json.dump(record, stream, ensure_ascii=False, indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    return path.name
