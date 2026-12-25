#!/usr/bin/env python3
"""X72-1.2 torsional dynamics using public WinGD data.

Inputs that are real/public:
- 6X72-1.2 FCV2, R1 89 rpm, 23520 kW, MIP 21 bar (product page X72-1.2).
- Gas harmonic excitation rt_602a.tan (R1, LLT LowTV, 2026-04-01) from
  WinGD Excitations Files, interpolated at MIP=21 bar.
- EnDyn Forces+Moments PDF (2026-11-26): m_osc=9798 kg, m_rot=8479 kg,
  crank phases [0,240,120,180,60,300] deg for cyl 1..6 (FCV2).
- X72 MIM 2018-11: connecting rod length 3.086 m, flywheel diameter 4.012 m,
  flywheel masses light/medium/heavy 1420/12780/18585 kg.
- Alignment instruction Table 2-1: journal diameter 0.880 m for X72.

Estimated/assumed (flagged in outputs):
- J_crank = m_rot * r^2 (lumped rotating mass at crank radius).
- J_flywheel = 0.5 * m * R^2 (uniform-disc bound; rim distribution unknown).
- Journal segment stiffness k = G Jp / L (crank-web flexibility ignored; factor
  can be varied in sensitivity).
- Rayleigh/modal damping 3% for elastic modes.
- Engine-only chain; no propeller/shaft/load inertia in baseline.
"""
from __future__ import annotations

import json
import math
import re
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ZIP = ROOT / "research/wingd/excitations.zip"
OUT = ROOT / "dynamics"
OUT.mkdir(exist_ok=True)

# -----------------------------------------------------------------------------
# Verified public data
# -----------------------------------------------------------------------------
ENGINE = "6X72-1.2 FCV2"
RPM_R1 = 89.0
POWER_R1_MW = 23.520
MIP_R1_BAR = 21.0
BORE_MM = 720.0
STROKE_MM = 3086.0
R_CRANK_M = STROKE_MM / 2000.0  # 1.543 m
CONROD_L_M = 3.086  # X72 MIM 2018-11, connecting rod length
N_CYL = 6
PHASES_DEG = {1: 0.0, 2: 240.0, 3: 120.0, 4: 180.0, 5: 60.0, 6: 300.0}
M_OSC_KG = 9798.0
M_ROT_KG = 8479.0
FLYWHEEL_D_M = 4.012
FLYWHEEL_MASS_KG = {"light": 1420.0, "medium": 12780.0, "heavy": 18585.0}
FLYWHEEL_NODE = "medium"
JOURNAL_D_M = 0.880
SPACING_M = 1.292
FLYWHEEL_DX_M = 2.233
G_SHEAR_PA = 80e9
DAMPING_ZETA = 0.03
STIFFNESS_FACTOR_BASE = 1.0

# Node order from free end to flywheel, as printed in EnDyn Forces+Moments:
# cyl6, cyl5, cyl4, cyl3, cyl2, cyl1, flywheel
NODE_LABELS = ["cyl6", "cyl5", "cyl4", "cyl3", "cyl2", "cyl1", "flywheel"]
NODE_CYL = [6, 5, 4, 3, 2, 1, None]
NODE_PHASES = [PHASES_DEG[c] for c in NODE_CYL[:6]] + [0.0]


def read_excitation_tan(name: str = "rt_602a.tan"):
    """Read WinGD .tan (tangential) excitation: supports and R/I order rows."""
    path = f"Excitations/Excitation-Files/norm/{name}"
    with zipfile.ZipFile(ZIP) as z:
        lines = z.read(path).decode().splitlines()
    ri = next(i for i, l in enumerate(lines) if l.startswith("REAL"))
    ii = next(i for i, l in enumerate(lines) if l.startswith("IMAG"))
    supports = np.array([float(x) for x in lines[ri].split()[1:]], dtype=float)

    def rows(start):
        d = {}
        i = start + 1
        while i < len(lines) and re.match(r"\s*\d+\.0", lines[i]):
            vals = [float(x) for x in lines[i].split()]
            d[int(vals[0])] = np.array(vals[1:], dtype=float)
            i += 1
        return d

    return supports, rows(ri), rows(ii)


SUPPORT_MIP, REAL_ROWS, IMAG_ROWS = read_excitation_tan()
AP_MM2 = math.pi / 4.0 * BORE_MM**2


def gas_torque_coeffs(mip_bar: float):
    """Complex per-cylinder torque coefficients (Nm) for orders 0..24.

    The .tan coefficients are N/mm2 reduced to piston area; T = C*Ap*r.
    A complex coefficient C is used as Re(C*exp(i*nu*theta)).
    """
    out = {}
    for nu in REAL_ROWS:
        cr = float(np.interp(mip_bar, SUPPORT_MIP, REAL_ROWS[nu]))
        ci = float(np.interp(mip_bar, SUPPORT_MIP, IMAG_ROWS[nu]))
        out[nu] = (cr + 1j * ci) * AP_MM2 * R_CRANK_M
    return out


