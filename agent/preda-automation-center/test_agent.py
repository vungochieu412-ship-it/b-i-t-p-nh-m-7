import unittest
from datetime import date
from agent import match, engagement, timestamp, fb_url

def row(d,kind,url=''):
    x=['']*19;x[0]=d;x[2]='Facebook';x[8]=kind;x[12]=url;return x

def post(id,kind,d,url=None):return {'id':id,'kind':kind,'format':'Carousel' if kind=='post' else 'Reel','date':date.fromisoformat(d),'url':url or 'https://www.facebook.com/posts/'+id}
class Tests(unittest.TestCase):
    def test_engagement(self):
        self.assertEqual(engagement(6,0,2),8)
        self.assertEqual(engagement(0,0,0),0)

    def test_one_missing_metric(self):
        for counts, expected in [((None,3,4),7), ((2,None,4),6), ((2,3,None),5)]:
            with self.subTest(counts=counts):
                self.assertEqual(engagement(*counts),expected)

    def test_two_missing_metrics(self):
        for counts, expected in [((0,None,None),0), ((None,3,None),3), ((None,None,4),4)]:
            with self.subTest(counts=counts):
                self.assertEqual(engagement(*counts),expected)

    def test_no_valid_metrics(self):
        self.assertIsNone(engagement(None,None,None))
        self.assertIsNone(engagement(False,-1,'0'))
    def test_timezone(self):self.assertEqual(str(timestamp('2026-11-05T18:00:00+00:00').date()),'2026-11-06')
    def test_format(self):
        p=[post('1','post','2025-11-05'),post('2','reel','2025-11-05')];a,b=match([row('05/11/2025','Carousel'),row('05/11/2025','Reel')],p);self.assertEqual([x[1]['id'] for x in a],['1','2'])
    def test_ambiguity(self):
        a,b=match([row('05/11/2025','Carousel')],[post('1','post','2025-11-05'),post('2','post','2025-11-05')]);self.assertFalse(a);self.assertEqual(b[0]['reason'],'AMBIGUOUS_MATCH')
    def test_exact_before_adjacent(self):
        a,b=match([row('05/11/2025','Reel'),row('06/11/2025','Reel')],[post('2','reel','2025-11-06')],1);self.assertEqual(a[0][0]['row'],7)
    def test_url(self):self.assertFalse(fb_url('https://facebook.com.evil.example/'));self.assertTrue(fb_url('https://www.facebook.com/reel/123/'))

    def test_verified_link_takes_priority_over_date_and_format(self):
        reel = post('2117934129595167', 'reel', '2026-11-30')
        rows = [
            row('30/11/2026', 'Reel'),
            row('23/11/2026', 'Carousel', 'https://www.facebook.com/share/r/1MMiYuK4AZ/?tracking=1'),
        ]
        pairs, issues = match(rows, [reel])
        self.assertEqual([(target['row'], item['id']) for target, item in pairs], [(7, reel['id'])])
        self.assertEqual(issues, [{'row':6,'reason':'NOT_FOUND'}])
        self.assertEqual(rows[1][0], '23/11/2026')

    def test_duplicate_and_unverified_links_do_not_fall_back(self):
        url = 'https://www.facebook.com/reel/123/'
        posts = [post('123', 'reel', '2026-11-30', url),
                 post('456', 'reel', '2026-11-30')]
        pairs, issues = match([row('30/11/2026', 'Reel', link) for link in (
            url, url, 'https://www.facebook.com/reel/789/')], posts)
        self.assertFalse(pairs)
        self.assertEqual({i['row']:i['reason'] for i in issues},
                         {6:'DUPLICATE_LINK',7:'DUPLICATE_LINK',8:'UNVERIFIED_LINK'})

