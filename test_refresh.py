from refresh import *
import unittest

class Test(unittest.TestCase):
    def test_market(self):
        s=visible('<script>0</script><tr><th>รมควัน</th><th>แผ่นดิบ</th><th>น้ำยาง</th><th>ก้อนถ้วย</th></tr><tr><td>16 ธ.ค.</td><td>–</td><td>85.05▼</td><td>86.00▼</td><td>78.29▲</td></tr>')
        rows=central(s,'2026-12')
        self.assertNotIn('smoke',rows)
        self.assertEqual(rows['cup']['2026-12-16'],78.29)
        self.assertEqual(rows['latex']['2026-12-16'],86)
    def test_factory(self):
        self.assertEqual(factory('น้ำยางสด 18 ธันวาคม 2569 85.00 -')['factory'],{'2026-12-18':85})
    def test_stock(self):
        for d in ['18 Dec 2026','18 ธ.ค. 2569']:
            self.assertEqual(stock('ข้อมูลล่าสุด : '+d+' 11:07:51 ล่าสุด 8.62 เปิด ราคาปิดก่อนหน้า 8.58'),['2026-12-18 11:07:51',8.62,8.58])
    def test_malformed(self):
        with self.assertRaises(ValueError): central('','2026-12')
        with self.assertRaises(ValueError): factory('น้ำยางสด -')
    def test_rss(self):
        self.assertEqual(headlines('<rss><channel><item><title>abc</title><link>https://example.org</link><pubDate>Fri, 18 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>')[0][0],'2026-12-18')
    def test_failure(self):
        d=json.loads((ROOT/'data.json').read_text(encoding='utf8'))
        before=json.dumps(d['series'])
        def fail(url): raise TimeoutError()
        update(d,fail)
        self.assertEqual(len(d['errors']),8)
        self.assertEqual(before,json.dumps(d['series']))
