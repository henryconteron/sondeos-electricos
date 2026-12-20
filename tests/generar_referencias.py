"""Genera tests/referencias.json con valores independientes del código JavaScript.

1. Cuadratura de alta precisión (mpmath.quadosc, 25 cifras) de las integrales de Hankel de la
   resistividad aparente Schlumberger ideal (J1) y Wenner (J0), sin filtros digitales.
2. pyGIMLi (Rücker et al., 2017), clase VESModelling, para Schlumberger con MN finito.
3. Inversión por capas de pyGIMLi (VESManager) de un conjunto sintético con ruido, para comparar.

Uso: pip install mpmath pygimli  y luego  python3 tests/generar_referencias.py
"""
import json, os
import numpy as np
import mpmath as mp

mp.mp.dps = 25
MODELOS = {
    "H": ([100, 10, 1000], [5, 15]),
    "K": ([50, 800, 20], [3, 25]),
    "A": ([20, 200, 2000], [2, 10]),
    "Q": ([1500, 300, 30], [4, 30]),
    "cinco": ([300, 40, 600, 15, 3000], [1.5, 6, 20, 40]),
    "contraste": ([7623.3, 2.6553, 683.5], [1.0254, 74.17]),
}
S = [round(float(x), 6) for x in np.logspace(0, 3, 13)]


def T(lam, rho, h):
    t = mp.mpf(rho[-1])
    for i in range(len(rho) - 2, -1, -1):
        th = mp.tanh(lam * h[i])
        t = (t + rho[i] * th) / (1 + t * th / rho[i])
    return t


def schl(s, rho, h):
    s = mp.mpf(s); r1 = mp.mpf(rho[0])
    f = lambda l: (T(l, rho, h) - r1) * mp.besselj(1, l * s) * l
    return float(r1 + s * s * mp.quadosc(f, [0, mp.inf], omega=s))


def G(r, rho, h):
    """G(r) = rho1/r + integral de (T - rho1) J0(l r). Si el núcleo se apaga (exp(-2 l h1)) antes de unos
    300 ceros de J0, se integra tramo a tramo entre ceros y la cola con quadosc; si no, quadosc directo.
    (quadosc solo pierde precisión a distancias cortas, donde el núcleo cae antes de oscilar.)"""
    r = mp.mpf(r); r1 = mp.mpf(rho[0])
    f = lambda l: (T(l, rho, h) - r1) * mp.besselj(0, l * r)
    lmax = 60 / mp.mpf(h[0])
    nceros = int(lmax * r / mp.pi) + 2
    if nceros > 300:
        return r1 / r + mp.quadosc(f, [0, mp.inf], omega=r)
    ceros = [mp.besseljzero(0, k) / r for k in range(1, nceros + 1)]
    pts = [mp.mpf(0)] + [mp.mpf(10) ** e / r for e in (-12, -9, -6, -4, -3, -2, -1)] + ceros
    return r1 / r + mp.quad(f, sorted(set(pts))) + mp.quadosc(f, [ceros[-1], mp.inf], omega=r)


def wenner(a, rho, h):
    a = mp.mpf(a)
    return float(2 * a * (G(a, rho, h) - G(2 * a, rho, h)))


ref = {"S": S, "modelos": {}, "nota": "Generado con tests/generar_referencias.py"}
for nombre, (rho, h) in MODELOS.items():
    rho_m = [mp.mpf(x) for x in rho]; h_m = [mp.mpf(x) for x in h]
    ref["modelos"][nombre] = {"rho": rho, "h": h,
                              "schlumberger_ideal": [schl(s, rho_m, h_m) for s in S],
                              "wenner": [wenner(s, rho_m, h_m) for s in S]}
    print(nombre, "listo")

import pygimli as pg
from pygimli.physics.ves import VESModelling, VESManager
ab2 = np.array(S[1:]); mn2 = ab2 / 10
for nombre, (rho, h) in MODELOS.items():
    f = VESModelling(ab2=ab2, mn2=mn2)
    ref["modelos"][nombre]["pygimli_mn10"] = [float(x) for x in f.response(list(h) + list(rho))]
ref["pygimli"] = {"version": pg.__version__, "ab2": ab2.tolist(), "mn2": mn2.tolist()}

# Conjunto sintético con ruido gaussiano en ln(rho_a) de 3 %, semilla fija, para comparar inversiones.
rng = np.random.default_rng(20261220)
ab2i = np.logspace(0, np.log10(300), 25); mn2i = np.where(ab2i < 20, 0.5, 5.0)
rho_v, h_v = [120, 15, 400, 40], [3, 12, 30]
f = VESModelling(ab2=ab2i, mn2=mn2i)
lim = np.array(f.response(h_v + rho_v))
obs = lim * np.exp(0.03 * rng.standard_normal(len(ab2i)))
# pyGIMLi con su arranque por defecto y con un arranque cercano al modelo verdadero (lam = 1).
res = {}
for nombre, inicio in (("defecto", None), ("cercano", [3., 10., 25., 120., 15., 400., 40.])):
    mgr = VESManager()
    kw = dict(err=np.full(len(obs), 0.03), ab2=ab2i, mn2=mn2i, nLayers=4, lam=1, verbose=False)
    if inicio:
        kw["startModel"] = inicio
    mgr.invert(obs, **kw)
    m = np.array(mgr.model)
    res[nombre] = {"h": m[:3].tolist(), "rho": m[3:].tolist(), "chi2": float(mgr.inv.chi2())}
ref["inversion"] = {"ab2": ab2i.tolist(), "mn2": mn2i.tolist(), "rho_verdadero": rho_v, "h_verdadero": h_v,
                    "observado": obs.tolist(), "error": 0.03, "pygimli": res}
print("pyGIMLi:", res)
json.dump(ref, open(os.path.join(os.path.dirname(__file__), "referencias.json"), "w"), indent=1)
