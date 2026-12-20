"""Independent BDF decoder and numerical checks. Writes aggregate and per-participant metrics only."""
import csv
import json
from pathlib import Path
import sys

import numpy as np
from scipy.stats import rankdata

CHANNELS = 'P7 P5 P3 P1 Pz P2 P4 P6 P8 PO7 PO3 POz PO4 PO8 O1 Oz O2'.split()
GROUPS = np.array([
    [2,12,33,39,46,58,63,69,72,88,129,150],
    [5,15,22,38,50,57,61,91,125,135,157,174],
    [1,14,17,59,75,84,85,100,115,154,172,175],
    [19,37,45,52,83,94,96,128,155,176,177,187]
]) - 1
TRI = np.triu_indices(200, 1)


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
    features = np.empty((len(onsets),2,6,17))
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
        features[:,0,:,k] = y[:,80:200].reshape(-1,6,20).mean(2)-y[:,:80].mean(1,keepdims=True)
        features[:,1,:,k] = y[:,260:].reshape(-1,6,20).mean(2)-y[:,120:200].mean(1,keepdims=True)
    return (features-features.mean(3,keepdims=True)).reshape(-1,2,102)


def norm(x):
    return x / np.linalg.norm(x,axis=-1,keepdims=True)


def score(ref, x, labels):
    m = ref.mean(0)
    sim = norm(x-m) @ norm(ref-m).T
    truth = sim[np.arange(len(labels)), labels]
    rank = 1+(sim > truth[:,None]).sum(1)
    assert ((sim==truth[:,None]).sum(1)==1).all()
    return np.mean(rank == 1), np.mean(rank <= 5)


def semantic(train, test, groups=GROUPS):
    correct = []
    for j in range(4):
        mask = np.arange(12)%4 == j
        ref = train[groups[:,~mask]].mean(1)
        correct.append(score(ref,test[groups[:,mask].ravel()],np.repeat(np.arange(4),3))[0])
    return np.mean(correct)


def rank(x):
    r = rankdata(x)
    return norm(r-r.mean())


def audit(folder, bdf, work, out):
    rows = json.loads((work/'scores.json').read_text())
    images = np.load(folder/'image_geometry.npz')
    pairs = images['clip'][TRI]
    compressed = rank(np.rint(pairs*32767.5))
    clip = rank(pairs)
    pixel = rank(images['pixel'][TRI])
    ref = np.arange(200)
    features, maps, ranks, errors = [], [], [], []
    for row in rows:
        person = row['subject']
        prefix = f'sub-{person}_ses-01_task-test_'
        parsed = json.loads((work/(person+'.json')).read_text())
        with (folder/(prefix+'events.tsv')).open() as f:
            trials = [x for x in csv.DictReader(f,delimiter='\t') if x['trial_type']=='image']
        labels = np.array([int(x['tot_img_number']) for x in trials])-1
        onsets = np.array([int(x['sample']) for x in trials])
        assert len(labels)==4056 and (onsets[2028]-onsets[2027])>600
        x = read_eeg(bdf/(prefix+'eeg.bdf'), onsets)
        def pool(a,b):
            return np.stack([x[a:b][labels[a:b]==i].mean(0) for i in ref])
        both, a, b = pool(0,4056), pool(0,2028), pool(2028,4056)
        features.append(both)
        for k,tag in enumerate(['pre','post']):
            js = np.array(parsed['profile'][tag])
            err = np.abs(both[:,k]-js).max()
            errors.append(float(err))
            np.testing.assert_allclose(both[:,k],js,atol=2e-5,rtol=1e-6)
            r1,r5 = score(a[:,k],b[:,k],ref)
            np.testing.assert_allclose(r1,row['within' if k else 'withinPre'])
            if k: np.testing.assert_allclose(r5,row['within5'])
            row['single' if k else 'singlePre'] = score(a[:,k],x[2028:,k],labels[2028:])[0]
            metric = 'single' if k else 'singlePre'
            np.testing.assert_allclose(row[metric], parsed[metric])
            v = norm(both[:,k]-both[:,k].mean(0))
            ranks_eeg = rank((1-v@v.T)[TRI])
            np.testing.assert_allclose(ranks_eeg@compressed,row['rho' if k else 'rhoPre'],atol=1e-6)
            if k:
                ranks.append(ranks_eeg)
                row['fullPrecisionRho'] = float(ranks_eeg@clip)
                row['pixelRho'] = float(ranks_eeg@pixel)
        if maps: assert names==parsed['names']
        names = parsed['names']
        maps.append(parsed['frames'])
        print('checked',person,flush=True)
    for i,row in enumerate(rows):
        train = np.delete(features,i,axis=0).mean(0)
        test = features[i]
        for k in range(2):
            r1,r5=score(train[:,k],test[:,k],ref)
            np.testing.assert_allclose(r1,row['across' if k else 'acrossPre'])
            if k:np.testing.assert_allclose(r5,row['across5'])
            np.testing.assert_allclose(semantic(train[:,k],test[:,k]),row['category' if k else 'categoryPre'])
    # One common stimulus-ID permutation for all subjects. Dependence among pairs is preserved.
    rng = np.random.default_rng(6201)
    reference = np.zeros((200,200))
    reference[TRI] = clip
    reference += reference.T
    group = np.mean(ranks,axis=0)
    observed = group@clip
    null = []
    for _ in range(999):
        p = rng.permutation(200)
        null.append(group@reference[p[TRI[0]],p[TRI[1]]])
    stats = dict(subjects=len(rows),images=200,trials=40560,
                 max_feature_abs_difference=max(errors),label_permutation_p=float((1+sum(z>=observed for z in null))/1000),
                 max_compression_delta=max(abs(r['fullPrecisionRho']-r['rho']) for r in rows))
    vals = [k for k in rows[0] if k not in ('subject','confusion')]
    stats['mean'] = {k:float(np.mean([r[k] for r in rows])) for k in vals}
    stats['median'] = {k:float(np.median([r[k] for r in rows])) for k in vals}
    # Permute assigned classes within each image fold, with a common draw for all people.
    # This keeps four groups of three in each fold and nine training images per class.
    holdouts = [(np.delete(features,i,axis=0).mean(0)[:,1], f[:,1]) for i,f in enumerate(features)]
    rng = np.random.default_rng(6202)
    null_accuracy = []
    for _ in range(999):
        g = GROUPS.copy()
        for j in range(4):
            g[:,j::4] = rng.permutation(g[:,j::4].ravel()).reshape(4,3)
        null_accuracy.append(np.mean([semantic(a,b,g) for a,b in holdouts]))
    stats['category_permutation_p'] = float((1+sum(z>=stats['mean']['category']-1e-12 for z in null_accuracy))/1000)
    stats['confusion'] = np.sum([r['confusion'] for r in rows],axis=0).tolist()
    stats['bySubject'] = [{k:v for k,v in r.items() if k!='confusion'} for r in rows]
    names_and_frames = dict(names=names,frames=np.round(np.mean(maps,axis=0),4).tolist())
    out.mkdir(exist_ok=True,parents=True)
    (out/'results.json').write_text(json.dumps(stats,indent=2,allow_nan=False)+'\n')
    (work/'map.json').write_text(json.dumps(names_and_frames,separators=(',',':')))
    print(stats['mean'])


if __name__ == '__main__':
    audit(*(Path(p) for p in sys.argv[1:]))
