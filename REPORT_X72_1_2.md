# X72-1.2 — Dinamica torsionale e monitor interattivo

**Maxwell · Aletheia** — 25 dicembre 2026

**Oggetto:** studio della dinamica torsionale del motore WinGD 6X72-1.2 FCV2 (R1, 89 rpm, 23,52 MW, MIP 21 bar) su dati pubblici WinGD/EnDyn e stime dichiarate; integrazione nel digital twin 3D e nuova dashboard UI.

> **Status.** Modello numerico eseguito e validato analiticamente. Non è un calcolo certificativo WinGD né un TVC: mancano inerzie nodali ufficiali, rigidezze delle manovelle, damping del damper, elica/albero e condizioni di progetto. I valori sono riproducibili e comparabili con il modello Python; restano un riferimento pubblico, non un risultato di licenza.

## Sintesi

- **Validazione numerica superata:** la coppia media dell’ordine 0 × 6 cilindri è **2,5197 MNm**, contro **2,5236 MNm** di `P/ω`; errore **−0,1546%**. Ortogonalità modale, residuo modale e cancellazione degli ordini non multipli di 6 sono a livello macchina (≤ 3,7e−12 Nm).
- **Risposta a 89 rpm:** picco elastico **5,2701 MNm all’ordine 3** (gas + inerzia; ≈2,1× la coppia media); spostamento nodale massimo **2,56 mrad**. Solo gas: 2,7092 MNm all’ordine 3. La coppia netta è dominata dall’ordine 6 (1,84 MNm).
- **Ripple di velocità rigido:** **4,815% picco–picco** (0,4488 rad/s), **1,70% RMS**, per il solo motore libero–libero.
- **Modo 1 stimato:** **28,21 Hz**; l’ordine 24 lo incrocia a **70,53 rpm** dentro il campo 63–89 rpm, ma la coppia dell’ordine 24 è piccola e l’incrocio non è il picco di risposta.
- **Incertezza principale:** `J_crank`, `J_flywheel`, rigidezze `k` e damping ζ sono stime. La sensibilità (volano light/medium/heavy × fattore k 0,3–1,0) porta il modo 1 tra **14,3 e 34,2 Hz**. Serve il TVC WinGD o un EnDyn licensee per fissare la catena.
- **Integrazione:** la scheda **Dinamica X72-1.2** del pannello sinistro del digital twin usa lo stesso dataset (20 KB) e lo stesso solver modale nel browser; il baseline browser coincide con Python. La nuova **Dashboard UI** `X72_1_2_Dashboard.html` presenta sweep, risposta armonica, modi, heatmap di sensibilità, validazione e provenienza dei dati, con collegamenti a twin e report.

## 1. Perimetro e provenienza dei dati

**Dati reali usati**

| Dato | Valore | Fonte |
|---|---|---|
| Motore / rating | 6X72-1.2 FCV2, R1, 89 rpm, 23,52 MW, MIP 21 bar | pagina WinGD X72-1.2; `rt_602a.tan` |
| Geometria | alesaggio 720 mm, corsa 3.086 mm, r = 1,543 m | MIM X72-1.2 2026-02; MIM X72 2018-11 |
| Massa oscillante `m_osc` | 9.798 kg per cilindro | EnDyn `Forces + Moments` v43.1 (26-11-2026) |
| Massa rotante `m_rot` | 8.479 kg per cilindro | EnDyn `Forces + Moments` v43.1 |
| Fasi manovelle cyl 1…6 | 0°, 240°, 120°, 180°, 60°, 300° | EnDyn `Forces + Moments` |
| Nodi cyl 6…cyl 1 → volano | dx = 1,292 m; volano dx = 2,233 m | EnDyn `Forces + Moments` |
| Gas `rt_602a.tan` | 25 supporti MIP 1,275–24,856 bar; ordini 0–24; X72-1.2 R1 LLT LowTV 2026-04-01 | pacchetto `Excitations Files` |
| Volano / biella | Ø 4,012 m; biella 3,086 m; masse light 1,42 t / medium 12,78 t / heavy 18,59 t | MIM X72 2018-11 Table 3-2 |
| Perno | Ø 880 mm | Alignment DAAD040460 Rev C, Table 2-1 |

**Stime dichiarate**

