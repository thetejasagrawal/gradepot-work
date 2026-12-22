"""Bakes the published tables the Science page draws from, as the colour-science package holds them.
Run with a Python that has `colour` (0.4.7 was used):  python scripts/learn-science.py
Out:  public/data/science-eye.json   every 5 nm from 390 to 720:
      l m s  what the eye's three cones answer to: Stockman & Sharpe (2000), 2 degree cone fundamentals (cvrl.org)
      x y z  what every color matches: the CIE 1931 2 degree standard observer
      day    average daylight, CIE standard illuminant D65
Everything else on the page is a formula in src/site/figures/shared/light.js.
"""
import json, warnings
from pathlib import Path
warnings.filterwarnings('ignore')
import colour

waves = list(range(390, 725, 5))
cones = colour.MSDS_CMFS['Stockman & Sharpe 2 Degree Cone Fundamentals']
cie = colour.MSDS_CMFS['CIE 1931 2 Degree Standard Observer']
day = colour.SDS_ILLUMINANTS['D65']
col = lambda i: [round(float(cones[w][i]), 4) for w in waves]
seen = lambda i: [round(float(cie[w][i]), 6) for w in waves]
out = Path(__file__).resolve().parents[1] / 'public/data/science-eye.json'
out.write_text(json.dumps({'from': 390, 'step': 5, 'l': col(0), 'm': col(1), 's': col(2),
    'x': seen(0), 'y': seen(1), 'z': seen(2), 'day': [round(float(day[w]) / 100, 4) for w in waves]}, separators=(',', ':')))
print(out, out.stat().st_size)
