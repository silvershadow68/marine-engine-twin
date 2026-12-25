# Marine Engine Twin

Offline Three.js digital twin of a two-stroke marine engine, plus a public-data torsional dynamics study of the WinGD X72-1.2.

## Contents

| Path | What it is |
|---|---|
| `Maxwell_Marine_Engine_3D.html` | Standalone, offline interactive 3D engine twin (Three.js embedded; open directly in a browser). |
| `src/`, `build.py`, `package.json`, `package-lock.json` | Sources and build pipeline for the HTML twin. |
| `RELAZIONE.md`, `shots/` | Technical report and QA screenshots of the 3D twin. |
| `dynamics/` | X72-1.2 torsional dynamics model, results, plots and report. |
| `research/wingd/FINDINGS.md` | Sourcing notes from the WinGD documentation survey. |

## X72-1.2 dynamics

The model uses real public WinGD/EnDyn values:

- gas torque harmonics from `rt_602a.tan` at MIP 21 bar;
- oscillating mass `m_osc = 9.798 t` per cylinder and crank phases from the public EnDyn `Forces + Moments` document;
- flywheel masses and connecting-rod length from the X72 installation manual;
- journal diameter from the alignment instruction.

Inertias `J_crank`, `J_flywheel`, torsional stiffnesses and modal damping are explicitly identified as estimates; the result is not a WinGD TVC certification calculation.

### Run

From the repository root:

```bash
python3 dynamics/x72_dynamics.py
```

Requires `numpy` and `Pillow`. The script expects the WinGD excitation archive at:

```text
research/wingd/excitations.zip
```

Download it from the public WinGD X72-1.2 documentation page:

- Engine page: https://wingd.com/products-solutions/engines/x72-12
- Excitations ZIP: https://wingd.com/media/f40f0vd5/excitations.zip

The ZIP is intentionally not committed here. Other large WinGD PDFs/MSIs are also kept out of the repository; see `research/wingd/FINDINGS.md` for source URLs.

### Outputs

- `dynamics/x72_dynamics_results.json`
- `dynamics/x72_dynamics_ui.json` (compact dataset embedded in the HTML twin)
- `dynamics/harmonic_spectrum.png`
- `dynamics/torque_speed_ripple.png`
- `dynamics/campbell.png`
- `dynamics/modes.png`
- `dynamics/X72_1_2_DYNAMICS.md`

## 3D twin

Open `Maxwell_Marine_Engine_3D.html` directly; it is self-contained and needs no network or server. Geometry is a didactic 3-cylinder crosshead engine in SI metres, with 360° cycle, kinematics validation and interactive orbit/isolate views. The lower-left panel also contains an embedded **Dinamica X72-1.2** tab: rpm, flywheel and stiffness controls, harmonic torque plot, and readouts computed in-browser from the compact dataset exported by `dynamics/x72_dynamics.py`. That module is a separate WinGD X72-1.2 reference, not the dynamics of the displayed 3-cylinder engine.

To rebuild after editing `src/`:

```bash
node --check src/engine.js
python3 build.py
```

(`node_modules/` is not committed; install with `npm install` if rebuilding.)

## Data provenance and scope

- Real OEM data and derived public values are attributed in `research/wingd/FINDINGS.md`.
- The torsional chain omits propeller, shafting, PTO and torsional damper; speed ripple is engine-only.
- The 3D twin is a didactic engine, not a 1:1 X72-1.2 geometry model. Its embedded X72-1.2 dynamics tab is a separate reference calculation; the displayed 3-cylinder geometry is not dynamically coupled to it.
- See `dynamics/X72_1_2_DYNAMICS.md` for validation checks and declared limitations.