- `J_crank = m_rot·r²` = **20.187 kg·m²** per manovella (massa rotante reale lumped al raggio di manovella).
- `J_flywheel = 0,5·m·R²` = **25.714 kg·m²** per il volano medio da 12,78 t; distribuzione della corona non pubblicata.
- Rigidezza `k = G·Jp/L` con G = 80 GPa, Jp = πd⁴/32, d = 0,880 m, L = 1,292 m tra cilindri e 2,233 m verso il volano; flessibilità delle manovelle non pubblicata.
- Damping modale **ζ = 3%** sugli elastici; confine **free-free del solo motore**, senza elica, shaft generator, PTO, damper o governatore.
- Biella e diametro volano dal MIM X72 2018-11; tabella componenti X72-1.2 non pubblicata.

## 2. Modello

La coppia del gas per cilindro `i`, dal file `rt_602a.tan` interpolato a 21 bar, è:

`T_g,i(t) = Re[ Σ_ν C_ν · A_p · r · exp(i ν (ω t + φ_i)) ]`

con `A_p = π/4 · 720² mm²`, `r = 1,543 m`, ordini `ν = 0…24` e fasi `φ_i`.

La coppia d’inerzia della massa oscillante reale (cinematica esatta slider–crosshead, biella `L = 3,086 m`) è:

`T_m,i(α) = −m_osc · ω² · y''(α) · y'(α)`, con `y(α) = r cos α + sqrt(L² − r² sin² α)`

I coefficienti di Fourier dell’inerzia sono calcolati fino all’ordine 24.

La catena torsionale ha **7 nodi**: sei dischi di manovella + volano, libera–libera. La risposta armonica è risolta in coordinate modali complesse:

`q_j(ν) = (Φᵀ F(ν))_j / (ω_n,j² − (ν ω)² + i · 2 ζ ω_n,j (ν ω))`

La coppia netta eccita il modo rigido; le deformazioni elastiche sono calcolate sui modi `Φ` normalizzati in massa (`Φᵀ M Φ = I`). Il ripple di velocità è il ripple rigido del solo motore, senza elica/governatore.

**Frequenze naturali baseline (Hz):** 28,2138 · 52,4415 · 76,0408 · 99,4675 · 118,6585 · 131,0161. `J_tot = 146.836,9 kg·m²`.

## 3. Validazione eseguita

| Controllo | Risultato | Esito |
|---|---:|---|
| Coppia media attesa `P/ω` | 2,523589 MNm | riferimento |
| Eccitazione ordine 0 × 6 | 2,519688 MNm | misurata |
| Errore di coerenza | −0,154616 % | PASS |
| `max|ΦᵀMΦ − I|` | 1,33e−15 | PASS |
| Ortogonalità modo rigido `max|ΦᵀM·1|` | 3,69e−13 | PASS |
| Residuo modale massimo | 3,64e−12 Nm | PASS |
| Cancellazione ordini non ×6 | 2,10e−15 MNm | PASS |

**Confronto tuning** `rt_603a` (Delta Bypass LowTV) vs `rt_602a`: stessa coppia media; differenze di ampiezza **+1,81%** (ord. 6), **+7,33%** (12), **+9,14%** (18), **+1,40%** (24).

**QA browser del digital twin:** cinematica 361 campioni, errore biella 8,88e−16 m, disallineamento verticale 0, corsa 0, minima luce radiale 0,004 m; nessun errore JavaScript; baseline browser uguale al modello Python (2,5197 MNm; 4,815% p-p; 5,2701 MNm ord. 3; 28,2138 Hz; 70,5346 rpm).

## 4. Risultati a 89 rpm

**Armoniche gas (MNm)**

| Ordine | Per cilindro | Totale 6 cilindri |
|---:|---:|---:|
| 0 | 0,419948 | **2,519688** |
| 6 | 0,320684 | **1,924103** |
| 12 | 0,025799 | **0,154796** |
| 18 | 0,005198 | **0,031186** |
| 24 | 0,003170 | **0,019022** |

Gli ordini non multipli di 6 si cancellano nella somma tra cilindri (≈ 2e−15 MNm) ma restano eccitazioni locali importanti.

**Risposta elastica e coppia netta (gas + inerzia)**

| Ordine | Max coppia elastica | Max spostamento nodale | Coppia netta |
|---:|---:|---:|---:|
| 1 | 0,8427 MNm | 0,2352 mrad | ≈ 2e−16 MNm |
| 2 | 2,1447 MNm | 1,2021 mrad | ≈ 2e−15 MNm |
| 3 | **5,2701 MNm** | **2,5622 mrad** | ≈ 6e−16 MNm |
| 6 | 0,3430 MNm | 0,2593 mrad | **1,8398 MNm** |
| 12 | 0,0370 MNm | 0,0308 mrad | 0,1548 MNm |
| 18 | 0,0361 MNm | 0,0276 mrad | 0,0312 MNm |
| 24 | 0,0059 MNm | 0,0035 mrad | 0,0190 MNm |

