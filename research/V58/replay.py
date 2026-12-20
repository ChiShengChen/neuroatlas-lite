"""Compare NeuroAtlas V58 with independent NumPy calculations. No network I/O.
Python 3.11+, scipy, numpy, Node 20+. Run with a folder of verified input files.
"""
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

import numpy as np
from scipy.io import loadmat

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
APP = ROOT / ('dist' if (ROOT / 'dist' / 'encoding.js').exists() else 'docs')
sys.path.insert(0, str(HERE.parent if (HERE.parent / 'cnd.py').exists() else HERE.parent / 'V57'))
from cnd import cnd, filtered

BACH = [1, 2, 3, 4, 5, 11, 12, 13, 14, 15]
JS = r"""
const fs=require('node:fs'),dir=process.argv[1]+'/';
const M=require('./multimodal.js')(require('./signal.js')),E=require('./encoding.js')(M);
function wave(name){
 const b=fs.readFileSync(dir+name),v=new Float32Array(b.buffer,b.byteOffset,b.length/4);
 return {fs:64,offset:0,duration:v.length/64,count:v.length,slice:(i,j)=>v.subarray(i,j)}
}
const e=wave('e'),s=fs.existsSync(dir+'s')?wave('s'):null;
const cues=s?[]:E.bids(fs.readFileSync(dir+'words','utf8'));
const data=E.series(e,s,cues,'onset',0,e.duration),m=E.encode(data),c=E.shifts(data,m);
console.log(JSON.stringify([m.r,m.r2,m.shifted,...c.rows.map(v=>v.r)]));
"""


def verify(folder):
    for row in csv.DictReader((HERE / 'sources.csv').open()):
        with (folder / row['local_file']).open('rb') as source:
            digest = hashlib.file_digest(source, 'sha256').hexdigest()
        if digest != row['sha256']:
            raise ValueError(row['local_file'])


