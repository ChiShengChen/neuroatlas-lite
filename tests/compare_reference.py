"""Compare the Riemannian mean and tangent vectors in docs/compare.js with pyRiemann.
Requires Node.js, NumPy and pyRiemann (checked with 0.7).
"""
import json, pathlib, subprocess
import numpy as np, pyriemann
from pyriemann.utils.mean import mean_riemann
from pyriemann.utils.tangentspace import tangent_space

ROOT = pathlib.Path(__file__).resolve().parent.parent
rng = np.random.default_rng(4)
mix = rng.normal(size=(20, 8, 8)) * .4 + np.eye(8)
x = np.einsum('nij,njt->nit', mix, rng.normal(size=(20, 8, 300)))
JS = f"""const C=require({json.dumps(str(ROOT/'docs/compare.js'))}),x=JSON.parse(require('fs').readFileSync(0));
const c=x.map(C.covariance),G=C.riemannMean(c);console.log(JSON.stringify({{c:c.map(m=>m.map(r=>[...r])),G:G.map(r=>[...r]),t:C.tangent(c,G)}}))"""
js = json.loads(subprocess.check_output(['node', '-e', JS], input=json.dumps(x.tolist()), text=True))
cov = np.array([np.cov(v) for v in x])
own = np.array(js['G'])
# At the Karcher mean the tangent vectors average to zero. pyRiemann's damped steps stop earlier.
print('mean residual: ours %.1e, pyRiemann %.1e' % tuple(
    np.abs(tangent_space(cov, g).mean(0)).max() for g in (own, mean_riemann(cov, tol=1e-12, maxiter=200))))
assert np.abs(tangent_space(cov, own).mean(0)).max() < 1e-8
for name, a, b, tol in (('covariance', js['c'], cov, 1e-12), ('mean', own, mean_riemann(cov, tol=1e-12, maxiter=200), 5e-5),
                        ('tangent', js['t'], tangent_space(cov, own), 1e-9)):
    error = np.abs(np.array(a) - b).max()
    print(f'{name:11s} max |difference| {error:.2e}')
    assert error < tol, name
print('PASS', pyriemann.__version__)