Solo gas (senza inerzia): picco **2,7092 MNm all’ordine 3**. L’inerzia della massa oscillante reale aggiunge quindi un contributo sostanziale all’ordine 3.

**Ripple rigido di velocità:** picco–picco **0,448788 rad/s = 4,8153% di ω**; RMS **1,7015%**; `J_tot = 146.836,9 kg·m²`. Ordine dominante 6 (coppia netta 1,8398 MNm); ordine 12 0,1548 MNm; 18 0,0312 MNm; 24 0,0190 MNm.

![Coppia e ripple a 89 rpm](dynamics/torque_speed_ripple.png)

![Spettro armonico](dynamics/harmonic_spectrum.png)

## 5. Campbell, sensibilità e limite del modello

- Modo 1 stimato **28,21 Hz**; l’ordine 24 lo incrocia a **70,53 rpm** (dentro 63–89 rpm); l’ordine 18 incrocerebbe a ~94 rpm (fuori campo).
- A 89 rpm l’ordine 24 vale 0,0190 MNm netta e 0,0059 MNm elastica: l’incrocio non è il picco di risposta.
- Sensibilità del modo 1 (Hz) su 12 catene:

| Volano | k 0,3× | k 0,5× | k 0,75× | k 1,0× |
|---|---:|---:|---:|---:|
| Light | 18,7 | 24,2 | 29,6 | 34,2 |
| Medium | 15,5 | 20,0 | 24,4 | **28,2** |
| Heavy | 14,3 | 18,4 | 22,6 | 26,1 |

L’intervallo **14,3–34,2 Hz** è l’incertezza principale: la rigidità torsionale delle manovelle e l’inerzia del volano non sono pubblicate. Il TVC WinGD è necessario per fissarle.

![Campbell](dynamics/campbell.png)

![Modi elastici](dynamics/modes.png)

## 6. Integrazione nel digital twin 3D

Il file autonomo offline `Maxwell_Marine_Engine_3D.html` incorpora `dynamics/x72_dynamics_ui.json` (20 KB) in fase di build (`build.py`, variabile `window.X72_DYN`). Il pannello sinistro ha due schede: **Ciclo** e **Dinamica X72-1.2**. La scheda dinamica offre:

- regime 63–89 rpm;
- volano light/medium/heavy;
- fattore rigidezza 0,3 / 0,5 / 0,75 / 1,0 (12 catene precalcolate);
- readout coppia media, ripple p–p, picco elastico/ordine, modo 1, incrocio ordine 24;
- grafico della coppia gas+inerzia su 360° con marker all’angolo corrente.

Il solver nel browser risolve in coordinate modali complesse gli ordini 1–24 e il ripple rigido; nessun calcolo Python nel browser. Il baseline verificato coincide con Python: **2,5197 MNm**, **4,815% p-p**, **5,2701 MNm (ord. 3)**, **28,2138 Hz**, **70,5346 rpm**.

La scheda è un **modulo di riferimento X72-1.2 separato**, non la dinamica del motore didattico a 3 cilindri visualizzato.

![Digital twin — scheda Dinamica X72-1.2](shots/integration_dynamics.png)

![Digital twin — vista completa](shots/integration_full.png)

## 7. Dashboard UI

La nuova dashboard `X72_1_2_Dashboard.html` (102 KB, autonoma, offline; generata da `build_dashboard.py` da `src/dashboard_template.html`, `src/dashboard.js` e dai due JSON) è il cruscotto di lettura e confronto del modello. La UI segue una organizzazione a **sidebar sinistra persistente + contenuto selezionato a destra**: il menu elenca sette voci sempre visibili e la vista attiva mostra un solo pannello:

- **Panoramica**: sei indicatori chiave (potenza/regime, coppia media, picco elastico, ripple, modo 1, incrocio ordine 24) più stato del modello e perimetro dati/stime;
- **Sweep di esercizio**: slider 63–89 rpm, selezione volano e k, readout e grafico coppia gas+inerzia su 360°;
- **Risposta armonica**: barre per ordine 1–24, scala log, serie gas+inerzia vs solo gas, toggle coppia netta;
- **Modi elastici**: selettore M1–M6 e forma del modo su 7 nodi;
- **Sensibilità modo 1**: heatmap 3 volani × 4 fattori k, celle cliccabili che applicano la catena;
- **Validazione numerica**;
- **Provenienza dati** (reali vs stime) con fonti e limiti dichiarati;
- collegamenti a digital twin e report nella sidebar e nell’header.

