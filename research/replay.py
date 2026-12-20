"""NeuroAtlas V55 public research core. Python >=3.10. No packages, network or personal data."""
from pathlib import Path
import sys,json,math,statistics as st
def choose(s,g,b,uniform=False):
    assert 0<=b<=1 and len(s)==len(g) and all(len(a)==len(s) for a in g)
    def cost(w):
        return max(0.,sum(u*sum(a*z for a,z in zip(row,w)) for u,row in zip(w,g)))
    order=[1] if uniform else sorted(set(s),reverse=True)
    best=[0.]*len(s)
    for t in order:
        cand=[1. if uniform or x>=t else 0. for x in s]
        if cost(cand)<=b:best=cand;continue
        base=[float(not uniform and x>t) for x in s]
        if cost(base)>b:continue
        # This is a feasible prefix followed by a candidate tied block.
        mix=lambda q:[a+q*(z-a) for a,z in zip(base,cand)]
        lo,hi=0.,1.
        for _ in range(55):
            h=(lo+hi)/2
            if cost(mix(h))<=b:lo=h
            else:hi=h
        best=mix(lo)
    return best,cost(best)
def nondominated(d,benefit,cost):
    def dominates(a,b):
        return a[benefit]>=b[benefit] and a[cost]<=b[cost] and (a[benefit]>b[benefit] or a[cost]<b[cost])
    return [k for k,v in d.items() if not any(dominates(q,v) for q in d.values())]
def audit(d):
    pairs=d['pairs'];assert len(pairs)==54
    for r in pairs:
        for method,cap in [('adaptive',.01),('uniform',.01),('tight',.001),('loose',.05)]:
            w,e=choose(r['scores'],r['gram'],cap,method=='uniform')
            assert len(w)==len(r['decisions'][method]) and e<=cap+1e-12
            assert all(abs(a-b)<1e-8 for a,b in zip(w,r['decisions'][method]))
    print('Verified 216 decisions on 54 reference pairs')
    avg=st.mean;med=st.median
    by={}
    for m in d['summary']['methods']:
        values=[q['metrics'][m] for q in pairs if m in q['metrics']]
        assert len(values)==d['summary']['methods'][m]['n']
        r={k:avg(v[k] for v in values) for k in values[0]}
        for k,v in r.items():assert abs(v-d['summary']['methods'][m][k])<1e-8
        by[m]=r
        print('%-9s n=%2d  gain %7.3f dB   PSD error %6.3f dB'%(m,len(values),r['gain'],r['psd']))
    frontier=nondominated(by,'gain','psd');assert set(frontier)==set(d['summary']['frontier'])
    valid={k:v for k,v in by.items() if 'distortion' in v}
    assert set(nondominated(valid,'attenuation','distortion'))==set(d['summary']['frozenFrontier'])
    positive=[r for r in pairs if r['metrics']['all']['gain']>1e-8]
    trade=sum(q['metrics']['all']['psd']>q['metrics']['keep']['psd']+1e-9 for q in positive)
    print('Higher SNR and higher spectral error',trade,'of',len(positive),'improved pairs')
    assert [trade,len(positive)]==d['summary']['discordant']
    for m in d['summary']['erp']:
        subset=[x for x in d['erp'] if x['policy']==m and int(x['subject'][-3:])>5]
        assert len(subset)==35
        assert abs(med(x['fp1_rms_drop_pct'] for x in subset)-d['summary']['erp'][m]['blink'])<1e-8
        assert abs(avg(x['p3_delta_uV'] for x in subset)-d['summary']['erp'][m]['delta'])<1e-8
        score=[]
        for x in d['bci']:
            if x['method']!=m:continue
            a,b=x['truth'],x['predicted']
            score.append(avg(avg(q==z for q,z in zip(a,b) if q==label) for label in '01'))
        assert len(score)==40 and abs(avg(score)-d['summary']['bci'][m]['ba'])<1e-8
    for group in d['summary']['pipelines']:
        rows=[r for r in d['pipeline'] if r['first']+' / '+r['second']==group]
        assert len(rows)==12 and abs(med(float(r['mean_match']) for r in rows)-d['summary']['pipelines'][group]['match'])<1e-8
    print('Checked ERP, decoder predictions and three solver comparisons')
    print('Mean gain / spectral error frontier',', '.join(frontier))
    print('Frozen operator frontier',', '.join(d['summary']['frozenFrontier']))
    if 'stress' in d:
        for name,v in d['stress'].items():
            for m,q in v.items():
                cases=[e['metrics'][m] for e in d['perturbations'] if e['condition']==name and m in e['metrics']]
                assert len(cases)==q['n'] and abs(q['gain']-avg(r['gain'] for r in cases))<1e-8
        print('Checked perturbation cells',len(d['stress']))
if __name__=='__main__':
    target=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).with_name('evidence.json')
    audit(json.loads(target.read_text()))

