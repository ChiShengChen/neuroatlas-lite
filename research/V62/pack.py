from pathlib import Path
import base64
import json
import sys
import numpy as np

folder = Path(sys.argv[1])
d = np.load(folder/'image_geometry.npz')
(folder/'image_names.json').write_text(json.dumps(d['names'].tolist()))
# Little-endian uint16 cosine distance, strict upper triangle in row-major order.
pairs = d['clip'][np.triu_indices(200,1)]
packed = np.rint(np.clip(pairs,0,2)*32767.5).astype('<u2')
(folder/'geometry.json').write_text(json.dumps({'clip': base64.b64encode(packed.tobytes()).decode()}))
