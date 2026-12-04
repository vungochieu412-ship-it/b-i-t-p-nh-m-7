import os, re, json, threading, time
from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from urllib.parse import urlparse, quote
import requests
from dotenv import load_dotenv
from operations import SyncLock, save_backup
load_dotenv(Path(__file__).with_name('.env'))
TZ=ZoneInfo('Asia/Ho_Chi_Minh')
PAGE=os.getenv('FB_PAGE_ID','1441859955670781')
VERSION=os.getenv('FB_API_VERSION','v27.0')
SHEET=os.getenv('SHEET_NAME','B3_Lịch nội dung')
SID=os.getenv('SPREADSHEET_ID','')
WRITE_COLUMNS = 'LMNO'

# These opaque share URLs were verified against the Page feed and public posts.
PREDA_SHARE_IDS = {
    '/share/r/1MMiYuK4AZ': '2117934129595167',
    '/share/p/1Pahji3uDx': '122114950101534573',
    '/share/r/193cGkkbXG': '2384180785665130',
    '/share/r/1FuJpR8Ltk': '3375113876032875',
    '/share/p/1GWJZXA2zQ': '122114953527534573',
    '/share/p/1F8pnrQXhs': '122114954253534573',
    '/share/r/19vvy5AjN8': '2395842641228470',
}

def valid_target(row, changes):
    return type(row) is int and 6 <= row <= 31 and bool(changes) and set(changes) <= set(WRITE_COLUMNS)

LOCK=SyncLock()
LOG=Path(__file__).with_name('run-log.jsonl')

def number(v):
    return v if type(v) is int and v>=0 else None

def engagement(r,c,s):
    available = [value for value in (r, c, s) if number(value) is not None]
    return sum(available) if available else None

def day(v):
    return datetime.strptime(str(v).strip(),'%d/%m/%Y').date()

def timestamp(v):
    d=datetime.fromisoformat(v.replace('Z','+00:00'))
    if d.tzinfo is None: raise ValueError('Missing timezone')
    return d.astimezone(TZ)

def fb_url(v):
    try:
        u=urlparse(v); return u.scheme=='https' and u.hostname in ('facebook.com','www.facebook.com','m.facebook.com')
    except Exception: return False

def graph(path,params=None):
    token=os.getenv('FB_PAGE_TOKEN','')
    if not token: raise RuntimeError('Chưa cấu hình FB_PAGE_TOKEN')
    if not re.fullmatch(r'v\d+\.\d+',VERSION): raise ValueError('API version không hợp lệ')
    for attempt in range(3):
        r=requests.get(f'https://graph.facebook.com/{VERSION}/{path}',params=params or {},headers={'Authorization':'Bearer '+token},timeout=30,allow_redirects=False)
        if r.status_code==429 or r.status_code>=500:
            if attempt<2: time.sleep(2**attempt); continue
        try: j=r.json()
        except ValueError: raise RuntimeError(f'Meta HTTP {r.status_code}') from None
        if not r.ok or 'error' in j:
            e=j.get('error',{}); raise RuntimeError(f'Meta HTTP {r.status_code}, code {e.get("code","?")}, subcode {e.get("error_subcode","?")}')
        return j

def pages(path,fields):
    after=None; seen=set(); out=[]
    for _ in range(100):
        p={'fields':fields,'limit':100}
        if after: p['after']=after
        j=graph(path,p); out.extend(j.get('data',[]))
        paging=j.get('paging',{}); after=paging.get('cursors',{}).get('after')
        if not paging.get('next'): return out
        if not after or after in seen: raise RuntimeError('Pagination cursor lỗi')
        seen.add(after)
    raise RuntimeError('Vượt giới hạn phân trang; không ghi dữ liệu thiếu')