from unittest.mock import patch, Mock, MagicMock
import agent
class SyncTests(unittest.TestCase):
    def test_relative_reel_uses_linked_post_for_engagement(self):
        created='2026-11-19T10:36:39+0000'
        reel={'id':'42','created_time':created,'permalink_url':'/reel/42/'}
        url='https://www.facebook.com/reel/42/'
        linked={'id':'1_2','created_time':created,'permalink_url':url}
        with patch.object(agent,'graph',return_value={'id':agent.PAGE}), patch.object(agent,'pages',side_effect=[[linked],[reel]]):
            items,_=agent.collect()
        self.assertEqual(len(items),1)
        self.assertEqual((items[0]['id'],items[0]['url']),('42',url))
        fields=[{'reactions':{'summary':{'total_count':2}}},{'comments':{'summary':{'total_count':1}}},{'shares':{'count':3}}]
        with patch.object(agent,'graph',side_effect=fields) as graph, patch.object(agent,'metric',return_value=49) as metric:
            result=agent.metrics(items[0])
        self.assertEqual([call.args[0] for call in graph.call_args_list],['1_2']*3)
        self.assertEqual(metric.call_args.args[:2],('42','video_insights'))
        self.assertEqual((result['views'],result['engagement']),(49,6))

    def test_keep_reach_header_and_write_views(self):
        header=['']*19
        for i,v in {0:'Ngày đăng',2:'Kênh',8:'Định dạng',11:'Trạng thái',12:'Link bài',13:'Reach',14:'Tương tác',15:'Lead tư vấn',16:'Tỉ lệ tương tác'}.items(): header[i]=v
        r=row('05/11/2025','Carousel'); r[13]='31'; r[14]='4'
        p=post('1','post','2025-11-05')
        with patch.object(agent,'sheets',return_value=Mock()), patch.object(agent,'read',side_effect=[[header],[r],[r],[]]), patch.object(agent,'collect',return_value=([p],{'posts_fetched':1,'reels_fetched':0})), patch.object(agent,'metrics',return_value={'views':344,'engagement':9}), patch.object(agent,'write') as write, patch.object(agent,'LOG',MagicMock()):
            result=agent.run(dry=False)
            self.assertEqual(result['sheet_reach_definition'],'total_views')
            self.assertEqual(write.call_args.args[2],{'L':'Đã đăng','M':p['url'],'N':344,'O':9})
    def test_missing_shares_logged_and_remaining_counts_summed(self):
        with patch.object(agent,'graph',side_effect=[{'reactions':{'summary':{'total_count':6}}},{'comments':{'summary':{'total_count':0}}},{}]),patch.object(agent,'metric',return_value=344):
            m=agent.metrics({'id':'1','kind':'reel'})
            self.assertEqual(m['views'],344)
            self.assertEqual(m['engagement'],6)
            self.assertIsNone(m['shares'])
            self.assertIn('shares unavailable',m['warnings'])
    def test_no_unique_reach_fallback(self):
        with patch.object(agent,'graph',return_value={}),patch.object(agent,'metric',return_value=None) as metric:
            m=agent.metrics({'id':'1','kind':'post'})
            self.assertIsNone(m['views']); self.assertEqual(metric.call_count,1)
            self.assertNotIn('unique',metric.call_args.args[2])



class CommitTests(unittest.TestCase):
    def test_reviewed_changes_only(self):
        header=['']*19
        for i,v in {0:'Ngày đăng',2:'Kênh',8:'Định dạng',11:'Trạng thái',12:'Link bài',13:'Reach',14:'Tương tác',15:'Lead tư vấn',16:'Tỉ lệ tương tác'}.items(): header[i]=v
        r=row('05/11/2025','Reel'); item={'row':6,'status':'PARTIAL','source_row':r,'changes':{'N':344}}
        with patch.object(agent,'sheets'),patch.object(agent,'read',side_effect=[[header],[r],[]]),patch.object(agent,'write') as w,patch.object(agent,'LOG',MagicMock()):
            result=agent.commit_preview({'results':[item]}); self.assertEqual(result['results'][0]['outcome'],'WRITTEN');self.assertEqual(w.call_args.args[2],{'N':344})
    def test_changed_row_not_written(self):
        header=['']*19
        for i,v in {0:'Ngày đăng',2:'Kênh',8:'Định dạng',11:'Trạng thái',12:'Link bài',13:'Reach',14:'Tương tác',15:'Lead tư vấn',16:'Tỉ lệ tương tác'}.items(): header[i]=v
        r=row('05/11/2025','Reel');new=r.copy();new[12]='changed';item={'row':6,'status':'OK','source_row':r,'changes':{'N':344}}
        with patch.object(agent,'sheets'),patch.object(agent,'read',side_effect=[[header],[new]]),patch.object(agent,'write') as w,patch.object(agent,'LOG',MagicMock()):
            result=agent.commit_preview({'results':[item]});self.assertEqual(result['results'][0]['outcome'],'NOT_WRITTEN');w.assert_not_called()

if __name__=='__main__':unittest.main()
