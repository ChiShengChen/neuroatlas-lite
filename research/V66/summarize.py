"""Pool the metrics of ten held-out half sessions. Only group ranks go into the app."""
import json
import sys
from pathlib import Path
import numpy as np

work, dest, js = map(Path, sys.argv[1:])
def load(i, key):
    return json.loads((work / f"{i:02}-{key}.json").read_text())

ids = range(1, 11)
metrics = [load(i, "metrics") for i in ids]
modes = ["cosine", "eegnet", "mdm", "clip"]
def average(items):
    if isinstance(items[0], dict):
        return {k:average([v[k] for v in items]) for k in items[0]}
    return float(np.mean(items))

avg = {t:average([m[t] for m in metrics]) for t in ("post", "pre")}
rng = np.random.default_rng(6601)
index = rng.integers(0, 10, size=(10000, 10))
def interval(v):
    return np.percentile(np.asarray(v)[index].mean(axis=1), [2.5,97.5]).tolist()

ci = {}
for mode in modes[1:]:
    ci[mode] = {}
    for task in ["single","repeat"]:
        d = [m['post'][mode][task]['top1']-m['post']['cosine'][task]['top1'] for m in metrics]
        ci[mode][task] = dict(delta=float(np.mean(d)), interval=interval(d), wins=int(np.sum(np.array(d)>0)))
ci["new40"] = interval([m['post']['new40']['top1'] for m in metrics])
ci["new40_post_minus_pre"] = interval([m['post']['new40']['top1']-m['pre']['new40']['top1'] for m in metrics])
group = {}
for mode in modes:
    def ranks(x):
        order = np.argsort(-x, axis=1, kind='stable')
        return np.argsort(order, axis=1)
    scores = np.stack([load(i, mode) for i in ids])
    assert scores.shape==(10,200,200) and np.isfinite(scores).all()
    assert np.all(np.diff(np.sort(scores,axis=2),axis=2)>0)
    # Borda aggregation. These are group summaries for inspection only.
    s = sum(ranks(x) for x in scores)
    order = np.argsort(s, axis=1, kind='stable')
    group[mode] = [[int(a) for a in row[:5]]+[int(np.where(row==i)[0][0]+1)] for i,row in enumerate(order)]
    for i, arr in enumerate(scores):
        assert abs(np.mean(ranks(arr).diagonal()==0)-metrics[i]['post'][mode]['repeat']['top1'])<1e-10

obj = dict(subjects=10, train_trials=20280, test_trials=20280, mean=avg, paired_bootstrap=ci, by_subject=metrics)
dest.write_text(json.dumps(obj, indent=2, allow_nan=False)+'\n')
payload = json.dumps(dict(mean=avg, group=group),separators=(',',':'),allow_nan=False)
js.write_text('/* Subject means and aggregate candidate ranks. See V66.md. */\nconst DecodeStudy='+payload+';\n'+"if(typeof module!=='undefined')module.exports=DecodeStudy;\n")
for m in modes:
    print(m,[[round(avg[t][m][metric][k]*100,3) for metric in ['single','repeat'] for k in ['top1','top5']] for t in ['post','pre']])
print(avg['post']['new40'],avg['pre']['new40'])
print(ci)