def collect():
    identity=graph(PAGE,{'fields':'id,name'})
    if identity.get('id')!=PAGE: raise RuntimeError('Sai Fanpage')
    posts=pages(PAGE+'/posts','id,created_time,permalink_url,attachments{type,media_type,target,url}')
    # Edge video_reels must be verified on the live account; fail closed if unavailable.
    reels=pages(PAGE+'/video_reels','id,created_time,permalink_url')
    reel_ids={str(x['id']) for x in reels}; out=[]; seen=set()
    reel_posts={}
    for post in posts:
        url=post.get('permalink_url','')
        path=urlparse(url).path if fb_url(url) else ''
        permalink_id=re.fullmatch(r'/reel/(\d+)/?',path)
        targets={str(a.get('target',{}).get('id')) for a in post.get('attachments',{}).get('data',[])}
        if permalink_id:
            targets.add(permalink_id.group(1))
        linked=targets & reel_ids
        if len(linked)==1:
            reel_posts.setdefault(linked.pop(),set()).add(str(post['id']))
    for kind,items in [('reel',reels),('post',posts)]:
        for x in items:
            oid=str(x['id']); url=x.get('permalink_url','')
            if kind=='reel' and url in (f'/reel/{oid}',f'/reel/{oid}/') and oid.isdecimal():
                url='https://www.facebook.com'+url
            if not fb_url(url): continue
            if kind=='post':
                attachments=x.get('attachments',{}).get('data',[])
                if '/reel/' in url or any(str(a.get('target',{}).get('id')) in reel_ids or '/reel/' in str(a.get('url','')) for a in attachments): continue
            if oid in seen: continue
            seen.add(oid)
            item={'id':oid,'kind':kind,'url':url,'date':timestamp(x['created_time']).date(),'created':x['created_time']}
            if kind=='post':
                media={a.get('media_type') for a in attachments}
                item['format']='Carousel' if 'album' in media else 'Ảnh đơn' if media=={'photo'} else 'Bài viết'
            if kind=='reel' and len(reel_posts.get(oid,()))==1:
                item['post_id']=next(iter(reel_posts[oid]))
            out.append(item)
    return out, {'posts_fetched':len(posts),'reels_fetched':len(reels)}

def linked_id(url):
    if not fb_url(url):
        return None
    path = urlparse(url).path.rstrip('/')
    direct = re.fullmatch(r'/(?:[^/]+/)?(?:posts|reel|videos)/(\d+)', path)
    if direct:
        return direct[1]
    if PAGE == '1441859955670781':
        return PREDA_SHARE_IDS.get(path)
    return None


def match(rows,posts,adjacent=0):
    targets=[]; issues=[]; used=set(); blocked=set(); assigned={}
    for i,r in enumerate(rows,6):
        r=list(r)+['']*max(0,19-len(r))
        if str(r[2]).strip().lower()!='facebook': continue
        try: d=day(r[0])
        except ValueError: continue
        if d>datetime.now(TZ).date(): continue
        targets.append({'row':i,'date':d,'kind':'reel' if str(r[8]).strip().lower()=='reel' else 'post','old':r})
    # Reserve link matches before the date pass so a linked post cannot be reused.
    linked = {}
    for target in targets:
        url = str(target['old'][12]).strip()
        if not url:
            continue
        row = target['row']
        post_id = linked_id(url)
        candidates = [p for p in posts if fb_url(url) and (
            p['url'] == url or (
                post_id and post_id in {
                    p['id'].split('_')[-1], p.get('post_id', '').split('_')[-1]
                }
            )
        )]
        if len(candidates) != 1:
            reason = 'UNVERIFIED_LINK' if not candidates else 'AMBIGUOUS_LINK'
            issues.append({'row':row,'reason':reason})
            blocked.add(row)
            continue
        post = candidates[0]
        linked.setdefault(post['id'], []).append((target, post))
        used.add(post['id'])
    for matches in linked.values():
        if len(matches) == 1:
            target, post = matches[0]
            assigned[target['row']] = (target, post)
            continue
        for target, _ in matches:
            blocked.add(target['row'])
            issues.append({'row':target['row'],'reason':'DUPLICATE_LINK'})

    # For rows without links, reserve exact dates before optional adjacent dates.
    for distance in range(adjacent+1):
        for t in targets:
            i=t['row']
            if i in assigned or i in blocked: continue
            candidates=[p for p in posts if p['id'] not in used and p['kind']==t['kind'] and abs((p['date']-t['date']).days)==distance]
            label=str(t['old'][8]).strip().casefold()
            if label in ('carousel','ảnh đơn'):
                candidates=[p for p in candidates if p.get('format','').casefold()==label]
            if not candidates: continue
            if len(candidates)!=1:
                issues.append({'row':i,'reason':'AMBIGUOUS_MATCH','ids':[p['id'] for p in candidates]}); blocked.add(i); continue
            p=candidates[0]; used.add(p['id']); assigned[i]=(t,p)
    for t in targets:
        if t['row'] not in assigned and t['row'] not in blocked: issues.append({'row':t['row'],'reason':'NOT_FOUND'})
    return list(assigned.values()),issues

