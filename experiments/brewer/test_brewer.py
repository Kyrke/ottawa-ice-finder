import unittest
from brewer import extract, interval, date, Path, compare, URL

class BrewerTest(unittest.TestCase):
    def setUp(self):
        self.html = Path(__file__).with_name('holiday.html').read_text()
        self.first = date(2026,12,21)

    def test_dates(self):
        days = extract(self.html,self.first,14)
        self.assertEqual(days['2026-12-24'],[['12:00','13:30']])
        self.assertEqual(days['2027-01-01'],[])
        self.assertEqual(days['2027-01-03'],[['12:30','14:00']])
        self.assertEqual(sum(map(len,days.values())),11)

    def test_missing_page(self):
        with self.assertRaises(ValueError):
            extract('Access denied',self.first,14)

    def test_times(self):
        self.assertEqual(interval('11 – 1 pm'),['11:00','13:00'])
        with self.assertRaises(ValueError):
            interval('9 - unknown')

    def test_mismatch(self):
        fixture = dict(facilityUrl=URL,name='public swim',weekday='2026-12-21',
                       startTime='13:00',endTime='15:00')
        self.assertIn('2026-12-21',compare(extract(self.html,self.first,1),{'activity':[fixture]}))
