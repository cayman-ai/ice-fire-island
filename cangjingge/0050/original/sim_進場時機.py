import csv, sys, statistics as st
D=sys.argv[1]; FEE,TAX=0.001425,0.001; M=10000
px={}
for r in csv.DictReader(open(D+'/fmsrfk.csv')):
    h,l,a=float(r['high']),float(r['low']),float(r['avg'])
    if r['ym']<'2025-06': h,l,a=h/4,l/4,a/4
    px[r['ym']]=(h,l,a)
months=sorted(px)
div={}
for r in csv.DictReader(open(D+'/div.csv')):
    amt=float(r['amount_per_unit_raw'])/(4 if r['note']=='pre-split' else 1)
    div[r['exdate'][:7]]=div.get(r['exdate'][:7],0)+amt
def irr(f):
    lo,hi=-0.99,1.0
    for _ in range(200):
        mid=(lo+hi)/2
        if sum(x/(1+mid)**i for i,x in enumerate(f))>0: lo=mid
        else: hi=mid
    return (1+mid)**12-1
def sim(i0,n,kind,lump=1_000_000):
    sh=0;pend=0;flows=[];prin=0;rec=None
    for k in range(n):
        m=months[i0+k];h,l,a=px[m]
        inv = M if kind=='dca' else (lump if k==0 else 0)
        prin+=inv; flows.append(-inv)
        b=inv+pend; pend=0
        if b>0: sh+=b/(h*(1+FEE))
        if m in div: pend+=sh*div[m]
        v=sh*l+pend
        if rec is None and k>0 and v>=prin: rec=k
    v=sh*px[months[i0+n-1]][1]*(1-FEE-TAX)+pend
    flows[-1]+=v
    return irr(flows), v/prin-1, rec
# peaks: running-high month followed by >=20% fall in low
peaks=[];i=0
start=months.index('2003-07')
pk_i=start
for j in range(start,len(months)):
    if px[months[j]][0]>px[months[pk_i]][0]: pk_i=j
    if px[months[j]][1]<=px[months[pk_i]][0]*0.8 and (not peaks or peaks[-1]!=pk_i):
        peaks.append(pk_i)
peaks=sorted(set(peaks))
print('peaks',[months[p] for p in peaks])
out=csv.writer(open(D+'/results_entry.csv','w'))
out.writerow(['區塊','起點','做法','持有','年化%','總報酬%','回本月數'])
for p in peaks:
    for kind in ('dca','lump'):
        for yrs in (5,10):
            n=yrs*12
            if p+n>len(months): 
                n=len(months)-p; lab=f'到今天({n//12}年{n%12}月)'
            else: lab=f'{yrs}年'
            r,t,rec=sim(p,n,kind)
            out.writerow(['高點進場',months[p],kind,lab,round(r*100,2),round(t*100,1),rec if rec is not None else '未回本'])
            print(months[p],kind,lab,f'{r*100:6.2f}% 總{t*100:6.1f}% 回本{rec}')
            if lab.startswith('到今天'): break
for yrs in (5,10,15):
    n=yrs*12
    for kind in ('dca','lump'):
        rs=[];neg=0;res=[]
        for i0 in range(start,len(months)-n+1):
            r,t,_=sim(i0,n,kind); rs.append(r); res.append((r,months[i0]))
            if t<0: neg+=1
        res.sort()
        out.writerow(['固定持有',f'{len(rs)}個起點',kind,f'{yrs}年',f'最差{res[0][0]*100:.2f}({res[0][1]})/中位{st.median(rs)*100:.2f}/最好{res[-1][0]*100:.2f}({res[-1][1]})','',f'虧錢比例{neg/len(rs)*100:.0f}%'])
        print(yrs,kind,len(rs),f'worst {res[0][0]*100:.2f} {res[0][1]} med {st.median(rs)*100:.2f} best {res[-1][0]*100:.2f} {res[-1][1]} loss {neg/len(rs)*100:.0f}%')
