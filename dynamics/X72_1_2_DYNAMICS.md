# X72-1.2 — modello dinamico di carico e vibrazioni torsionali

**Stato:** modello numerico eseguito e validato analiticamente. Non è un calcolo certificativo WinGD; è una base pubblica calibrata con dati reali e con parti dichiaratamente stimate.

## 1. Dati reali usati

**Motore:** 6X72-1.2 FCV2, R1, 89 rpm, 23.520 MW, MIP 21 bar, alesaggio 720 mm, corsa 3.086 mm, raggio r = 1.543 m, 6 cilindri.

**Documenti e valori:**

- `Forces + Moments` (EnDyn v43.1, 26-11-2026), output pubblico per 6X72-1.2 FCV2:
  - `m_osc = 9.798 t` per cilindro (massa oscillante reale);
  - `m_rot = 8.479 t` per cilindro;
  - fasi manovelle cyl 1…6 = `0°, 240°, 120°, 180°, 60°, 300°`;
  - ordine dei nodi dal lato libero al volano: cyl 6, cyl 5, cyl 4, cyl 3, cyl 2, cyl 1;
  - spaziatura `dx = 1.292 m`, distanza volano `dx = 2.233 m`.
- `rt_602a.tan` (X72-1.2, R1, LLT LowTV, Tier2, diesel, 01-04-2026) dal pacchetto `Excitations Files`:
  - 25 supporti da 1.275 a 24.856 bar; interpolato a MIP 21 bar;
  - ordini 0…24, coefficienti tangenziali in N/mm²; coppia per cilindro `T = C · A_p · r`, con `A_p = π/4 · 720² mm²`.
- `Marine Installation Manual X72` 2018-11, Table 3-2: biella 3.086 m; volano diametro 4.012 m; masse volano light/medium/heavy 1.420 / 12.780 / 18.585 kg.
- `Alignment Instruction` DAAD040460 Rev C 01.04.2025, Table 2-1: diametro perno 880 mm (riga X72).
- `MIM X72-1.2` Issue 2026-02, 212 pp: nessuna tabella mass-elastic; `Jeng` rimanda al GTD; TVC/EnDyn restano interni/licensee.

## 2. Modello

Coppia del gas per cilindro `i`:

`T_g,i(t) = Re[ Σ_ν C_ν A_p r · exp(i ν (ω t + φ_i)) ]`

Coppia d’inerzia della massa oscillante reale `m_osc = 9.798 t`, con cinematica esatta slider–crosshead e biella `L = 3.086 m`:

`T_m,i(α) = −m_osc · ω² · y''(α) · y'(α)`

dove `y(α) = r cos α + sqrt(L² − r² sin² α)`; i coefficienti di Fourier sono calcolati numericamente fino all’ordine 24.

Catena torsionale a 7 nodi: sei dischi di manovella + volano, libera–libera (senza elica):

- `J_crank = m_rot r² = 20.187 kg·m²` per manovella (stima da massa rotante reale al raggio di manovella);
- `J_flywheel = 0.5 m R² = 25.714 kg·m²` (volano medio; stima con distribuzione uniforme, non dato WinGD);
- `J_tot = 146.837 kg·m²`;
- rigidità `k = G J_p / L` con `G = 80 GPa`, `J_p = π d⁴/32`, `d = 0.880 m`, `L = 1.292 m` tra cilindri e `L = 2.233 m` verso il volano (stima che ignora la flessibilità delle manovelle);
- smorzamento modale `ζ = 3%` sugli elastici (assunzione).

La risposta armonica è risolta in coordinate modali; la coppia netta eccita il modo rigido, mentre le deformazioni elastiche sono calcolate sui modi `Φ` normalizzati in massa (`ΦᵀMΦ = I`). La fluttuazione di velocità è il ripple rigido del solo motore, senza elica/governatore.

## 3. Validazione eseguita

- **Coppia media:** `P/ω` a 89 rpm = **2.5236 MNm**; ordine 0 di `rt_602a` × 6 cilindri = **2.5197 MNm**; errore **−0.155%**. I coefficienti del file sono quindi coppia per cilindro, coerenti con potenza e velocità.
- **Ortogonalità modale:** `max|ΦᵀMΦ − I| = 1.33e−15`; `max|ΦᵀM·1| = 3.69e−13`.
- **Residuo modale massimo** (ordini 3, 6, 12, 18, 24): **3.64e−12 Nm**.
- **Cancellazione ordini non multipli di 6:** coppia netta massima **2.10e−15 MNm**.
- **Frequenze naturali elastiche** (baseline): **28.21, 52.44, 76.04, 99.47, 118.66, 131.02 Hz**.
- **Confronto tuning:** `rt_603a` (Delta Bypass LowTV) dà la stessa coppia media e differenze di ampiezza del +1.8% (ordine 6), +7.3% (12), +9.1% (18), +1.4% (24) rispetto a `rt_602a`.

## 4. Risultati a 89 rpm

Armoniche gas per cilindro e totali (MNm):

