"""Local control center. Standard-library HTTP server; no public exposure."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit
import json, os, secrets, socket, threading, time
import agent

NONCE = secrets.token_urlsafe(32)
ROOT = Path(__file__).resolve().parent
HOST = '127.0.0.1'
PORT = 8791
APPROVAL = threading.Lock()
PREVIEW = None

def safe_error(e):
    return str(e) if isinstance(e, RuntimeError) else type(e).__name__

def check_connections():
    result = {}
    try:
        page = agent.graph(agent.PAGE, {'fields':'id,name'})
        if str(page.get('id')) != agent.PAGE:
            raise RuntimeError('Sai Fanpage')
        result['facebook'] = {'ok':True, 'name':page.get('name'), 'id':page['id']}
    except Exception as e:
        result['facebook'] = {'ok':False, 'error':safe_error(e)}
    try:
        s = agent.sheets()
        agent.validate_header(agent.read(s,'A5:S5'))
        rows = agent.read(s,'A6:S')
        result['google'] = {'ok':True,'sheet':agent.SHEET,'rows':len(rows),'write_verified':False}
    except Exception as e:
        result['google'] = {'ok':False, 'error':safe_error(e)}
    return result

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,data,status=200,html=False):
        raw=(data if html else json.dumps(data,ensure_ascii=False)).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type','text/html; charset=utf-8' if html else 'application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers();self.wfile.write(raw)
    def local(self):
        return self.headers.get('Host') in (f'{HOST}:{self.server.server_port}',f'localhost:{self.server.server_port}')
    def do_GET(self):
        if not self.local(): return self.reply({'error':'Forbidden'},403)
        if urlsplit(self.path).path=='/': return self.reply((ROOT/'index.html').read_text(encoding='utf8').replace('__NONCE__',NONCE),html=True)
        if self.path=='/last':
            try: return self.reply(json.loads(agent.LOG.read_text(encoding='utf8').splitlines()[-1]))
            except (OSError,IndexError,ValueError): return self.reply({'error':'Chưa có nhật ký'})
        if self.path=='/status':
            return self.reply({'token_configured':bool(os.getenv('FB_PAGE_TOKEN')),'google_key_present':agent.google_key_path().is_file(),'schedule':'Windows Task Scheduler: 08:00 Asia/Ho_Chi_Minh','internal_scheduler':False,'page_id':agent.PAGE,'sheet':agent.SHEET})
        return self.reply({'error':'Not found'},404)
    def do_POST(self):
        global PREVIEW
        if not self.local() or self.headers.get('X-Local-Key')!=NONCE: return self.reply({'error':'Forbidden'},403)
        if self.path=='/check': return self.reply(check_connections())
        if self.path!='/run': return self.reply({'error':'Not found'},404)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=4096: raise ValueError('size')
            data=json.loads(self.rfile.read(size))
            if type(data.get('dry_run')) is not bool: raise ValueError('dry_run')
        except Exception: return self.reply({'error':'Yêu cầu không hợp lệ'},400)
        if not APPROVAL.acquire(blocking=False): return self.reply({'error':'Đang xử lý lần chạy khác'},409)
        try:
            if data['dry_run']:
                PREVIEW=None
                report=agent.run(dry=True,dashboard=True)
                if any(x.get('changes') and x.get('status')!='FAILED' for x in report['results']):
                    PREVIEW={'report':report,'expires':time.monotonic()+900,'id':secrets.token_urlsafe(24)}
                    report={**report,'preview_id':PREVIEW['id']}
            else:
                if not PREVIEW or PREVIEW['expires']<time.monotonic() or data.get('preview_id')!=PREVIEW['id']:
                    return self.reply({'error':'Cần kiểm thử mới trước khi ghi'},409)
                saved=PREVIEW['report'];PREVIEW=None
                report=agent.commit_preview(saved)
            return self.reply(report)
        except Exception as e: return self.reply({'error':safe_error(e)},400)
        finally: APPROVAL.release()

class AgentServer(ThreadingHTTPServer):
    def server_bind(self):
        if os.name == 'nt':
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


if __name__=='__main__':
    print(f'Preda Kicks: http://{HOST}:{PORT}',flush=True)
    try:
        with AgentServer((HOST,PORT),Handler) as server: server.serve_forever()
    except KeyboardInterrupt: pass
