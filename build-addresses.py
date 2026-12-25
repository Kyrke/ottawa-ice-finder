"""Build local address shards from Ottawa Municipal Address Points CSV.
https://hub.arcgis.com/api/v3/datasets/03ba03fdf8e2486ca94fe64ad2c99102_0/downloads/data?format=csv&spatialRefId=4326&where=1%3D1
Run python3 build-addresses.py path/to/ottawa.csv from project root.
"""
import csv,json,re,sys
from pathlib import Path
from collections import defaultdict
out=Path('dist/addresses')
out.mkdir(exist_ok=True)
groups=[defaultdict(list) for _ in range(64)]
names={}
postal=defaultdict(set)
with open(sys.argv[1],encoding='utf-8-sig') as f:
 for row in csv.DictReader(f):
  if row['ADDRTYPE']!='Main' or not row['ADDRNUM'].isdigit(): continue
  n=int(row['ADDRNUM'])
  en,fr,root=[row[k].strip() for k in ['FULL_ROADNAME_EN','FULL_ROADNAME_FR','ROAD_NAME']]
  if not en:continue
  i=names.setdefault((en,fr,root),len(names))
  x,y=[round(float(row[c])*100000) for c in ['X','Y']]
  groups[n%64][n].append([i,x,y,row['QUALIFIER'].strip()])
  code=row['POSTAL_CODE'].strip().replace(' ','').upper()
  if re.fullmatch('[A-Z][0-9][A-Z][0-9][A-Z][0-9]',code):postal[code].add((x,y))
def write(k,d):
 (out/(str(k)+'.json')).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')))
for i,g in enumerate(groups):write(i,g)
write('roads',list(names))
write('postal',{code:[round(sum(v)/len(v)) for v in zip(*points)] for code,points in postal.items()})
print(len(names),len(postal),sum(len(v) for g in groups for v in g.values()))
