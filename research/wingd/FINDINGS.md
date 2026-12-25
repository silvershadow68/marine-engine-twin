# Survey WinGD X72-B — mass-elastic / torsional data

Data: 2026-12-24. Fonti ufficiali scaricate e lette.

## Conclusione
WinGD non pubblica su wingd.com una tabella mass-elastic torsionale (inerzie nodali + rigidezze torsionali) per X72-B.
Pubblica:
1. geometria, potenze, masse del motore (MIM X72-B / product sheet);
2. un modello equivalente 2D dell'albero per **allineamento** (bending), non per torsione (Alignment Instruction Rev C 2025-04-01, Table 2-1);
3. GTD (app Windows gratuita) che dà prestazioni e **Jeng scalare**, non la catena lumped;
4. form TVC pubblico da compilare; il calcolo TVC con il modello mass-elastic del motore lo fa WinGD (Engine Dynamics);
5. EnDyn (3D FE crankshaft models) gratuito per i licensee, non pubblico.

## Evidenze
- MIM X72-B 2023-03 (218 pp), https://wingd.com/media/wnxhhvdl/mim_wingd_x72-b_20230301.pdf
  - "mass elastic"/"mass-elastic"/"masselastic": 0 occorrenze nel testo.
  - §4.5.1: J_tot = J_eng + J_S + J_P; "Engine inertia (Jeng): refer to GTD"; propeller inertia includes entrained water.
  - §6.4: TVC must be done for every project; §6.9: forms/questionnaires via dynamics.ch@wingd.com.