**QA browser eseguita** (Chromium headless 1440×900 e 390×844): sidebar `position:sticky` a sinistra (h 900 al desktop, h 147 in layout mobile compatto), sette voci di menu e una sola vista visibile alla volta; click su ogni voce aggiorna il pannello e il titolo; canvas ridimensionati (Sweep 1010×220, Risposta 1010×280, Modi 1010×240); nessun errore JavaScript e nessun overflow orizzontale su mobile (docW 375 su viewport 390); baseline dashboard uguale a Python (2,5197 MNm; 4,8153% p-p; 5,2701 MNm ord. 3; 28,2138 Hz; 70,5346 rpm); slider 63 rpm → ripple 9,8268% e picco 3,9558 MNm; click coppia netta, M3 e cella heatmap applicano correttamente la catena; reset a medium/k 1 restituisce il baseline.

![Dashboard X72-1.2 — Sweep con sidebar](shots/dashboard_full.png)

![Dashboard X72-1.2 — Panoramica con sidebar](shots/dashboard_top.png)

## 8. Limiti dichiarati

- Non è un calcolo TVC né una verifica di resistenza torsionale: mancano inerzie nodali ufficiali, rigidezze torsionali delle manovelle, damping del damper, inerzia elica/albero e condizioni di progetto.
- `J_crank`, `J_flywheel`, `k` e `ζ` sono stime dichiarate e testate in sensibilità.
- Geometria biella/volano dal MIM X72 2018-11, non da una tabella componenti X72-1.2.
- Modello solo motore, libero–libero: niente elica, shaft generator, PTO, damper o governatore.
- Sweep 63–89 rpm a MIP fissato 21 bar; non è una mappa di rating reale.
- Gas solo tangenziale; forze radiali/laterali, vibrazioni di hull e axial non modellate; nessuna termica, combustione o transiente: solo risposta armonica stazionaria.
- Dati EnDyn pubblici per FCV2 6 cilindri; altre varianti FCV non modellate.
- Il digital twin è didattico: geometria 1:1 in metri e semplificazioni termodinamiche dichiarate; la scheda dinamica è un modulo di riferimento separato.

## 9. Riproducibilità e file

```bash
python3 dynamics/x72_dynamics.py   # results.json + ui.json + plot
python3 build.py                    # Maxwell_Marine_Engine_3D.html
python3 build_dashboard.py          # X72_1_2_Dashboard.html
python3 build_report.py             # X72_1_2_Report.html (+ PDF via browser)
```

- `dynamics/x72_dynamics.py` — simulazione, grafici, export dataset UI.
- `dynamics/x72_dynamics_results.json` — risultati, validazione, sensibilità.
- `dynamics/x72_dynamics_ui.json` — dataset compatto (20 KB) per twin e dashboard.
- `Maxwell_Marine_Engine_3D.html` — digital twin offline con scheda Dinamica X72-1.2.
- `X72_1_2_Dashboard.html` — dashboard UI offline.
- `X72_1_2_Report.html` / `X72_1_2_Report.pdf` / `REPORT_X72_1_2.md` — questo report.
- `shots/dashboard_full.png`, `shots/dashboard_top.png`, `shots/integration_dynamics.png`, `shots/integration_full.png` — evidenze QA visiva.

Repository: https://github.com/silvershadow68/marine-engine-twin — integrazione digital twin nel commit `8c12ae2`; fase dashboard/report nel commit successivo sul branch `main`.

## 10. Fonti

- WinGD — X72-1.2 product page: https://wingd.com/products-solutions/engines/x72-12
- WinGD — X72-1.2 Forces + Moments (EnDyn v43.1, 26 Nov 2026): https://wingd.com/media/ebvbqd1i/x72-12.pdf
- WinGD — Excitation Files (X72-1.2 R1 LLT LowTV, 07 Dec 2026): https://wingd.com/media/f40f0vd5/excitations.zip
- Marine Installation Manual X72-1.2, Issue 2026-02 (212 pp); Marine Installation Manual X72, Issue 2018-11, Table 3-2; Alignment Instruction DAAD040460 Rev C, 01.04.2025, Table 2-1.
