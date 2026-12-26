"""Build the offline, aggregate-only reference from the audit and the quantized RDM."""
import json
import sys
from pathlib import Path

folder, work, results, dest = map(Path, sys.argv[1:])
read = lambda p: json.loads(p.read_text())
payload = {**read(folder/'geometry.json'), **read(work/'map.json'), **read(results/'results.json')}
assert len(payload['frames']) == 50 and len(payload['names']) == 59
assert len(payload['bySubject']) == 10 and len(payload['clip']) == 53068
dest.write_text("/* Averages and scores computed from THINGS-EEG2 (Gifford, Dwivedi, Roig and Cichy, 2022,\n"
                "   doi.org/10.1016/j.neuroimage.2022.119754, data osf.io/3jk45 and NEMAR nm000232), licensed\n"
                "   CC BY 4.0, creativecommons.org/licenses/by/4.0, provided without warranties. Changed: epoched,\n"
                "   averaged over ten people, rounded. The clip field holds pairwise distances between CLIP ViT-B/32\n"
                "   outputs. It contains no THINGS images, CLIP embeddings or model weights. Methods in V62.md. */\n"
                "const VisionReference=" + json.dumps(payload,separators=(',',':'),allow_nan=False)+';\n'
                "if(typeof module!=='undefined')module.exports=VisionReference;\n")