- ordine 0: 0.420 per cilindro, **2.520 totale**;
- ordine 6: 0.321 per cilindro, **1.924 totale**;
- ordine 12: 0.0258 per cilindro, **0.155 totale**;
- ordine 18: 0.0052 per cilindro, **0.031 totale**;
- ordine 24: 0.0032 per cilindro, **0.019 totale**.

Gli ordini 1–5, 7–11, ecc. si cancellano tra i cilindri (somma ≈ 0), ma restano eccitazioni locali importanti.

Risposta elastica massima (gas + inerzia):

- ordine 3: **5.27 MNm** di coppia dinamica massima nei segmenti (≈2.1× la coppia media); spostamento nodale massimo **2.56 mrad**;
- ordine 2: 2.15 MNm, 1.20 mrad;
- ordine 6: 0.343 MNm, 0.259 mrad (coppia netta 1.84 MNm);
- ordine 12: 0.037 MNm;
- ordine 18: 0.036 MNm;
- ordine 24: 0.006 MNm.
- Solo gas (senza inerzia): ordine 3 = 2.71 MNm; l’inerzia della massa oscillante reale aggiunge quindi un contributo sostanziale all’ordine 3.

**Ripple di velocità rigido (solo motore, volano medio, senza elica/governatore):**
- picco–picco **0.449 rad/s = 4.82% di ω**;
- RMS **1.70%**;
- ordine dominante 6 (coppia netta 1.84 MNm); ordine 12 = 0.155 MNm; 18 = 0.031; 24 = 0.019.

## 5. Campbell e sensibilità

- Modo 1 stimato a 28.2 Hz; l’ordine 24 lo incrocia a **70.5 rpm** (dentro 63–89 rpm).
- Risposta all’incrocio: solo ~0.045 MNm (la coppia dell’ordine 24 è piccola), quindi non domina la risposta.
- L’ordine 18 incrocerebbe il modo 1 a ~94 rpm (fuori dal campo 63–89).
- Sensibilità di modello (volano light/medium/heavy × fattore rigidità 0.3–1.0): **modo 1 tra 14.3 e 34.2 Hz**. Questa è la principale incertezza: la rigidità torsionale delle manovelle e l’inerzia del volano non sono pubblicate. Il TVC WinGD è necessario per fissarle.

## 6. Limiti dichiarati

- Non è un calcolo TVC né una verifica di resistenza torsionale: mancano inerzie nodali ufficiali, rigidezze torsionali delle manovelle, damping del damper, inerzia elica/albero e condizioni di progetto.
- `J_crank`, `J_flywheel`, `k` e `ζ` sono stime; sono dichiarate come tali e testate in sensibilità.
- Geometria biella/volano dal MIM X72 2018-11, non da una tabella componenti X72-1.2 (che non risulta pubblicata).
- Modello solo motore, libero–libero; niente elica, shaft generator, PTO, damper o governor.
- Sweep 63–89 rpm a MIP fissato 21 bar; non è una mappa di rating reale.
- Gas solo tangenziale; forze radiali/laterali, vibrazioni di hull e axial non modellate.
- Nessuna termica, nessuna combustione, nessun transiente; solo risposta armonica stazionaria.
- Dati EnDyn pubblici per FCV2 6 cilindri; altre varianti FCV non sono modellate.

## 7. File prodotti

- `dynamics/x72_dynamics.py` — simulazione, grafici ed export del dataset UI;
- `dynamics/x72_dynamics_results.json` — risultati, validazione, sensibilità;
- `dynamics/x72_dynamics_ui.json` — dataset compatto (20 KB) incorporato nel digital twin: 25 armoniche gas/inertia, 12 catene volano×rigidezza, modi, fasi e validazione;
- `dynamics/harmonic_spectrum.png`;
- `dynamics/torque_speed_ripple.png`;
- `dynamics/campbell.png`;
- `dynamics/modes.png`.

## 8. Integrazione nel digital twin 3D

Il file `Maxwell_Marine_Engine_3D.html` incorpora `x72_dynamics_ui.json` in fase di build (`build.py`, variabile `window.X72_DYN`). Il pannello sinistro ha la scheda **Dinamica X72-1.2** con:

- slider regime 63–89 rpm;
- selettori volano (light/medium/heavy) e fattore rigidezza k (0.3/0.5/0.75/1.0, 12 catene);
- readout coppia media, ripple picco–picco, picco elastico/ordine, modo 1 e incrocio ordine 24;
- grafico della coppia gas+inerzia su 360° con marker all'angolo corrente.

Il solver nel browser risolve in coordinate modali complesse per gli ordini 1–24 e il ripple rigido; il baseline verificato coincide con il modello Python: coppia media **2.5197 MNm**, ripple **4.815% p-p**, picco elastico **5.2701 MNm (ordine 3)**, modo 1 **28.2138 Hz**, incrocio ordine 24 **70.5346 rpm**. Il modulo è un riferimento X72-1.2 separato, non è accoppiato alla geometria didattica a 3 cilindri mostrata nel twin.