def metric(oid,edge,name):
    try:
        j=graph(f'{oid}/{edge}',{'metric':name})
        for x in j.get('data',[]):
            if x.get('name')==name:
                vals=x.get('values',[])
                if len(vals)==1: return number(vals[0].get('value'))
                if 'total_value' in x: return number(x['total_value'].get('value'))
    except RuntimeError as exc:
        import logging
        logging.getLogger(__name__).warning('%s %s: %s', oid, name, exc)
    return None

def metrics(p):
    oid=p['id']; notes=[]; result={}
    fields={'reactions':'reactions.limit(0).summary(true)','comments':'comments.limit(0).summary(true)','shares':'shares'}
    for key,field in fields.items():
        try:
            j=graph(p.get('post_id',oid),{'fields':field})
            value=j.get(key,{})
            result[key]=number(value.get('count') if key=='shares' else value.get('summary',{}).get('total_count'))
        except RuntimeError as exc:
            notes.append(f'{key}: {exc}')
            result[key]=None
        except AttributeError: result[key]=None
        if result[key] is None: notes.append(key+' unavailable')
    # Quy ước Preda Kicks: cột N có tên Reach nhưng lưu tổng Views, không phải unique reach.
    name=os.getenv('FB_REEL_VIEWS_METRIC','blue_reels_play_count') if p['kind']=='reel' else os.getenv('FB_POST_VIEWS_METRIC','post_media_view')
    edge='video_insights' if p['kind']=='reel' else 'insights'
    views=metric(oid,edge,name)
    if views is None: notes.append('Views unavailable: '+name)
    return {**result,'views':views,'engagement':engagement(result['reactions'],result['comments'],result['shares']),'views_metric':name,'sheet_reach_definition':'total_views','warnings':notes}

def google_key_path():
    path=Path(os.getenv('GOOGLE_CREDENTIALS','google-service-account.json'))
    return path if path.is_absolute() else Path(__file__).resolve().parent/path

def sheets():
    path=google_key_path()
    if not path.is_file(): raise RuntimeError('Chưa cấu hình Google service account JSON')
    from google.oauth2.service_account import Credentials
    from google.auth.transport.requests import AuthorizedSession
    return AuthorizedSession(Credentials.from_service_account_file(str(path),scopes=['https://www.googleapis.com/auth/spreadsheets']))

def sheet_range(a): return "'"+SHEET.replace("'","''")+"'!"+a

