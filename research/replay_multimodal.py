"""Run with Python 3, NumPy, edfio, SciPy and Node. Pass the verified local Sleep-EDF recording as argv[1]."""
from pathlib import Path
import csv, hashlib, json, subprocess, sys, tempfile
import numpy as np
import scipy.signal
import edfio

root = next(p for p in Path(__file__).resolve().parents if (p/'docs'/'multimodal.js').is_file())
source = Path(sys.argv[1]).resolve()
manifest = Path(__file__).with_name('Multimodal-Sources.csv')
with manifest.open(encoding='utf8') as f:
    expected = next(csv.DictReader(f))
if hashlib.sha256(source.read_bytes()).hexdigest() != expected['sha256']:
    raise ValueError('Expected the exact PhysioNet record listed in Multimodal-Sources.csv')

run = r"""
const fs=require('node:fs'), R=require('./reader.js'), S=require('./signal.js');
const M=require('./multimodal.js')(S), bytes=fs.readFileSync(process.argv[1]);
const file=R.edf(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
const aux=['EMG submental','EOG horizontal'].map(name=>({...file.auxiliary.find(x=>x.name===name),offset:0}));
if(file.names.join('|')!=='EEG Fpz-Cz|EEG Pz-Oz'||file.duration!==35900)throw Error('Metadata mismatch');
const out=fs.openSync(process.argv[2],'wx');
for(let i=0;i<2;i++)for(let a=0;a<file.duration;a+=600){
  const r=M.features(M.row(file,i),aux,a,Math.min(file.duration,a+600),2);
  if(!r.every(x=>[x.p,...x.v].every(Number.isFinite)))throw Error('Unexpected blank window');
  fs.writeSync(out,Buffer.from(new Float64Array(r.flatMap(x=>[x.p,...x.v])).buffer))
}
fs.closeSync(out)
"""
with tempfile.TemporaryDirectory() as directory:
    output = Path(directory)/'values.bin'
    subprocess.run(['node','-e',run,str(source),str(output)],check=True,cwd=root/'docs')
    actual = np.fromfile(output,dtype=np.float64).reshape(2,17950,3)
record = edfio.read_edf(source)
def samples(name):
    trace = next(x for x in record.signals if x.label==name)
    assert trace.sampling_frequency==100 and trace.physical_dimension=='uV'
    return trace.data.astype('f4').reshape(-1,200)
err = np.zeros(3)
for k,name in enumerate(['EMG submental','EOG horizontal'],start=1):
    x = samples(name)
    rms = np.sqrt(np.mean(np.square(x,dtype=np.float64),axis=1))
    err[k] = np.max(np.abs(actual[:,:,k]-rms))
for j,name in enumerate(['EEG Fpz-Cz','EEG Pz-Oz']):
    windows = samples(name)
    for l in range(0,len(windows),500):
        w = windows[l:l+500].astype(float)
        f,p = scipy.signal.welch(w,fs=100,window='hann',nperseg=200,noverlap=0,nfft=256,
                                 detrend='constant',scaling='density',axis=-1)
        ref = p[:,(f>=8)&(f<13)].sum(axis=1)*100/256
        err[0] = max(err[0],np.max(np.abs(actual[j,l:l+len(w),0]-ref)))
if not np.all(np.isfinite(err)) or np.max(err)>=1e-6:
    raise ValueError(err)
print(json.dumps(dict(windows_per_channel=17950,channels=2,max_abs_error=dict(
    alpha_uV2=err[0],emg_rms_uV=err[1],eog_rms_uV=err[2]))))
