"""Compute two image dissimilarity matrices. No training or network calls."""
from pathlib import Path
import hashlib
import io
import json
import sys
import zipfile

from PIL import Image
import numpy as np
import onnxruntime as ort
ort.disable_telemetry_events()


def rdm(x):
    x = x.astype(float)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    return 1 - np.clip(x @ x.T, -1, 1)


def generate(path):
    model = path / 'vision_model.onnx'
    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 4
    opt.inter_op_num_threads = 1
    session = ort.InferenceSession(str(model), opt, providers=['CPUExecutionProvider'])
    print([(v.name, v.shape) for v in session.get_outputs()], flush=True)
    config = json.loads((path/'preprocessor_config.json').read_text())
    mean, sd = np.array(config['image_mean']), np.array(config['image_std'])
    pixels, clip, batch, names = [], [], [], []
    with zipfile.ZipFile(path/'test_images.zip') as z:
        imgs = sorted(s for s in z.namelist() if s.endswith('.jpg'))
        assert len(imgs) == 200
        for i, f in enumerate(imgs, 1):
            assert Path(f).parent.name.startswith(f'{i:05d}_')
            names.append(Path(f).stem)
            im = Image.open(io.BytesIO(z.read(f))).convert('RGB')
            assert im.size == (500,500)
            pixels.append(np.asarray(im.resize((8,8),Image.Resampling.BICUBIC)).ravel())
            x = (np.asarray(im.resize((224,224),Image.Resampling.BICUBIC))/255. - mean)/sd
            batch.append(x.transpose(2,0,1))
            if len(batch) == 8:
                out = session.run(['image_embeds'], {'pixel_values': np.asarray(batch,dtype=np.float32)})[0]
                assert out.shape == (8,512) and np.isfinite(out).all()
                clip.extend(out)
                batch.clear()
    a,b = rdm(np.stack(clip)), rdm(np.stack(pixels))
    np.savez(path/'image_geometry.npz', names=names, clip=a, pixel=b)
    print('200 images, 512 features, 19900 pairs',flush=True)


if __name__ == '__main__':
    generate(Path(sys.argv[1]))
