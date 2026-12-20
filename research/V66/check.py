"""Independent CPU audit from the raw BDF. Execute after score.cjs."""
import base64
import csv
import json
import sys
from pathlib import Path
import numpy as np
from scipy.special import softmax

CHANNELS = "P7 P5 P3 P1 Pz P2 P4 P6 P8 PO7 PO3 POz PO4 PO8 O1 Oz O2".split()


def read_eeg(path, onsets):
    buf = np.memmap(path, dtype='u1', mode='r')
    ns = int(bytes(buf[252:256]))
    assert float(bytes(buf[244:252])) == 1
    offset, cols = 256, []
    for length in [16,80,8,8,8,8,8,80,8]:
        cols.append([bytes(buf[offset+i*length:offset+(i+1)*length]).strip() for i in range(ns)])
        offset += ns*length
    samples = np.array(cols[8], int)
    data = buf[int(bytes(buf[184:192])):].reshape(-1, 3*samples.sum())
    idx = onsets[:,None] + np.arange(-200,180)
    features = np.empty((len(onsets),2,12,17))
    for k,name in enumerate(CHANNELS):
        j = cols[0].index(name.encode())
        assert samples[j] == 1000
        start = 3*samples[:j].sum()
        b = data[:,start:start+3000].reshape(-1,3).astype('i4')
        d = b[:,0] + (b[:,1]<<8) + (b[:,2]<<16)
        d[d>=2**23] -= 2**24
        lo, hi, d0, d1 = (float(col[j]) for col in cols[3:7])
        factor = {b'uV':1,b'mV':1e3,b'V':1e6}[cols[2][j]]
        y = (((d-d0)*(hi-lo)/(d1-d0)+lo)*factor).astype('f4')[idx].astype(float)
        features[:,0,:,k] = y[:,80:200].reshape(-1,12,10).mean(2)-y[:,:80].mean(1,keepdims=True)
        features[:,1,:,k] = y[:,260:].reshape(-1,12,10).mean(2)-y[:,120:200].mean(1,keepdims=True)
    return (features-features.mean(3,keepdims=True)).reshape(-1,2,204)


def spd(x):
    raw=x.reshape(-1,12,17)
    u=raw-raw.mean(1,keepdims=True)
    c=u.transpose(0,2,1)@u
    c=c*(.75*17)/np.trace(c,axis1=1,axis2=2)[:,None,None]+.25*np.eye(17)
    d,v=np.linalg.eigh(c)
    return ((v*np.log(d)[:,None,:])@v.transpose(0,2,1)).reshape(-1,289)


def pool(x,y):
    return np.stack([x[y==i].mean(0) for i in range(200)])


def contrast(train,test,fit,choices):
    # Cartesian embedding via Cholesky of the packed cosine matrix.
    # Optimize the primal projection directly instead of the JS dual.
    center=train[fit].mean(0)
    def normalize(a):
        return (a-center)/np.linalg.norm(a-center,axis=1,keepdims=True)
    a=normalize(train[fit])
    z=clip[fit]
    w=np.zeros((102,200))
    for _ in range(10):
        prob=softmax(a@w@z.T,axis=1)
        w+=1.5*a.T@(z-prob@z)
    return normalize(test)@w@clip[choices].T


def stats(z,y,r):
    rank=1+(z>z[np.arange(len(y)),y,None]).sum(1)
    assert np.all((z==z[np.arange(len(y)),y,None]).sum(1)==1)
    np.testing.assert_allclose([np.mean(rank==1),np.mean(rank<=5),rank.mean()],
        [r['top1'],r['top5'],r['meanRank']],atol=1e-10)


folder,work=map(Path,sys.argv[1:])
roots=Path(__file__).resolve().parents[2]
js=next((roots/d/'vision-reference.js') for d in ('dist','docs') if (roots/d/'vision-reference.js').is_file())
raw=json.loads(js.read_text().split('const VisionReference=')[1].split(';')[0])
g=np.eye(200)
g[np.triu_indices(200,1)]=1-np.frombuffer(base64.b64decode(raw['clip']),dtype='<u2')/32767.5
clip=np.linalg.cholesky(g+g.T-np.eye(200))
ids=np.arange(200)
for i in range(1,11):
    key=f'sub-{i:02}_ses-01_task-test_'
    metrics=json.loads((work/f'{i:02}-metrics.json').read_text())
    with (folder/(key+'events.tsv')).open() as f:
        trials=[r for r in csv.DictReader(f,delimiter='\t') if r['trial_type']=='image']
    x=read_eeg(folder/(key+'eeg.bdf'),np.array([int(r['sample']) for r in trials]))
    y=np.array([int(r['tot_img_number'])-1 for r in trials])
    a,b=y[:2028],y[2028:]
    for k,tag in enumerate(['pre','post']):
        r=metrics[tag]
        s=spd(x[:,k])
        t=pool(s[:2028],a)
        z=s[2028:]@t.T-.5*np.sum(t*t,axis=1)
        stats(z,b,r['mdm']['single'])
        stats(pool(z,b),ids,r['mdm']['repeat'])
        flat=x[:,k].reshape(-1,6,2,17).mean(2).reshape(-1,102)
        train,test=pool(flat[:2028],a),pool(flat[2028:],b)
        scores=contrast(train,np.concatenate((flat[2028:],test)),ids,ids)
        stats(scores[:-200],b,r['clip']['single'])
        stats(scores[-200:],ids,r['clip']['repeat'])
        new=[]
        for f in range(5):
            seen,unseen=ids[ids%5!=f],ids[ids%5==f]
            new.append(contrast(train,test[unseen],seen,unseen))
        stats(np.concatenate(new),np.tile(np.arange(40),5),r['new40'])
    print('Checked MDM, CLIP and novel, pre and post',i,flush=True)
