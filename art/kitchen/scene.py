"""The kitchen table, from straight above. Everything is modelled here; textures.py makes the flat pictures.
  Blender -b --factory-startup -P scene.py -- <work folder> [--w 1440] [--spp 64] [--crop x0,y0,x1,y1] [--name test]
Writes <name>.exr with one picture for each group of lights, so the page can mix them live, and table.json (where things are)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
FRAME = (11.0, 11.0 / 1.6); CAM = 17.0
POT = (1.35, 0.0); LIFT = 0.30; LEVEL = LIFT + 0.62
for part in ('kit', 'things', 'lights'): exec(open(f'{HERE}/{part}.py').read())