C_GAS = gas_torque_coeffs(MIP_R1_BAR)

SUPPORT_603, REAL_603, IMAG_603 = read_excitation_tan("rt_603a.tan")
C_GAS_603 = {}
for nu in REAL_603:
    cr = float(np.interp(MIP_R1_BAR, SUPPORT_603, REAL_603[nu]))
    ci = float(np.interp(MIP_R1_BAR, SUPPORT_603, IMAG_603[nu]))
    C_GAS_603[nu] = (cr + 1j * ci) * AP_MM2 * R_CRANK_M


def inertia_torque_coeffs(n_fft: int = 8192, order_max: int = 24):
    """Fourier coefficients of reciprocating-mass torque at 89 rpm.

    Uses the real X72 connecting-rod length and m_osc. The torque is
    Q = (-m_osc*a_y) * dy_cross/dtheta, with a_y = omega^2*y''.
    """
    omega = RPM_R1 * 2.0 * math.pi / 60.0
    th = np.linspace(0.0, 2.0 * math.pi, n_fft, endpoint=False)

    def yfun(t):
        return R_CRANK_M * np.cos(t) + np.sqrt(
            CONROD_L_M**2 - (R_CRANK_M * np.sin(t)) ** 2
        )

    h = 1e-4
    y = yfun(th)
    yp = (yfun(th + h) - yfun(th - h)) / (2.0 * h)
    ypp = (yfun(th + h) - 2.0 * y + yfun(th - h)) / h**2
    torque = -M_OSC_KG * omega**2 * ypp * yp  # Nm
    ff = np.fft.fft(torque) / n_fft * 2.0
    return {nu: ff[nu] for nu in range(1, min(order_max, n_fft // 2) + 1)}


C_INERTIA_89 = inertia_torque_coeffs()


def jp_journal():
    return math.pi * JOURNAL_D_M**4 / 32.0


def build_chain(flywheel: str = FLYWHEEL_NODE, stiffness_factor: float = 1.0,
                j_crank_factor: float = 1.0, j_fw_factor: float = 0.5):
    """Build 7-node chain: six crank disks + flywheel, free-free.

    Returns dict with J, K, modes, modal matrix Phi (mass-normalized).
    """
    r2 = R_CRANK_M**2
    j_crank = M_ROT_KG * r2 * j_crank_factor
    m_fw = FLYWHEEL_MASS_KG[flywheel]
    r_fw = FLYWHEEL_D_M / 2.0
    j_fw = j_fw_factor * m_fw * r_fw**2
    J = np.array([j_crank] * N_CYL + [j_fw], dtype=float)

    k_cyl = stiffness_factor * G_SHEAR_PA * jp_journal() / SPACING_M
    k_fw = stiffness_factor * G_SHEAR_PA * jp_journal() / FLYWHEEL_DX_M
    ks = np.array([k_cyl] * (N_CYL - 1) + [k_fw], dtype=float)

    n = len(J)
    K = np.zeros((n, n), dtype=float)
    for i, k in enumerate(ks):
        K[i, i] += k
        K[i + 1, i + 1] += k
        K[i, i + 1] -= k
        K[i + 1, i] -= k

    d_inv = np.diag(J**-0.5)
    vals, vecs = np.linalg.eigh(d_inv @ K @ d_inv)
    order = np.argsort(vals)
    vals = vals[order]
    vecs = vecs[:, order]
    # first eigenvalue is the rigid rotation (numerically ~0)
    elastic = slice(1, n)
    wn2 = np.maximum(vals[elastic], 0.0)
    Phi = d_inv @ vecs[:, elastic]  # mass-normalized: Phi^T M Phi = I
    return {
        "J": J,
        "K": K,
        "ks": ks,
        "wn2": wn2,
        "wn_hz": np.sqrt(wn2) / (2.0 * math.pi),
        "Phi": Phi,
        "j_crank": j_crank,
        "j_fw": j_fw,
        "j_total": float(J.sum()),
        "k_cyl": k_cyl,
        "k_fw": k_fw,
        "flywheel": flywheel,
        "stiffness_factor": stiffness_factor,
        "j_crank_factor": j_crank_factor,
        "j_fw_factor": j_fw_factor,
    }


def forcing_vector(order: int, rpm: float, chain: dict, include_inertia: bool = True):
    """Complex nodal torque vector (Nm) for order `order`."""
    c = C_GAS.get(order, 0.0)
    if include_inertia:
        c = c + C_INERTIA_89.get(order, 0.0) * (rpm / RPM_R1) ** 2
    phase_rad = [math.radians(order * ph) for ph in NODE_PHASES]
    F = np.zeros(len(chain["J"]), dtype=complex)
    for i in range(N_CYL):
        F[i] = c * np.exp(1j * phase_rad[i])
    F[-1] = 0.0
    return F


def forced_response(order: int, rpm: float, chain: dict,
                    include_inertia: bool = True, zeta: float = DAMPING_ZETA):
    """Complex displacement and spring torque for one harmonic order."""
    F = forcing_vector(order, rpm, chain, include_inertia)
    we = order * rpm * 2.0 * math.pi / 60.0
    wn = np.sqrt(chain["wn2"])
    modal_force = chain["Phi"].T @ F
    denom = chain["wn2"] - we**2 + 1j * 2.0 * zeta * wn * we
    q = modal_force / denom
    theta = chain["Phi"] @ q
    spring_torque = chain["ks"] * (theta[:-1] - theta[1:])
    return {
        "theta": theta,
        "spring_torque": spring_torque,
        "modal_force": modal_force,
        "q": q,
        "denom": denom,
        "max_node_rad": float(np.abs(theta).max()),
        "max_spring_MNm": float(np.abs(spring_torque).max() / 1e6),
    }


def response_summary(rpm: float, chain: dict, include_inertia: bool = True,
                     zeta: float = DAMPING_ZETA, orders=range(1, 25)):
    rows = []
    for nu in orders:
        r = forced_response(nu, rpm, chain, include_inertia, zeta)
        # net torque (rigid-body excitation)
        net = float(np.abs(forcing_vector(nu, rpm, chain, include_inertia).sum()) / 1e6)
        rows.append({
            "order": nu,
            "freq_hz": nu * rpm / 60.0,
            "max_node_mrad": r["max_node_rad"] * 1e3,
            "max_spring_MNm": r["max_spring_MNm"],
            "net_torque_MNm": net,
            "node_rad": [float(abs(z)) for z in r["theta"]],
        })
    return rows


def speed_ripple(rpm: float, chain: dict, include_inertia: bool = True,
                 samples: int = 720):
    """Rigid-body angular velocity ripple; engine inertia only, no propeller."""
    omega = rpm * 2.0 * math.pi / 60.0
    j_total = chain["j_total"]
    th = np.linspace(0.0, 2.0 * math.pi, samples, endpoint=False)
    wave = np.zeros_like(th)
    net_by_order = {}
    for nu in range(1, 25):
        F = forcing_vector(nu, rpm, chain, include_inertia)
        tnet = F.sum()
        net_by_order[nu] = float(abs(tnet) / 1e6)
        if abs(tnet) > 0:
            wave += np.real(
                np.exp(1j * nu * th) * tnet / (1j * nu * omega * j_total)
            )
    pp = float(wave.max() - wave.min())
    rms = float(np.sqrt(np.mean(wave**2)))
    return {
        "speed_pp_rad_s": pp,
        "speed_pp_pct": 100.0 * pp / omega,
        "speed_rms_pct": 100.0 * rms / omega,
        "net_by_order_MNm": net_by_order,
        "theta": th.tolist(),
        "speed_wave": wave.tolist(),
        "j_total": j_total,
    }


def torque_waveform(rpm: float, include_inertia: bool = True, samples: int = 720):
    """Instantaneous gas+inertia torque over one cycle (mean + harmonics)."""
    omega = rpm * 2.0 * math.pi / 60.0
    th = np.linspace(0.0, 2.0 * math.pi, samples, endpoint=False)
    total = np.zeros_like(th)
    mean_t = 0.0
    for nu in range(0, 25):
        c = C_GAS.get(nu, 0.0)
        if include_inertia and nu > 0:
            c = c + C_INERTIA_89.get(nu, 0.0) * (rpm / RPM_R1) ** 2
        # each cylinder phase; for mean order0 all in phase
        tnet = c * sum(np.exp(1j * math.radians(nu * ph)) for ph in NODE_PHASES[:6])
        if nu == 0:
            mean_t = float(np.real(tnet) / 1e3)  # kNm
            total += np.real(tnet) / 1e3
        else:
            total += np.real(np.exp(1j * nu * th) * tnet / 1e3)
    return {"theta_deg": (th * 180.0 / math.pi).tolist(),
            "torque_kNm": total.tolist(), "mean_kNm": mean_t,
            "omega": omega}


def validate(chain: dict, rpm: float = RPM_R1):
    omega = rpm * 2.0 * math.pi / 60.0
    p_mean = POWER_R1_MW * 1e6 / omega / 1e6  # expected mean torque MNm
    t_exc = float(N_CYL * abs(C_GAS[0]) / 1e6)  # MNm
    err_pct = 100.0 * (t_exc - p_mean) / p_mean

    # mode-shape orthonormality and orthogonality to rigid mode
    J = chain["J"]
    Phi = chain["Phi"]
    mass_norm = float(np.max(np.abs(Phi.T @ (J[:, None] * Phi) - np.eye(Phi.shape[1]))))
    rigid_orth = float(np.max(np.abs(Phi.T @ J)))

    # modal residual for order 6 and 3 at rated speed
    residuals = {}
    for nu in (3, 6, 12, 18, 24):
        r = forced_response(nu, rpm, chain, True, DAMPING_ZETA)
        residuals[nu] = float(np.max(np.abs(r["denom"] * r["q"] - r["modal_force"])))

    # net torque cancellation of non-surviving orders
    net_nonmultiples = max(
        abs(forcing_vector(nu, rpm, chain, True).sum()) / 1e6
        for nu in range(1, 25) if nu % 6 != 0
    )
    tuning = {}
    for nu in (0, 6, 12, 18, 24):
        t602 = abs(C_GAS[nu] * sum(np.exp(1j * math.radians(nu * p)) for p in NODE_PHASES[:6])) / 1e6
        t603 = abs(C_GAS_603[nu] * sum(np.exp(1j * math.radians(nu * p)) for p in NODE_PHASES[:6])) / 1e6
        tuning[str(nu)] = {
            "rt_602a_MNm": float(t602),
            "rt_603a_MNm": float(t603),
            "difference_pct": float(100.0 * (t603 - t602) / t602) if t602 else 0.0,
        }
    return {
        "mean_torque_expected_MNm": p_mean,
        "mean_torque_excitation_MNm": t_exc,
        "mean_torque_error_pct": err_pct,
        "mode_mass_norm_max_error": mass_norm,
        "rigid_mode_orthogonality_max": rigid_orth,
        "modal_residual_max_Nm": max(residuals.values()),
        "modal_residual_by_order_Nm": {str(k): v for k, v in residuals.items()},
        "net_torque_nonmultiple6_max_MNm": net_nonmultiples,
        "tuning_comparison": tuning,
        "check_note": "order-0 torque times 6 cylinders should equal P/omega",
    }


# -----------------------------------------------------------------------------
# Charts (PIL, dark, offline)
# -----------------------------------------------------------------------------
BG = (7, 15, 21)
PANEL = (10, 23, 31)
INK = (215, 231, 240)
MUTED = (120, 146, 161)
DIM = (75, 96, 108)
LINE = (43, 74, 91)
CYAN = (125, 211, 252)
AMBER = (231, 165, 104)
GREEN = (98, 214, 165)
RED = (240, 120, 94)
PURPLE = (167, 139, 250)


def font(size=14, bold=False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{name}", size)


def chart_frame(w, h, title, subtitle=""):
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)
    d.text((28, 18), title, font=font(22, True), fill=INK)
    if subtitle:
        d.text((28, 47), subtitle, font=font(12), fill=MUTED)
    return img, d


def axes(d, box, xmin, xmax, ymin, ymax, xlabel, ylabel, xticks, yticks,
         xfmt="{:g}", yfmt="{:g}", logy=False):
    l, t, r, b = box
    d.rectangle([l, t, r, b], fill=PANEL, outline=LINE, width=1)
    # grid + ticks
    if logy:
        ymin_, ymax_ = math.log10(ymin), math.log10(ymax)
    else:
        ymin_, ymax_ = ymin, ymax
    for yt in yticks:
        yy = math.log10(yt) if logy else yt
        py = b - (yy - ymin_) / (ymax_ - ymin_) * (b - t)
        d.line([l, py, r, py], fill=(25, 46, 57), width=1)
        d.text((l - 10, py - 8), yfmt.format(yt), font=font(10), fill=MUTED, anchor="ra")
    for xt in xticks:
        px = l + (xt - xmin) / (xmax - xmin) * (r - l)
        d.line([px, t, px, b], fill=(25, 46, 57), width=1)
        d.text((px, b + 10), xfmt.format(xt), font=font(10), fill=MUTED, anchor="ma")
    d.text(((l + r) / 2, b + 28), xlabel, font=font(12), fill=MUTED, anchor="ma")
    d.text((l, t - 18), ylabel, font=font(12), fill=MUTED, anchor="la")
    return l, t, r, b, ymin_, ymax_


def xy(box, xmin, xmax, ymin, ymax, x, y, logy=False):
    l, t, r, b = box
    if logy:
        y = math.log10(max(y, 1e-12))
        ymin, ymax = math.log10(ymin), math.log10(ymax)
    px = l + (x - xmin) / (xmax - xmin) * (r - l)
    py = b - (y - ymin) / (ymax - ymin) * (b - t)
    return px, py


def plot_harmonic_spectrum(gas_t, inertia_t, path):
    w, h = 1200, 680
    img, d = chart_frame(
        w, h,
        "X72-1.2 · armoniche di coppia (MIP 21 bar, 89 rpm)",
        "File WinGD rt_602a.tan: coppia per cilindro; marker = somma totale con fasi dei 6 cilindri",
    )
    box = (100, 105, 1140, 545)
    xmin, xmax = 0.5, 24.5
    ymin, ymax = 0.001, 5.0
    axes(d, box, xmin, xmax, ymin, ymax, "ordine armonico ν", "coppia [MNm]",
         [1, 3, 6, 9, 12, 15, 18, 21, 24],
         [0.001, 0.01, 0.1, 1], xfmt="{:d}", yfmt="{:g}", logy=True)

    def plot_line(vals, color, width=1):
        pts = [xy(box, xmin, xmax, ymin, ymax, nu, vals[nu], logy=True)
               for nu in range(1, 25) if vals.get(nu, 0) > 0]
        if len(pts) >= 2:
            d.line(pts, fill=color, width=width, joint="curve")
        for px, py in pts:
            d.ellipse([px - 2.5, py - 2.5, px + 2.5, py + 2.5], fill=color)

    per_cyl_gas = {nu: abs(gas_t[nu]) / 1e6 for nu in range(1, 25)}
    total_gas = {}
    phases = NODE_PHASES[:6]
    for nu in range(1, 25):
        c = gas_t[nu]
        total_gas[nu] = abs(c * sum(np.exp(1j * math.radians(nu * p)) for p in phases)) / 1e6
    plot_line(per_cyl_gas, CYAN, 1)
    # total engine: only markers; non-multiple-6 orders are mathematically zero
    for nu in (6, 12, 18, 24):
        v = total_gas[nu]
        px, py = xy(box, xmin, xmax, ymin, ymax, nu, v, logy=True)
        d.ellipse([px - 5, py - 5, px + 5, py + 5], fill=AMBER)
        d.text((px + 8, py - 8), f"{v:.2f}", font=font(9), fill=AMBER)
    # legend
    lx, ly = 130, 130
    rows = [("per cilindro (gas)", CYAN), ("totale motore (gas): solo 6,12,18,24", AMBER)]
    for i, (txt, col) in enumerate(rows):
        d.line([lx, ly + i * 20, lx + 24, ly + i * 20], fill=col, width=3)
        d.text((lx + 32, ly + i * 20 - 8), txt, font=font(10), fill=INK)
    d.text((100, 610), "Le armoniche non multiple di 6 si cancellano tra i cilindri (somma ≈ 0); restano 6, 12, 18, 24.",
           font=font(10), fill=MUTED)
    img.save(path)


def plot_torque_speed(rpm=89.0, path=None):
    tw = torque_waveform(rpm, True, 720)
    chain = build_chain()
    sp = speed_ripple(rpm, chain, True, 720)
    w, h = 1200, 760
    img, d = chart_frame(
        w, h,
        f"X72-1.2 · coppia e fluttuazione di velocità · {rpm:.0f} rpm",
        "Coppia gas+inerzia (MIP 21 bar) e ripple rigido stimato; volano medio 12.78 t; senza elica/governatore",
    )
    box1 = (100, 105, 1140, 355)
    axes(d, box1, 0, 360, 0.0, 4.5, "angolo di manovella [°]", "coppia [MNm]",
         [0, 60, 120, 180, 240, 300, 360], [0, 1, 2, 3, 4],
         xfmt="{:d}", yfmt="{:g}")
    th = np.array(tw["theta_deg"]); T = np.array(tw["torque_kNm"]) / 1000.0
    pts = [xy(box1, 0, 360, 0.0, 4.5, x, y) for x, y in zip(th, T)]
    d.line(pts, fill=CYAN, width=2)
    # mean line
    m = tw["mean_kNm"] / 1000.0
    px1, py1 = xy(box1, 0, 360, 0.0, 4.5, 0, m); px2, py2 = xy(box1, 0, 360, 0.0, 4.5, 360, m)
    d.line([px1, py1, px2, py2], fill=AMBER, width=1)
    d.text((px2 - 150, py2 - 18), f"media gas = {m:.2f} MNm", font=font(10), fill=AMBER)

    box2 = (100, 445, 1140, 690)
    ax2 = axes(d, box2, 0, 360, -0.35, 0.35, "angolo di manovella [°]", "Δω [rad/s]",
               [0, 60, 120, 180, 240, 300, 360], [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3],
               xfmt="{:d}", yfmt="{:g}")
    sw = np.array(sp["speed_wave"])
    pts2 = [xy(box2, 0, 360, -0.35, 0.35, x, y) for x, y in zip(np.array(sp["theta"]) * 180 / math.pi, sw)]
    d.line(pts2, fill=GREEN, width=2)
    d.text((100, 735),
           f"ripple picco-picco = {sp['speed_pp_rad_s']:.3f} rad/s = {sp['speed_pp_pct']:.2f}% di ω; "
           f"RMS = {sp['speed_rms_pct']:.2f}%; J_tot(engine) = {sp['j_total']/1000:.1f}k kg·m²",
           font=font(10), fill=MUTED)
    img.save(path)


def plot_campbell(path):
    chain = build_chain()
    w, h = 1200, 720
    img, d = chart_frame(
        w, h,
        "X72-1.2 · Campbell e risposta elastica stimata",
        "Frequenze naturali da modello a 7 nodi (stime J/k); ordini 6,12,18,24 a 63–89 rpm",
    )
    box = (100, 105, 1140, 585)
    xmin, xmax = 63, 89
    ymin, ymax = 0, 42
    ax = axes(d, box, xmin, xmax, ymin, ymax, "velocità [rpm]", "frequenza [Hz]",
              [63, 70, 76, 82, 89], [0, 10, 20, 30, 40], xfmt="{:d}", yfmt="{:d}")
    # modes
    for i, f in enumerate(chain["wn_hz"]):
        if f <= 42:
            p1 = xy(box, xmin, xmax, ymin, ymax, xmin, f)
            p2 = xy(box, xmin, xmax, ymin, ymax, xmax, f)
            d.line([p1, p2], fill=CYAN, width=2)
            d.text((p2[0] - 130, p2[1] - 14), f"modo {i+1}  {f:.1f} Hz", font=font(10), fill=CYAN)
    # order lines
    colors = {6: AMBER, 12: PURPLE, 18: GREEN, 24: RED}
    for nu, col in colors.items():
        p1 = xy(box, xmin, xmax, ymin, ymax, xmin, nu * xmin / 60)
        p2 = xy(box, xmin, xmax, ymin, ymax, xmax, nu * xmax / 60)
        d.line([p1, p2], fill=col, width=1)
        if nu * xmax / 60 <= ymax:
            d.text((p2[0] - 95, p2[1] - 14), f"ordine {nu}", font=font(10), fill=col)
    # crossings: order24 with mode1 at 70.5 rpm
    for nu in (6, 12, 18, 24):
        for f in chain["wn_hz"]:
            rpm = f * 60 / nu
            if xmin <= rpm <= xmax:
                px, py = xy(box, xmin, xmax, ymin, ymax, rpm, f)
                d.ellipse([px - 5, py - 5, px + 5, py + 5], outline=RED, width=2)
                d.text((px + 10, py - 6), f"ν{nu} × modo @ {rpm:.1f} rpm", font=font(9), fill=RED)
    d.text((100, 645),
           "Il modello è free-free (senza elica); la prima frequenza elastica è una stima, non un dato WinGD.",
           font=font(10), fill=MUTED)
    img.save(path)


def plot_modes(path):
    chain = build_chain()
    w, h = 1200, 720
    img, d = chart_frame(
        w, h,
        "X72-1.2 · forme modali elastiche (primi 3 modi)",
        "Spostamento angolare relativo; nodi: cilindri 6→1, poi volano",
    )
    box = (100, 105, 1140, 585)
    # normalized mode shapes: use Phi columns scaled to max absolute = 1
    shapes = []
    for i in range(3):
        col = chain["Phi"][:, i]
        shapes.append(col / np.max(np.abs(col)))
    # group bars for 7 nodes x 3 modes
    x_nodes = np.arange(len(NODE_LABELS))
    bar_w = 0.22
    ax = axes(d, box, -0.5, 6.5, -1.05, 1.05, "nodo", "ampiezza relativa",
              list(range(7)), [-1, -0.5, 0, 0.5, 1], xfmt="{:d}", yfmt="{:g}")
    colors = [CYAN, AMBER, GREEN]
    for mi, (col, vals) in enumerate(zip(colors, shapes)):
        for ni, v in enumerate(vals):
            x0 = ni - 0.5 + (mi - 1) * bar_w + 0.02
            x1 = x0 + bar_w * 0.92
            p1 = xy(box, -0.5, 6.5, -1.05, 1.05, x0, 0)
            p2 = xy(box, -0.5, 6.5, -1.05, 1.05, x1, v)
            top, bot = sorted([p1[1], p2[1]])
            d.rectangle([p1[0], top, p2[0], bot], fill=col)
    for ni, lab in enumerate(NODE_LABELS):
        px, _ = xy(box, -0.5, 6.5, -1.05, 1.05, ni, 0)
        d.text((px, 600), lab, font=font(10), fill=MUTED, anchor="ma")
    for mi, f in enumerate(chain["wn_hz"][:3]):
        col = colors[mi]
        d.line([130 + mi * 230, 640, 154 + mi * 230, 640], fill=col, width=3)
        d.text((160 + mi * 230, 632), f"modo {mi+1}: {f:.1f} Hz", font=font(10), fill=INK)
    img.save(path)


def export_ui_data(chain: dict) -> dict:
    """Compact dataset embedded in the digital twin HTML for interactive dynamics."""
    chains = []
    for fw in ("light", "medium", "heavy"):
        for sf in (0.3, 0.5, 0.75, 1.0):
            c = build_chain(fw, sf)
            chains.append({
                "flywheel": fw,
                "stiffness_factor": sf,
                "wn2": [float(x) for x in c["wn2"]],
                "wn_hz": [float(x) for x in c["wn_hz"]],
                "Phi": [[float(x) for x in row] for row in c["Phi"]],
                "ks": [float(x) for x in c["ks"]],
                "j_total": float(c["j_total"]),
                "k_cyl": float(c["k_cyl"]),
                "k_fw": float(c["k_fw"]),
            })
    gas = {str(nu): [float(np.real(C_GAS[nu])), float(np.imag(C_GAS[nu]))]
           for nu in range(0, 25)}
    inertia = {str(nu): [float(np.real(C_INERTIA_89.get(nu, 0.0))),
                         float(np.imag(C_INERTIA_89.get(nu, 0.0)))]
               for nu in range(0, 25)}
    data = {
        "engine": ENGINE,
        "rpm_rated": RPM_R1,
        "rpm_min": 63.0,
        "rpm_max": 89.0,
        "mip_bar": MIP_R1_BAR,
        "n_cyl": N_CYL,
        "phases_node_deg": [float(x) for x in NODE_PHASES[:6]],
        "node_labels": NODE_LABELS,
        "gas_nm": gas,
        "inertia_89_nm": inertia,
        "chains": chains,
        "baseline_mode_hz": [float(x) for x in chain["wn_hz"]],
        "mean_torque_MNm": float(abs(C_GAS[0]) * N_CYL / 1e6),
        "validation_error_pct": float(100.0 * (abs(C_GAS[0]) * N_CYL / 1e6 - POWER_R1_MW / (RPM_R1 * 2 * math.pi / 60)) / (POWER_R1_MW / (RPM_R1 * 2 * math.pi / 60))),
        "damping_zeta": DAMPING_ZETA,
    }
    return data


def main():
    chain = build_chain()
    val = validate(chain)
    resp = response_summary(RPM_R1, chain, True, DAMPING_ZETA, range(1, 25))
    resp_gas = response_summary(RPM_R1, chain, False, DAMPING_ZETA, range(1, 25))
    sp = speed_ripple(RPM_R1, chain, True)
    tw = torque_waveform(RPM_R1, True)

    # sweep
    sweep = []
    for rpm in np.linspace(63, 89, 27):
        rs = response_summary(float(rpm), chain, True, DAMPING_ZETA, range(1, 25))
        best = max(rs, key=lambda x: x["max_spring_MNm"])
        best_node = max(rs, key=lambda x: x["max_node_mrad"])
        sweep.append({
            "rpm": float(rpm),
            "max_spring_MNm": best["max_spring_MNm"],
            "max_spring_order": best["order"],
            "max_node_mrad": best_node["max_node_mrad"],
            "max_node_order": best_node["order"],
        })

    critical = []
    for nu in (6, 12, 18, 24):
        for mi, f in enumerate(chain["wn_hz"], start=1):
            rpm = f * 60.0 / nu
            if 63.0 <= rpm <= 89.0:
                critical.append({"order": nu, "mode": mi, "mode_hz": float(f), "rpm": float(rpm)})

    # sensitivity table
    sens = []
    for fw in ("light", "medium", "heavy"):
        for sf in (0.3, 0.5, 0.75, 1.0):
            c = build_chain(fw, sf)
            sens.append({
                "flywheel": fw,
                "stiffness_factor": sf,
                "j_total_kgm2": c["j_total"],
                "mode1_hz": float(c["wn_hz"][0]),
                "mode2_hz": float(c["wn_hz"][1]),
                "mode3_hz": float(c["wn_hz"][2]),
            })

    # order table for all orders
    gas_table = {}
    for nu in range(0, 25):
        c = C_GAS[nu]
        total = c * sum(np.exp(1j * math.radians(nu * p)) for p in NODE_PHASES[:6])
        gas_table[nu] = {
            "per_cyl_MNm": float(abs(c) / 1e6),
            "total_MNm": float(abs(total) / 1e6),
            "phase_total_deg": float(math.degrees(np.angle(total))),
        }
    inertia_table = {nu: float(abs(C_INERTIA_89[nu]) / 1e6) for nu in range(1, 25)}

    out = {
        "engine": ENGINE,
        "rating": {"rpm": RPM_R1, "power_MW": POWER_R1_MW, "mip_bar": MIP_R1_BAR},
        "geometry_m": {"bore": BORE_MM / 1000, "stroke": STROKE_MM / 1000,
                       "r": R_CRANK_M, "conrod_L": CONROD_L_M,
                       "journal_d": JOURNAL_D_M, "spacing": SPACING_M,
                       "flywheel_d": FLYWHEEL_D_M, "flywheel_dx": FLYWHEEL_DX_M},
        "real_inputs": {
            "m_osc_kg": M_OSC_KG, "m_rot_kg": M_ROT_KG,
            "phases_deg": {str(k): v for k, v in PHASES_DEG.items()},
            "flywheel_masses_kg": FLYWHEEL_MASS_KG,
            "excitation_file": "rt_602a.tan (X72-1.2, R1, LLT LowTV, 2026-04-01)",
            "mip_support_bar": [float(SUPPORT_MIP[0]), float(SUPPORT_MIP[-1])],
        },
        "assumptions": {
            "J_crank": "m_rot * r^2, lumped rotating mass at crank radius (estimate)",
            "J_flywheel": "0.5*m*R^2 uniform-disc bound; rim distribution not published (estimate)",
            "stiffness": "G*Jp/L per journal segment; crank-web flexibility not published (estimate)",
            "damping": "modal zeta=3% on elastic modes (assumption)",
            "boundary": "free-free engine chain; no propeller/shaft/governor in baseline",
            "conrod_L": "X72 MIM 2018-11; X72-1.2 component table not published",
        },
        "source_notes": [
            "https://wingd.com/products-solutions/engines/x72-12",
            "https://wingd.com/media/ebvbqd1i/x72-12.pdf (Forces + Moments, EnDyn v43.1, 26 Nov 2026)",
            "https://wingd.com/media/f40f0vd5/excitations.zip (Excitations Files, 07 Dec 2026)",
            "Marine Installation Manual X72-1.2 Issue 2026-02, 212 pp",
            "Marine Installation Manual X72 Issue 2018-11, Table 3-2",
            "Alignment Instruction DAAD040460 Rev C 01.04.2025, Table 2-1",
        ],
        "chain_baseline": {
            "J_nodes_kgm2": chain["J"].tolist(),
            "J_total_kgm2": chain["j_total"],
            "k_cyl_Nm_rad": chain["k_cyl"],
            "k_fw_Nm_rad": chain["k_fw"],
            "natural_freq_hz": chain["wn_hz"].tolist(),
            "mode_shapes": chain["Phi"].tolist(),
            "node_labels": NODE_LABELS,
        },
        "validation": val,
        "gas_harmonics": gas_table,
        "inertia_harmonics_per_cyl_MNm": inertia_table,
        "response_rated": resp,
        "response_rated_gas_only": resp_gas,
        "speed_ripple": {
            "speed_pp_rad_s": sp["speed_pp_rad_s"],
            "speed_pp_pct": sp["speed_pp_pct"],
            "speed_rms_pct": sp["speed_rms_pct"],
            "j_total_kgm2": sp["j_total"],
            "net_by_order_MNm": sp["net_by_order_MNm"],
        },
        "sweep": sweep,
        "critical_speeds": critical,
        "sensitivity": sens,
    }
    (OUT / "x72_dynamics_results.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    ui = export_ui_data(chain)
    (OUT / "x72_dynamics_ui.json").write_text(json.dumps(ui, separators=(",", ":"), ensure_ascii=False))

    plot_harmonic_spectrum(C_GAS, C_INERTIA_89, OUT / "harmonic_spectrum.png")
    plot_torque_speed(RPM_R1, OUT / "torque_speed_ripple.png")
    plot_campbell(OUT / "campbell.png")
    plot_modes(OUT / "modes.png")

    print("mean torque validation:", val["mean_torque_expected_MNm"], val["mean_torque_excitation_MNm"], val["mean_torque_error_pct"])
    print("modes Hz:", np.round(chain["wn_hz"], 2))
    print("J total:", chain["j_total"])
    print("max response spring MNm:", max(r["max_spring_MNm"] for r in resp))
    print("max response order:", max(resp, key=lambda r: r["max_spring_MNm"])["order"])
    print("speed ripple p-p %:", sp["speed_pp_pct"])
    print("critical:", critical)
    print("files:", sorted(p.name for p in OUT.iterdir()))


if __name__ == "__main__":
    main()
