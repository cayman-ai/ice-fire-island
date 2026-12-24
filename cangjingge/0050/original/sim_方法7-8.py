import csv, sys
D=sys.argv[1]
FEE,TAX=0.001425,0.001; M=10000; FINAL=89.25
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
rate={int(r['year']):float(r['rate_pct'])/100 for r in csv.DictReader(open(D+'/rate.csv'))}
def irr(f):
    lo,hi=-0.99,1.0
    for _ in range(200):
        mid=(lo+hi)/2
        if sum(x/(1+mid)**i for i,x in enumerate(f))>0: lo=mid
        else: hi=mid
    return (1+mid)**12-1
def ma12(i):
    ms=months[max(0,i-11):i+1]; return sum(px[m][2] for m in ms)/len(ms)
def run(kind,start='2003-07',w=1.0):
    sh=cash=0.0; pend=0.0; flows=[]; nav=1; navs=[]; prev=None; prin=0; under=0; trades=0
    invested=True
    ms=[m for m in months if m>=start]
    for m in ms:
        h,l,a=px[m]; i=months.index(m); y=int(m[:4])
        cash*=1+rate.get(y,rate[max(rate)])/12
        prin+=M; flows.append(-M)
        buy=pend; pend=0
        if kind=='s1': buy+=M
        elif kind=='ma':
            sig = i>=12 and px[months[i-1]][2] < ma12(i-1)
            if invested and sig:
                if sh>0: cash+=sh*l*(1-FEE-TAX); sh=0; trades+=1
                invested=False
            elif not invested and not sig:
                invested=True; buy+=cash; cash=0
            if invested: buy+=M
            else: cash+=M+buy; buy=0
        elif kind=='mix':
            buy+=M*w; cash+=M*(1-w)
            if m[5:]=='01' and sh>0:
                tot=sh*a+cash; tgt=tot*w; cur=sh*a
                if cur>tgt:
                    s=(cur-tgt)/a; sh-=s; cash+=s*l*(1-FEE-TAX); trades+=1
                else:
                    add=min(cash,tgt-cur); cash-=add; buy+=add
        if buy>0: sh+=buy/(h*(1+FEE)); trades+=1
        if m in div: pend+=sh*div[m]
        v=sh*l+cash+pend
        if prev: nav*=(v-M)/prev
        navs.append(nav); prev=v
        under=min(under,v/prin-1)
    fin=sh*FINAL*(1-FEE-TAX)+cash+pend; flows[-1]+=fin
    pk=navs[0]; mdd=0
    for n in navs: pk=max(pk,n); mdd=min(mdd,n/pk-1)
    # worst calendar-year return (TWR)
    yr={}
    for m,n in zip(ms,navs): yr.setdefault(m[:4],[]).append(n)
    ys=sorted(yr); worst=0
    for k in range(1,len(ys)):
        worst=min(worst,yr[ys[k]][-1]/yr[ys[k-1]][-1]-1)
    return dict(prin=prin,fin=fin,irr=irr(flows),mdd=mdd,under=under,worst=worst,trades=trades)
out=csv.writer(open(D+'/results_678.csv','w'))
out.writerow(['方法','起點','投入本金','期末價值','年化(IRR)%','最大回撤%','最大帳面虧損%','最差年度%'])
def show(name,start,r):
    out.writerow([name,start,round(r['prin']),round(r['fin']),round(r['irr']*100,2),round(r['mdd']*100,1),round(r['under']*100,1),round(r['worst']*100,1)])
    print(f"{name:14s}{start} 本金{r['prin']/1e4:6.0f}萬 期末{r['fin']/1e4:7.0f}萬 IRR{r['irr']*100:6.2f}% MDD{r['mdd']*100:6.1f}% 帳面最差{r['under']*100:6.1f}% 最差年{r['worst']*100:6.1f}%")
show('1 只買不賣','2003-07',run('s1'))
show('7 年線停損','2003-07',run('ma'))
for w in (0.7,0.5,0.3):
    show(f'8 股債{int(w*10)}:{10-int(w*10)}','2003-07',run('mix',w=w))