def read(s,a,render='FORMATTED_VALUE'):
    url=f'https://sheets.googleapis.com/v4/spreadsheets/{SID}/values/{quote(sheet_range(a),safe="")}'
    r=s.get(url,params={'valueRenderOption':render},timeout=30)
    if not r.ok:
        if r.status_code==403:
            try: details=r.json().get('error',{}).get('details',[])
            except ValueError: details=[]
            for item in details:
                if item.get('reason')=='SERVICE_DISABLED':
                    raise RuntimeError('Google Sheets API chưa được bật hoặc chưa có hiệu lực trong project của service account (403 SERVICE_DISABLED)')
        raise RuntimeError(f'Sheets read HTTP {r.status_code}')
    return r.json().get('values',[])

def write(s,i,changes):
    if not valid_target(i, changes):
        raise RuntimeError('INVALID_COLUMNS')
    base=f'https://sheets.googleapis.com/v4/spreadsheets/{SID}'
    params={'ranges':sheet_range(f'L{i}:O{i}'),'fields':'sheets(properties(sheetId),data(rowData(values(userEnteredValue,effectiveValue))))'}
    response=s.get(base,params=params,timeout=30)
    if not response.ok: raise RuntimeError(f'Sheets backup HTTP {response.status_code}')
    tab=response.json()['sheets'][0]
    rows=tab['data'][0].get('rowData',[])
    cells=rows[0].get('values',[]) if rows else []
    old={}
    for col in changes:
        index=ord(col)-ord('L')
        cell=cells[index] if index<len(cells) else {}
        original=cell.get('userEnteredValue')
        if 'formulaValue' in (original or {}) or (original is None and cell.get('effectiveValue')):
            raise RuntimeError('FORMULA_PROTECTED')
        old[f'{col}{i}']=original
    backup=save_backup({'time':datetime.now(TZ).isoformat(),'spreadsheetId':SID,'sheet':SHEET,
                        'sheetId':tab['properties']['sheetId'],'cells':old,'planned':changes})
    data=[{'range':sheet_range(f'{col}{i}'),'values':[[value]]} for col,value in changes.items()]
    r=s.post(f'https://sheets.googleapis.com/v4/spreadsheets/{SID}/values:batchUpdate',json={'valueInputOption':'RAW','data':data},timeout=30)
    if not r.ok: raise RuntimeError(f'Sheets write HTTP {r.status_code}')
    verified=read(s,f'L{i}:O{i}','UNFORMATTED_VALUE')
    for col,value in changes.items():
        index=ord(col)-ord('L')
        if not verified or len(verified[0])<=index or verified[0][index]!=value:
            raise RuntimeError(f'VERIFY_FAILED {col}{i} backup={backup}')
    return backup

def formula_columns(s,i):
    values=read(s,f'L{i}:O{i}','FORMULA')
    return {col for col,value in zip(WRITE_COLUMNS,values[0] if values else []) if str(value).startswith('=')}

def validate_header(header):
    if not header or len(header[0])<17 or any(str(header[0][i]).strip()!=v for i,v in {0:'Ngày đăng',2:'Kênh',8:'Định dạng',11:'Trạng thái',12:'Link bài',13:'Reach',14:'Tương tác',15:'Lead tư vấn',16:'Tỉ lệ tương tác'}.items()): raise RuntimeError('Cấu trúc Sheet đã thay đổi')

def current_post(p, metrics, checked):
    views=metrics.get('views')
    total=metrics.get('engagement')
    return {'id':p['id'],'date':str(p['date']),'format':'Reel' if p['kind']=='reel' else p.get('format','Bài viết'),
            'status':'Đã đăng','url':p['url'],**metrics,
            'rate':total/views if views and total is not None else None,'updated':checked}

