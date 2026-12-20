"""Reproduce the V57 numerical checks from the public files in Encoding-Sources.csv.
Run inside either source tree: python3 .../v57.py LOCAL_INPUT_FOLDER
Requires Node, NumPy, SciPy. Inputs are never downloaded or uploaded by the application.
"""
import csv, hashlib, json, sys, subprocess, tempfile
from pathlib import Path
import numpy as np
from scipy.io import loadmat
from cnd import extract, filtered

here=Path(__file__).resolve().parent
root=next(p for p in here.parents if (p/'docs'/'encoding.js').is_file())
folder=Path(sys.argv[1]).resolve()
def checksum(f):
    with f.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()
for item in csv.DictReader((here/'Encoding-Sources.csv').open()):
    if item['required']=='yes':
        assert checksum(folder/item['local_file'])==item['sha256'],item['local_file']
js=r"""
const fs=require('node:fs'),dir=process.argv[1]+'/';
const M=require('./multimodal.js')(require('./signal.js')),E=require('./encoding.js')(M);
const feature=fs.existsSync(dir+'s.bin');
function wave(file,fsamp){const b=fs.readFileSync(dir+file),v=new Float32Array(b.buffer,b.byteOffset,b.length/4);
return {fs:fsamp,offset:0,duration:v.length/fsamp,count:v.length,slice:(i,j)=>v.subarray(i,j)}}
const e=wave('e.bin',64),s=feature?wave('s.bin',64):null;
const cues=feature?[]:E.bids(fs.readFileSync(dir+'words.tsv','utf8'));
const r=E.encode(E.series(e,s,cues,'onset',0,e.duration));
console.log(JSON.stringify({r:r.r,r2:r.r2,shift:r.shifted,n:r.test,w:[...r.weights],y:[...r.pred]}))
"""
# Independent NumPy solution. No delayed feature row crosses the train/test boundary.
def trial(name,e,s=None):
    with tempfile.TemporaryDirectory() as tmp:
        temp=Path(tmp)
        n=(len(e)//2)*2
        e=e[:n].astype('<f4')
        e.tofile(temp/'e.bin')
        y=e.astype(float).reshape(-1,2).mean(axis=1)
        if s is not None:
            s=s[:n].astype('<f4');s.tofile(temp/'s.bin')
            x=s.astype(float).reshape(-1,2).mean(axis=1)
        else:
            (temp/'words.tsv').write_bytes((folder/'alice.tsv').read_bytes())
            x=np.zeros(len(y))
            for row in csv.DictReader((folder/'alice.tsv').open(),delimiter='\t'):
                i=int(np.floor(float(row['onset'])*32+1e-8))
                if 0<=i<len(x):x[i]+=1
        actual=json.loads(subprocess.check_output(['node','-e',js,tmp],cwd=root/'docs'))
    split=int(.7*len(y));lag=16;z=(x-x[:split].mean())/x[:split].std()
    def lagged(w):return np.lib.stride_tricks.sliding_window_view(w,lag+1)[:,::-1]
    X=lagged(z[:split]);center=X.mean(0);X=X-center
    b=y[lag:split];base=b.mean()
    weight=np.linalg.solve(X.T@X+.1*len(X)*np.eye(17),X.T@(b-base))
    obs=y[split+lag:]
    def pred(w):return base+(lagged(w)-center)@weight
    prediction=pred(z[split:]);control=pred(np.roll(z[split:],-((len(z)-split)//2)))
    ref=[np.corrcoef(obs,prediction)[0,1],1-np.sum((obs-prediction)**2)/np.sum((obs-base)**2),np.corrcoef(obs,control)[0,1]]
    actual_metrics=[actual[k] for k in ['r','r2','shift']]
    assert len(obs)==actual['n']
    np.testing.assert_allclose(actual_metrics,ref,atol=1e-9,rtol=0)
    np.testing.assert_allclose(actual['w'],weight,atol=1e-8,rtol=1e-8)
    np.testing.assert_allclose(actual['y'],prediction,atol=1e-8,rtol=1e-8)
    return dict(trial=name,r=actual['r'],R2=actual['r2'],shift_r=actual['shift'],test_bins=actual['n'],
                max_metric_error=float(np.max(np.abs(np.array(actual_metrics)-ref))))
def run():
    rows=[]
    for k in ('speech','contrast'):
        d=loadmat(folder/(k+'_data.mat'));assert d['fs'].item()==128
        response=d['resp'][:,84]*d['factor'].item()
        signal=d['stim'].sum(1)
        rows.append(trial(k,response.reshape(-1,2).mean(axis=1),signal.reshape(-1,2).mean(axis=1)))
    raw=np.memmap(folder/'A.eeg',dtype='<f4').reshape(-1,62)
    # First 600 s, first numbered sensor, 0.1 µV/count. Disjoint native bins.
    trace=filtered(raw[:300000,0].astype(float)*.1,500)
    edge=np.ceil(np.arange(38401)*500/64).astype(int)
    y=np.add.reduceat(trace,edge[:-1])/np.diff(edge)
    rows.append(trial('Alice',y))
    extract(folder)
    with np.load(folder/'bach.npz') as b:
        for k in range(30):
            rows.append(trial('Bach-%02d'%(k+1),b['e%d'%k],b['s%d'%k]))
    report=dict(trials=rows,bach_medians={k:float(np.median([row[k] for row in rows[3:]])) for k in ('r','R2','shift_r')})
    print(json.dumps(report,indent=2))
    (folder/'results-v57.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':run()
