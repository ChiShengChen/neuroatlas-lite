"""Compare the alignment steps in docs/align.js with pyRiemann's transfer module.
Requires Node.js, NumPy, SciPy and pyRiemann (checked with 0.7).
"""
import json, pathlib, subprocess
import numpy as np, pyriemann
from pyriemann.transfer import TLCenter, TLStretch, encode_domains
from pyriemann.transfer._rotate import _get_rotation_matrix
from pyriemann.utils.distance import distance_riemann
from scipy.stats import ortho_group

ROOT = pathlib.Path(__file__).resolve().parent.parent
rng = np.random.default_rng(8)
def spd(n, d, spread=.35):
    a = np.eye(d) + spread * rng.normal(size=(n, d, d))
    return a @ a.transpose(0, 2, 1)
n, d = 40, 6
X = np.concatenate([spd(n, d), 3 * spd(n, d, .5)])
y, dom = np.tile([0, 1], n), np.repeat(['s', 't'], n)
_, enc = encode_domains(X, y, dom)
# Class means after recentring lie near the identity, so keep the test means well conditioned.
def means():
    g = rng.normal(size=(4, d, d)) * .35
    w, v = np.linalg.eigh((g + g.transpose(0, 2, 1)) / 2)
    return np.einsum('nij,nj,nkj->nik', v, np.exp(w), v)
A = means()
Q = ortho_group.rvs(d, random_state=2)
if np.linalg.det(Q) < 0: Q[0] *= -1
planted = Q @ A @ Q.T
other = means()
JS = f"""const A=require({json.dumps(str(ROOT/'docs/align.js'))}),M=require({json.dumps(str(ROOT/'docs/compare.js'))}),v=JSON.parse(require('fs').readFileSync(0));
const plain=m=>m.map(r=>[...r]),out={{ea:[],ra:[],stretch:[]}};
for(const c of v.domains){{const E=A.isqrt(A.average(c)),W=A.isqrt(M.riemannMean(c)),R=c.map(m=>A.wrap(W,m)),s=R.reduce((q,m)=>q+A.log(m).flatMap(r=>[...r]).reduce((a,b)=>a+b*b,0),0)/c.length;
 out.ea.push(...c.map(m=>plain(A.wrap(E,m))));out.ra.push(...R.map(plain));out.stretch.push(...R.map(m=>plain(A.power(m,l=>l**(1/Math.sqrt(s))))))}}
out.rot=[A.rotation(v.A,v.planted),A.rotation(v.A,v.other)].map(r=>({{...r,U:plain(r.U)}}));console.log(JSON.stringify(out))"""
js = json.loads(subprocess.check_output(['node', '-e', JS], text=True, input=json.dumps(dict(
    domains=[X[:n].tolist(), X[n:].tolist()], A=A.tolist(), planted=planted.tolist(), other=other.tolist()))))
ra = TLCenter('t').fit_transform(X, enc)
for name, ref, tol in (('ea', TLCenter('t', metric='euclid').fit_transform(X, enc), 1e-9), ('ra', ra, 1e-5),
                       ('stretch', TLStretch('t', centered_data=True).fit_transform(ra, enc), 1e-5)):
    e = np.abs(np.array(js[name]) - ref).max()
    print(f'{name:8s} max |difference| {e:.1e}'); assert e < tol, name
# Summed squared distance, as in the RPA paper. pyRiemann 0.7 sums unsquared distances
# internally, so its solution is scored here with the same squared objective.
def score(U, target): return sum(distance_riemann(t, U @ a @ U.T, squared=True) for a, t in zip(A, target))
for name, target, r in (('planted', planted, js['rot'][0]), ('unrelated', other, js['rot'][1])):
    U = np.array(r['U'])
    assert np.abs(U @ U.T - np.eye(d)).max() < 1e-10
    ours = score(U, target)
    ref = score(_get_rotation_matrix(A, target, metric='riemann'), target)
    print(f'rotation, {name}: start {r["start"]:.4f}, ours {ours:.6f}, pyRiemann {ref:.6f}')
    assert abs(ours - r['loss']) < 1e-6
    assert ours <= ref + 1e-4 and (name != 'planted' or ours < 1e-6)
print('PASS', pyriemann.__version__)
