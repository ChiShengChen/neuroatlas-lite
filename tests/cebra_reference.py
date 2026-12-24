"""Compare docs/cebra.js with the official CEBRA package (encoder, loss, gradients).
Requires Node.js, PyTorch and `pip install cebra` (checked with 0.5.0).
"""
import json, pathlib, subprocess
import numpy as np, torch
import cebra.models, cebra.models.criterions as criterions

ROOT = pathlib.Path(__file__).resolve().parent.parent
B, CH, U, D, T = 32, 7, 12, 3, .7
JS = f"""
const C=require({json.dumps(str(ROOT/'docs/cebra.js'))}),r=C.rng(5),net=C.network({CH},{U},{D},r);
const x=Float32Array.from({{length:3*{B}*C.FIELD*{CH}}},()=>4*r()-2),p=C.forward(net,x,3*{B});
const l=C.infonce(p.z,{B},{D},{T}),g=C.backward(net,p,l.dz,3*{B}),a=v=>Array.from(v);
console.log(JSON.stringify({{x:a(x),z:a(p.z),loss:l.loss,net:net.map(l=>[a(l.w),a(l.b)]),grad:g.map(g=>[a(g.w),a(g.b)])}}));
"""
js = json.loads(subprocess.check_output(['node', '-e', JS], text=True))
model = cebra.models.init('offset10-model', CH, U, D)
convs = [m for m in model.modules() if isinstance(m, torch.nn.Conv1d)]
assert len(convs) == len(js['net']) == 5
kernel = lambda w, c: torch.tensor(w).reshape(c.out_channels, c.kernel_size[0], c.in_channels).permute(0, 2, 1)
with torch.no_grad():
    for c, (w, b) in zip(convs, js['net']):
        c.weight.copy_(kernel(w, c)); c.bias.copy_(torch.tensor(b))
z = model(torch.tensor(js['x']).reshape(3*B, 10, CH).permute(0, 2, 1)).reshape(3*B, D)
loss = criterions.FixedCosineInfoNCE(temperature=T)(z[:B], z[B:2*B], z[2*B:])[0]
loss.backward()
def close(name, a, b, tol):
    error = float(np.abs(np.asarray(a) - np.asarray(b)).max())
    assert error < tol, (name, error)
    print(f'{name:12s} max |difference| {error:.2e}')
close('embedding', js['z'], z.detach().flatten(), 2e-5)
close('loss', js['loss'], loss.item(), 2e-5)
for i, (c, (w, b)) in enumerate(zip(convs, js['grad'])):
    close(f'conv{i} weight', kernel(w, c), c.weight.grad, 2e-5)
    close(f'conv{i} bias', b, c.bias.grad, 2e-5)
print('PASS', cebra.__version__)