def run(dry=True, dashboard=False, *, last_row=31):
    if not LOCK.acquire(blocking=False): raise RuntimeError('Đang có lần chạy khác')
    try:
        s=sheets(); header=read(s,'A5:S5')
        validate_header(header)
        rows=read(s,f'A6:R{min(last_row or 31, 31)}'); posts,counts=collect(); pairs,issues=match(rows,posts,int(os.getenv('ADJACENT_DAYS','0')))
        report={'time':datetime.now(TZ).isoformat(),'dry_run':dry,'sheet_reach_definition':'total_views',**counts,'matched':len(pairs),'issues':issues,'results':[]}
        for t,p in pairs:
            i=t['row']; changes={'L':'Đã đăng','M':p['url']}; m={}; status='OK'; skipped_formulas=[]
            try:
                published=timestamp(p['created']) if 'created' in p else datetime.combine(p['date'],datetime.min.time(),TZ)
                eligible=datetime.now(TZ)-published>=timedelta(days=int(os.getenv('MIN_AGE_DAYS','7')))
                if eligible or dashboard:
                    m=metrics(p)
                if eligible:
                    if m['views'] is not None: changes['N']=m['views']
                    if m['engagement'] is not None: changes['O']=m['engagement']
                    if m['views'] is None or m['engagement'] is None: status='PARTIAL'
                latest=read(s,f'A{i}:S{i}'); old=t['old']
                if not latest or any((latest[0][k] if k<len(latest[0]) else '')!=old[k] for k in [0,2,6,8,11,12,13,14]): raise RuntimeError('ROW_CHANGED')
                changes={c:v for c,v in changes.items() if str(old[ord(c)-65])!=str(v)}
                if changes:
                    protected=formula_columns(s,i)
                    skipped_formulas=sorted(protected.intersection(changes))
                    changes={c:v for c,v in changes.items() if c not in protected}
                if not dry and changes: write(s,i,changes)
            except Exception as e:
                status='FAILED'; changes={}; m['error']=str(e) if isinstance(e,RuntimeError) else type(e).__name__
            report['results'].append({'source_row':t['old'],'row':i,'date':str(p['date']),'kind':p['kind'],'id':p['id'],'url':p['url'],'metrics':m,'changes':changes,'status':status})
            report['results'][-1]['current']=current_post(p,m,report['time'])
            report['results'][-1]['protected']=skipped_formulas
        if dashboard:
            matched={item['id'] for item in report['results']}
            report['unmatched_posts']=[]
            for p in posts:
                if p['id'] in matched: continue
                try:
                    m=metrics(p)
                except Exception as exc:
                    m={'error':str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__}
                report['unmatched_posts'].append(current_post(p,m,report['time']))
        with LOG.open('a',encoding='utf8') as f: f.write(json.dumps(report,ensure_ascii=False)+'\n')
        return report
    finally: LOCK.release()


def commit_preview(preview):
    """Write only the exact reviewed changes; refuse if the source row changed."""
    if not LOCK.acquire(blocking=False): raise RuntimeError('Đang có lần chạy khác')
    try:
        s=sheets(); validate_header(read(s,'A5:S5'))
        report={**preview,'time':datetime.now(TZ).isoformat(),'dry_run':False,'results':[]}
        for item in preview['results']:
            result={**item}; i=item['row']; changes=item.get('changes',{})
            try:
                if item['status']=='FAILED' or not changes:
                    result['outcome']='SKIPPED'
                else:
                    if not valid_target(i, changes): raise RuntimeError('INVALID_COLUMNS')
                    latest=read(s,f'A{i}:S{i}'); old=item['source_row']
                    if not latest or any((latest[0][k] if k<len(latest[0]) else '')!=old[k] for k in [0,2,6,8,11,12,13,14]): raise RuntimeError('ROW_CHANGED')
                    if formula_columns(s,i).intersection(changes): raise RuntimeError('FORMULA_PROTECTED')
                    write(s,i,changes); result['outcome']='WRITTEN'
            except Exception as e:
                result['status']='FAILED'; result['outcome']='NOT_WRITTEN'; result['error']=str(e) if isinstance(e,RuntimeError) else type(e).__name__
            report['results'].append(result)
        with LOG.open('a',encoding='utf8') as f: f.write(json.dumps(report,ensure_ascii=False)+'\n')
        return report
    finally: LOCK.release()