def trial(eeg, env=None, words=None):
    n = len(eeg)//2*2
    e = np.asarray(eeg[:n], dtype='<f4')
    y = e.astype(float).reshape(-1, 2).mean(1)
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp)
        e.tofile(path / 'e')
        if words is None:
            s = np.asarray(env[:n], dtype='<f4')
            s.tofile(path / 's')
            x = s.astype(float).reshape(-1, 2).mean(1)
        else:
            (path / 'words').write_bytes(words.read_bytes())
            x = np.zeros_like(y)
            for row in csv.DictReader(words.open(), delimiter='\t'):
                i = int(np.floor(float(row['onset'])*32 + 1e-8))
                if 0 <= i < len(x):
                    x[i] += 1
        actual = json.loads(subprocess.check_output(['node', '-e', JS, temp], cwd=APP))
    split = int(.7*len(y))
    z = (x-x[:split].mean())/x[:split].std()

    def lagged(v):
        return np.lib.stride_tricks.sliding_window_view(v, 17)[:, ::-1]

    train = lagged(z[:split])
    center = train.mean(0)
    train = train-center
    base = y[16:split].mean()
    weights = np.linalg.solve(train.T@train + np.eye(17)*.1*len(train),
                              train.T@(y[16:split]-base))
    test = z[split:]
    obs = y[split+16:]

    def predict(shift):
        return base + (lagged(np.roll(test, -shift))-center)@weights

    def corr(shift):
        return np.corrcoef(obs, predict(shift))[0, 1]

    shifts = 32 + np.arange(19)*(len(test)-64)//18
    score = 1-np.sum((obs-predict(0))**2)/np.sum((obs-base)**2)
    expected = [corr(0), score, corr(len(test)//2), *map(corr, shifts)]
    np.testing.assert_allclose(actual, expected, rtol=0, atol=1e-9)
    return dict(r=actual[0], R2=actual[1], half=actual[2], control=float(np.median(actual[3:])),
                wins=int(np.sum(np.array(actual[3:]) < actual[0])),
                error=float(np.max(np.abs(np.subtract(actual, expected)))))


def bach_data(folder, subject):
    stim = loadmat(folder/'dataStim.mat', simplify_cells=True)['stim']
    assert stim['fs'] == 64
    for k, x in enumerate(cnd(folder / f'dataSub{subject}.mat')):
        z = filtered(x[:, 47]-x.mean(1), 512)[512:]
        env = stim['data'][0, k]
        n = min(len(env), len(z)//8)
        yield z[:n*8].reshape(n, 8).mean(1), env[:n]


def auditory(folder):
    results = []
    for path in sorted(folder.glob('sub-???_task-alicelistening_eeg.vhdr')):
        header = path.read_text()
        for token in ('DataOrientation=MULTIPLEXED', 'NumberOfChannels=62', 'SamplingInterval=2000.0',
                      'BinaryFormat=IEEE_FLOAT_32', 'Ch1=1,,0.1,µV'):
            assert token in header
        words = path.with_name(path.name.replace('eeg.vhdr', 'events.tsv'))
        raw = np.memmap(path.with_suffix('.eeg'), dtype='<f4').reshape(-1, 62)
        signal = filtered(raw[:300000, 0].astype(float)*.1, 500)
        edges = np.ceil(np.arange(38401)*500/64).astype(int)
        eeg = np.add.reduceat(signal, edges[:-1])/np.diff(edges)
        results.append(dict(dataset='Alice', subject=path.name[4:7], trial=1, **trial(eeg, words=words)))
    assert len(results) == 10
    for subject in BACH:
        for k, (e, s) in enumerate(bach_data(folder, subject)):
            results.append(dict(dataset='Bach', subject=str(subject), trial=k+1, **trial(e, s)))
    assert len(results) == 310
    return results


def oz(path):
    # Independent 24-bit BDF reader. Read only Oz. One block per record.
    raw = np.memmap(path, dtype='u1', mode='r')
    ns = int(bytes(raw[252:256]))
    cols = []
    offset = 256
    for w in (16, 80, 8, 8, 8, 8, 8, 80, 8):
        cols.append([bytes(raw[offset+i*w:offset+(i+1)*w]).strip() for i in range(ns)])
        offset += ns*w
    j = cols[0].index(b'Oz')
    samples = np.array(cols[8], int)
    assert samples[j] == 1000 and float(bytes(raw[244:252])) == 1
    start = 3*samples[:j].sum()
    a = raw[int(bytes(raw[184:192])):].reshape(-1, 3*samples.sum())
    b = a[:, start:start+3000].reshape(-1, 3).astype(np.int32)
    d = b[:, 0] + (b[:, 1] << 8) + (b[:, 2] << 16)
    d[d >= 2**23] -= 2**24
    lo, hi, a0, a1 = (float(col[j]) for col in cols[3:7])
    scale = {b'uV': 1, b'V': 1e6, b'mV': 1000}[cols[2][j]]
    return ((d-a0)*(hi-lo)/(a1-a0)*scale + lo*scale).astype('f4').astype(float)


def visual(folder):
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp)
        with zipfile.ZipFile(folder / 'test_images.zip') as archive:
            for info in archive.infolist():
                if info.filename.endswith('.jpg'):
                    assert info.filename.startswith('test_images/') and '..' not in Path(info.filename).parts
                    archive.extract(info, p)
        with (folder/'stimuli.tsv').open() as fh:
            mapping = [r for r in csv.DictReader(fh, delimiter='\t') if r['stimulus_id'].startswith('stim-test')]
        assert len(mapping) == 200
        for k, row in enumerate(mapping, 1):
            alias = Path(row['filename'])
            assert alias.name == f'stim-test{k:03d}_image.jpg'
            assert alias.parent.name.startswith(f'{k:05d}_')
            assert alias.parent.parent == Path('test_images')
            images = list((p/alias.parent).glob('*.jpg'))
            assert len(images) == 1 and f'"{images[0].name}"' in row['description']
        for f in folder.glob('sub-??_ses-??_task-test_*'):
            if f.name.endswith(('events.tsv', 'eeg.bdf')):
                (p/f.name).symlink_to(f.resolve())
        rows = json.loads(subprocess.check_output(['node', HERE/'visual.cjs', APP, p]))
    prefix = 'sub-01_ses-01_task-test_'
    x = oz(folder / (prefix+'eeg.bdf'))
    events = list(csv.DictReader((folder/(prefix+'events.tsv')).open(), delimiter='\t'))
    index = np.array([int(r['sample']) for r in events if r['trial_type']=='image'])
    epochs = x[index[:, None]+np.arange(-100, 400)]
    ref = (epochs-epochs[:, :100].mean(1, keepdims=True)).mean(0)
    erp = rows[0].pop('erp')
    assert erp['n'] == len(index) and erp['overlap'] == (np.diff(index) < 400).sum()
    err = float(np.max(np.abs(np.array(erp.pop('mean'))-ref)))
    assert err < 1e-5, err
    return dict(sessions=rows, Oz={**erp, 'max_error_uV': err})


def summarize(results):
    out = {}
    for name in ['Alice', 'Bach']:
        rows = [row for row in results if row['dataset']==name]
        people = []
        for s in sorted({row['subject'] for row in rows}, key=int):
            subset = [row for row in rows if row['subject']==s]
            people.append(dict(subject=s, trials=len(subset), **{
                k: float(np.median([r[k] for r in subset])) for k in ['r','R2','half','control','wins']
            }))
        out[name] = dict(people=people, median={
            k: float(np.median([r[k] for r in people])) for k in ['r','R2','half','control','wins']
        }, positive_R2=sum(r['R2']>0 for r in people), above_control=sum(r['r']>r['control'] for r in people),
            max_error=max(r['error'] for r in rows))
    return out


def run(folder, destination):
    rows = auditory(folder)
    destination.mkdir(exist_ok=True, parents=True)
    with (destination/'trials.csv').open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    report = {**summarize(rows), 'THINGS': visual(folder)}
    (destination/'results.json').write_text(json.dumps(report, indent=2, allow_nan=False)+'\n')


if __name__ == '__main__':
    folder = Path(sys.argv[1]).resolve()
    verify(folder)
    run(folder, Path(sys.argv[2]))
