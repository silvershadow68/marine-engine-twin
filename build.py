#!/usr/bin/env python3
from pathlib import Path
root = Path('/home/silvio/marine_engine_twin')
template = (root/'src/template.html').read_text()
three = (root/'node_modules/three/build/three.min.js').read_text()
engine = (root/'src/engine.js').read_text()
html = template.replace('/*__THREE__*/', three).replace('/*__ENGINE__*/', engine)
out = root/'Maxwell_Marine_Engine_3D.html'
out.write_text(html)
print(out, out.stat().st_size)
