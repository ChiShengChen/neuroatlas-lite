"""Build the offline, aggregate-only reference from the audit and the quantized RDM."""
import json
import sys
from pathlib import Path

folder, work, results, dest = map(Path, sys.argv[1:])
read = lambda p: json.loads(p.read_text())
payload = {**read(folder/'geometry.json'), **read(work/'map.json'), **read(results/'results.json')}
assert len(payload['frames']) == 50 and len(payload['names']) == 59
assert len(payload['bySubject']) == 10 and len(payload['clip']) == 53068
dest.write_text("/* Public THINGS test reference. See V62.md for attribution and methods. */\n"
                "const VisionReference=" + json.dumps(payload,separators=(',',':'),allow_nan=False)+';\n'
                "if(typeof module!=='undefined')module.exports=VisionReference;\n")