- Alignment Instruction Marine Propulsion (DAAD040460 Rev C, 2025-04-01), https://wingd.com/media/dyyelikt/instructions-for-alignment-of-marine-propulsion_wingd-2s.pdf
  - §2.2.1: equivalent 2D crankshaft models only give static loads for 3 aftmost main bearings; deviations vs EnDyn ~5% (mb#1/#2) and ~10% (mb#3); other results "not realistic".
  - Table 2-1 X72/X72-B (5-8 cyl): lflg 210, dflg 1395, lmb1 697, dj 880, ltb 504, lmb2 386, deq 470, lC 646, FTB 55000 N, FC 272000 N, hmb 1575, etb -176, bearing stiffness 7E9 N/m, clearance 0.45 mm.
  - FC = 272 kN ≈ 27.74 t (crank + running gear, force mass); FTB = 55 kN ≈ 5.61 t (thrust collar + gear wheel). Static/gravitational masses, not torsional inertias.
  - §1.2.2: EnDyn free for licensees (TechLicSupport@wingd.com); §2.1 EnDyn includes 3D FE crankshaft models + running gear/flywheel/bearing models.
- GTD: https://wingd.com/products-solutions/engines/general-technical-data
  - GTD 2.31.0.2 free, Windows 7+, .NET 4.6.2. MSI + update ZIP inspected locally.
  - GTD Summary.xsl: "Engine inertia is given for engine including smallest flywheel, but without damper, front disc on crankshaft and PTO." Scalar Jeng only; no nodal mass-elastic data.
- TVC marine order form AD-T1-17 Rev.2.0, https://wingd.com/media/df4oykp2/form_wingd_2s_torsional-vibration-calculation-tvc-_marine.pdf
  - Customer supplies: engine model/power/speed, flywheel inertia and mass, front disc inertia/mass, TV damper type/manufacturer, shaft diameters/lengths and UTS, propeller inertia/mass incl. entrained water, gear/PTO data.
  - It does not ask for engine internal nodal inertias/stiffnesses: WinGD does the engine model.
- X72-B product sheet: bore 720 mm, stroke 3086 mm, speed 66-89 rpm, 5-8 cyl, R1 19,600-31,360 kW.
  - https://wingd.com/products-solutions/engines/x72-b
- Operation Manual X72-B (public copy on ManualsLib; WinGD OM in Customer Portal): Table 11-1 only bore/stroke/speed/stroke ratio/cyl/pulses; no inertia. Data marked confidential.

## Implicazione per il digital twin
- Riscalare il twin a X72-B (bore 0.72, stroke 3.086, 66-89 rpm, 5-8 cyl) è possibile con dati pubblici.
- Per il modello torsionale: Jeng scalare (GTD) può calibrare l'inerzia totale; massa FC ≈ 27.7 t per manovella è un riferimento reale per la massa crank+running gear. Distribuzione nodale e rigidezze torsionali restano stime non ufficiali.
- Non usare Table 2-1 come modello mass-elastic torsionale: è un modello di flessione/allineamento, non di torsione.
- Dati torsionali reali: richiedere TVC a WinGD/licensee (dynamics.ch@wingd.com) o EnDyn via licensee; il report TVC contiene il modello mass-elastic e le frequenze naturali.

## Aggiornamento 2026-12-24: pagina X72-1.2
URL: https://wingd.com/products-solutions/engines/x72-12

La pagina X72-1.2 (Installation 52 doc; O&M 22) ha la sezione Engine and System Dynamics con 14 documenti (07-12-2026), tra cui:
- `Forces + Moments` (https://wingd.com/media/ebvbqd1i/x72-12.pdf), output EnDyn v43.1 per 5-8X72-1.2, 89 rpm R1:
  - 5X72-1.2 FCV2: m_rot 8479 kg, m_osc 9798 kg per cilindro; cs_free/cs_flywh 887 kg; dx 1.292/1.382 m.
  - 6X72-1.2 FCV2: m_rot 8479 kg, m_osc 9798 kg; nessun cs_free/cs_flywh; dx 1.292 m (cyl6 senza dx stampato).
  - 7X72-1.2 FCV1: m_rot 8344 kg, m_osc 9798 kg; cs 405 kg.
  - 8X72-1.2 FCV1: m_rot 8344 kg, m_osc 9798 kg; cs 1215 kg.
  - FCV3/FCV4 5X72: m_rot 8624/8524 kg, m_osc 9798 kg.
  Queste sono masse traslazionali EnDyn (rotante/oscillante), non inerzie torsionali nodali.
- `Excitations Files` ZIP (https://wingd.com/media/f40f0vd5/excitations.zip, 7.843 MB):
  - Excitations_Marine_261126.pdf: X72-1.2 -> rt_602 (LLT LowTV), rt_603 (Delta Bypass LowTV), n_limit 76.
  - 936 file .tan e 936 .rad (norm + misf); esempio rt_602a.tan / rt_602a.rad: 24 ordini + ordine 0, 25 punti di supporto in MIP [bar] da 1.275 a 24.856, coefficienti tangenziali/radiali in N/mm2, BASE mip, PLAW.
  - Mass_excitations PDF: formulario mass force Rm/Tm (non tabella per motore).
- MIM X72-1.2 2026-02 (212 pp): 0 occorrenze "mass elastic"/"mass-elastic"/"masselastic"; JEng -> GTD; TVC via §6.9.
- Conclusione: la pagina X72-1.2 offre dati reali di masse (m_osc 9798 kg, m_rot 8344-8624 kg) e eccitazioni armoniche reali, ma non ancora la catena mass-elastic torsionale (inerzie nodali + rigidezze torsionali). Stessa conclusione di fondo; base dati molto migliore.

## Modello dinamico eseguito (2026-12-24)
- Script: `dynamics/x72_dynamics.py`; risultati: `dynamics/x72_dynamics_results.json`; report: `dynamics/X72_1_2_DYNAMICS.md`.
- Validazione coppia media: 2.5236 MNm attesa da P/omega vs 2.5197 MNm da rt_602a ordine0 ×6, errore -0.155%.
- Modello 7 nodi (6 manovelle+volano), free-free, J stimati da m_rot*r² e volano medio; k da G*Jp/L; zeta 3%.
- Modi elastici baseline: 28.21, 52.44, 76.04, 99.47, 118.66, 131.02 Hz.
- Risposta 89 rpm: coppia dinamica massima 5.27 MNm (ordine 3); ordine 6 0.343 MNm; ripple rigido 4.82% p-p (solo motore, senza elica).
- Sensibilità modo1 14.3-34.2 Hz (volano light/medium/heavy × stiffness factor 0.3-1.0); TVC ancora necessario.
- Dataset UI `dynamics/x72_dynamics_ui.json` esportato da `x72_dynamics.py` e incorporato in `Maxwell_Marine_Engine_3D.html` (scheda «Dinamica X72-1.2» del pannello sinistro): slider 63–89 rpm, volano light/medium/heavy, k 0.3/0.5/0.75/1.0, readout e grafico 360°; QA browser conferma gli stessi valori baseline del modello Python.
