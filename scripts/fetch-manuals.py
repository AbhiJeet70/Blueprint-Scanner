import json,os,re,sys,urllib.request as u,concurrent.futures as c
B='https://huggingface.co/datasets/enginuity2025/enginuity-bench/resolve/main/'
A='https://huggingface.co/api/datasets/enginuity2025/enginuity-bench/tree/main/'
def tree(p):
    out=[];url=A+p+'?limit=1000'
    while url:
        r=u.urlopen(url,timeout=30);out+=json.load(r);m=re.search(r'<([^>]+)>; rel="next"',r.headers.get('Link') or '');url=m and m[1]
    return out
def get(p):
    f=p.replace('task-1-component-identification/results/','')
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f),exist_ok=True)
        for i in range(3):
            try: d=u.urlopen(B+p,timeout=30).read();break
            except Exception as e: err=e
        else: return str(err)
        open(f,'wb').write(d)
todo=[]
for d in ('data-1','data-2','data-6','data-9'):
    b='task-1-component-identification/results/'+d
    todo.append(b+'/dataset_manifest_local.tsv')
    if d!='data-1': todo+=[x['path'] for x in tree(b+'/table_data') if x['path'].endswith('.tsv')]
print(len(todo))
with c.ThreadPoolExecutor(12) as ex: print('failed',[e for e in ex.map(get,todo) if e][:5])
