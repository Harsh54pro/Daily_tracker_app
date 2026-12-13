import openpyxl, json, datetime, collections, pathlib

root = pathlib.Path(__file__).resolve().parents[1]
wb = openpyxl.load_workbook(root / 'study tracker.xlsx', data_only=True)
formulas = openpyxl.load_workbook(root / 'study tracker.xlsx', data_only=False)
issues, records = [], []
def serial(v):
    if isinstance(v, (datetime.datetime, datetime.date, datetime.time)): return v.isoformat()
    if isinstance(v, datetime.timedelta): return v.total_seconds()
    return v
def seconds(v):
    if isinstance(v, datetime.time): return v.hour*3600+v.minute*60+v.second+v.microsecond/1e6
    if isinstance(v, datetime.timedelta): return v.total_seconds()
    if isinstance(v, (int,float)): return v*86400
    return None
def stamp(day, value):
    if isinstance(value, datetime.datetime): value=value.time()
    if isinstance(value, datetime.time): return datetime.datetime.combine(day.date(),value)
    return None
for sheet, start, width in [('Daily_track',3,10),('General_knowledge',2,5)]:
    s=wb[sheet]
    rows=sorted({c.row for c in s._cells.values() if c.value is not None and c.column<=width and c.row>=start})
    for r in rows:
        a=[s.cell(r,c).value for c in range(1,width+1)]
        if not isinstance(a[0],datetime.datetime):
            issues.append({'sheet':sheet,'row':r,'issue':'Missing or invalid date; not imported','original':[serial(v) for v in a]}); continue
        if a[0].year < 2020 or a[0].year > 2030:
            issues.append({'sheet':sheet,'row':r,'issue':'Implausible date; quarantined for review','original':[serial(v) for v in a]}); continue
        raw={s.cell(start-1,c).value or str(c):serial(a[c-1]) for c in range(1,width+1)}
        if sheet=='Daily_track':
            duration=seconds(a[3]); begin=stamp(a[0],a[1]); end=stamp(a[0],a[2])
            if duration is None or duration<=0 or not begin or not end:
                issues.append({'sheet':sheet,'row':r,'issue':'Missing or invalid duration/timestamps; not imported','original':raw}); continue
            if end<begin: end+=datetime.timedelta(days=1)
            if abs((end-begin).total_seconds()-duration)>2: issues.append({'sheet':sheet,'row':r,'issue':'Cached duration disagrees with timestamps; retained cached duration'})
            p=a[7] if isinstance(a[7],(float,int)) and 0<=a[7]<=1 else None
            if p is None: issues.append({'sheet':sheet,'row':r,'issue':'Productivity unknown; focus estimate omitted'})
            record={'id':f'excel-{sheet}-{r}','source':'historical','date':a[0].date().isoformat(),'start':begin.isoformat()+'+05:30','end':end.isoformat()+'+05:30','subject':str(a[4] or 'Unclassified').strip(),'aim':str(a[5] or '').strip(),'method':str(a[6] or '').strip(),'project':'','tags':[],'notes':str(a[9] or ''),'gross':round(duration),'focus':round(duration*p) if p is not None else None,'distraction':round(duration*(1-p)) if p is not None else None,'breaks':0,'events':[],'raw':raw,'originalFormulas':{formulas[sheet].cell(r,c).coordinate:str(formulas[sheet].cell(r,c).value) for c in range(1,width+1) if formulas[sheet].cell(r,c).data_type=='f'}}
        else:
            if not isinstance(a[4],(int,float)) or a[4]<=0:
                issues.append({'sheet':sheet,'row':r,'issue':'Missing or invalid activity minutes; not imported','original':raw});continue
            record={'id':f'excel-{sheet}-{r}','source':'historical','date':a[0].date().isoformat(),'subject':str(a[1] or 'Other').strip(),'aim':str(a[3] or '').strip(),'method':'Secondary','project':'','tags':[],'notes':str(a[2] or ''),'gross':round(a[4]*60),'focus':None,'distraction':None,'breaks':0,'events':[],'secondary':True,'raw':raw}
        records.append(record)
seen=set()
for r in records:
    key=(r['date'],r.get('start'),r['subject'],r['gross'],r['notes'])
    if key in seen: issues.append({'id':r['id'],'issue':'Possible duplicate; retained for review'})
    seen.add(key)
report={'records':records,'issues':issues,'summary':{'studyRecords':sum(not r.get('secondary') for r in records),'activities':sum(bool(r.get('secondary')) for r in records),'grossHours':sum(r['gross'] for r in records if not r.get('secondary'))/3600,'secondaryHours':sum(r['gross'] for r in records if r.get('secondary'))/3600,'firstDate':min(r['date'] for r in records),'lastDate':max(r['date'] for r in records)},'sheets':[{'name':s.title,'nonemptyCells':sum(c.value is not None for c in s._cells.values()),'formulas':sum(c.data_type=='f' for c in s._cells.values()),'uncachedFormulas':sum(c.data_type=='f' and wb[s.title][c.coordinate].value is None for c in s._cells.values()),'charts':len(s._charts),'pivots':len(s._pivots)} for s in formulas]}
(root/'private').mkdir(exist_ok=True)
(root/'private'/'workbook.json').write_text(json.dumps(report,default=str),encoding='utf-8')
print(json.dumps({'summary':report['summary'],'sheets':report['sheets'],'issues':len(issues),'issueTypes':dict(collections.Counter(i['issue'] for i in issues))},indent=2))
