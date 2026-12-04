"""Keep the local UI available for the Windows logon session."""
from pathlib import Path
import subprocess
import sys
import time

root = Path(__file__).resolve().parent
while True:
    subprocess.run([sys.executable, str(root / 'app.py')], cwd=root,
                   creationflags=subprocess.CREATE_NO_WINDOW, check=False)
    time.sleep(5)
