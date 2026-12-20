"""Stream the first subject in the CND Bach archive. Keep all 30 trials."""
import io, zlib, struct
from pathlib import Path
import numpy as np
from scipy.io import loadmat
from scipy.signal import butter, sosfilt, sosfilt_zi
def filtered(x,fs):
    sos=butter(2,[1,12],fs=fs,btype='bandpass',output='sos')
    return sosfilt(sos,x,zi=sosfilt_zi(sos)*x[0])[0]
def stream(path):
    with path.open('rb') as fp:
        header=fp.read(128)
        assert struct.unpack('<II',fp.read(8))[0]==15
        d=zlib.decompressobj()
        while b:=fp.read(256*1024):
            yield d.decompress(b)
        assert d.eof
def cnd(path):
    chunks=stream(path)
    buf=bytearray()
    def read(n,skip=False):
        while len(buf)<n:
            if skip:
                n-=len(buf);buf.clear()
            buf.extend(next(chunks))
        data=bytes(buf[:n]) if not skip else b''
        del buf[:n];return data
    fileheader=path.open('rb').read(128)
    def element(skip=False):
        tag=read(8)
        t,n=struct.unpack('<II',tag)
        assert t==14
        encoded=read((n+7)//8*8,skip)
        if not skip:
            assert encoded[32:40]==struct.pack('<II',1,0)
            named=encoded[:32]+struct.pack('<HH4s',1,1,b'a')+encoded[40:]
            return loadmat(io.BytesIO(fileheader+tag+named),simplify_cells=True)['a']
    head=read(216)
    assert b'paddingStartSample' in head and b'chanlocs' in head
    assert element()=='EEG'
    element()
    fs=element()
    assert fs==512
    cell=read(48);assert struct.unpack_from('<II',cell,32)==(1,30)
    trials=[]
    for i in range(30):
        x=element()
        assert x.ndim==2 and x.shape[1]==64
        trials.append(x)
        if i==0: print('trial 1',x.shape,flush=True)
        yield x
        trials.clear()
    element()
    labels=[c['labels'] for c in element()]
    element(True)
    pad=element()
    print('padding',str(pad)[:55],'channel',labels.index('Cz'),flush=True)
    assert np.all(np.asarray(pad)==512) and labels.index('Cz')==47
def extract(folder):
    stim=loadmat(folder/'dataStim.mat',simplify_cells=True)['stim']
    assert stim['fs']==64
    result={}
    for k,x in enumerate(cnd(folder/'dataSub1.mat')):
        # Use native file units. Re-reference to the scalp average before filtering.
        z=filtered((x[:,47]-x.mean(axis=1)),512)[512:]
        env=stim['data'][0,k]
        n=min(len(env),len(z)//8)
        result['e%d'%k]=z[:n*8].reshape(n,8).mean(axis=1).astype('f4')
        result['s%d'%k]=env[:n].astype('f4')
    np.savez_compressed(folder/'bach.npz',**result)
if __name__=='__main__':extract(Path('.'))
