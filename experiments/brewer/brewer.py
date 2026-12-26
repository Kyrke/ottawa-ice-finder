"""Compare dated Brewer public swim tables with a local OttRec export."""
import argparse
from datetime import date, datetime, timedelta
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.request import urlopen

URL = 'https://ottawa.ca/en/recreation-and-parks/facilities/place-listing/brewer-pool-and-arena'


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.cell = None
        self.row = None

    def handle_starttag(self, tag, attrs):
        if tag == 'table':
            self.tables.append([])
        elif tag == 'tr':
            self.row = []
        elif tag in ('td', 'th'):
            self.cell = []
        elif tag == 'br' and self.cell is not None:
            self.cell.append(', ')

    def handle_data(self, text):
        if self.cell is not None:
            self.cell.append(text)

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.row is not None and self.cell is not None:
            self.row.append(' '.join(''.join(self.cell).split()))
            self.cell = None
        elif tag == 'tr' and self.tables and self.row:
            self.tables[-1].append(self.row)
            self.row = None


def interval(text):
    left, right = re.split(r'\s*(?:–|—|-| to )\s*', text.lower().strip())
    def clock(token):
        if token == 'noon':
            return '12:00'
        token = token.replace(' ', '')
        fmt = '%I:%M%p' if ':' in token else '%I%p'
        return datetime.strptime(token, fmt).strftime('%H:%M')
    end = clock(right)
    if left != 'noon' and not left.endswith(('am', 'pm')):
        # Infer the omitted suffix only for short same-day drop-ins.
        choices = [clock(left + suffix) for suffix in ('am','pm')]
        candidates = [t for t in choices if t < end]
        if not candidates:
            raise ValueError(text)
        start = max(candidates)
    else:
        start = clock(left)
    minutes = lambda t: int(t[:2])*60 + int(t[3:])
    if not 0 < minutes(end) - minutes(start) <= 360:
        raise ValueError('Review ambiguous interval: ' + text)
    return [start, end]


def extract(html, first, days):
    parser = Tables()
    parser.feed(html)
    wanted = {(first+timedelta(days=i)).strftime('%A, %B %d').replace(' 0',' '):
              (first+timedelta(days=i)).isoformat() for i in range(days)}
    result = {}
    for table in parser.tables:
        if not table:
            continue
        header = table[0]
        if not any(label in wanted for label in header):
            continue
        for row in table[1:]:
            if row[0].casefold() != 'public swim':
                continue
            if len(header) != len(row):
                raise ValueError('Table columns changed')
            for label, value in zip(header, row):
                if label not in wanted:
                    continue
                day = wanted[label]
                if day in result:
                    raise ValueError('Duplicate schedule on '+day)
                result[day] = [] if value.lower() == 'n/a' else sorted(
                    interval(part) for part in value.split(',') if part.strip())
                if not result[day] and value.lower() != 'n/a':
                    raise ValueError('Blank time on '+day)
    missing = set(wanted.values()) - result.keys()
    if missing:
        raise ValueError('Missing dated public swim columns: '+str(sorted(missing)))
    return result


def compare(city, feed):
    rows = [a for a in feed['activity'] if a['facilityUrl']==URL and a['name']=='public swim']
    if not rows or not any(a['weekday'] in city for a in rows):
        raise ValueError('No matching dated Brewer schedule in export')
    differences = {}
    for day, times in city.items():
        listed = sorted([a['startTime'],a['endTime']] for a in rows if a['weekday']==day)
        if times != listed:
            differences[day] = dict(city=times, ottrec=listed)
    return differences


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--start', type=date.fromisoformat, required=True)
    cli.add_argument('--days', type=int, default=14, choices=range(1,32))
    cli.add_argument('--html', type=Path, help='Saved City page or table excerpt')
    cli.add_argument('--compare', type=Path, help='OttRec JSON or dist/pools.json')
    args = cli.parse_args()
    if args.html:
        html = args.html.read_text(encoding='utf-8')
    else:
        with urlopen(URL, timeout=20) as response:
            html = response.read().decode('utf-8')
    city = extract(html, args.start, args.days)
    print(json.dumps(city, indent=2))
    if args.compare:
        diff = compare(city, json.loads(args.compare.read_text(encoding='utf-8')))
        print(json.dumps(dict(days=len(city), sessions=sum(map(len,city.values())), differences=diff)))
        raise SystemExit(bool(diff))
