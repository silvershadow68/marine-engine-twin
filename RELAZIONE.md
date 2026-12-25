# Maxwell_Marine_Engine_3D — relazione tecnica breve

Digital twin didattico, autonomo e offline, in un unico file HTML (Three.js r160 + WebGL, geometrie procedurali).

## 1. Proporzioni e geometria

Scale 1:1 in metri, cilindri in linea a x = -2.4, 0, +2.4 m, quote principali:

| Parametro | Valore |
|---|---:|
| Alesaggio / corsa | 0.90 m / 1.60 m |
| Raggio di manovella r | 0.80 m |
| Lunghezza biella L | 2.10 m |
| Asta stantuffo | 2.25 m |
| Altezza pistone | 0.62 m |
| Quota asse albero | 1.30 m |
| Testa a croce TDC / BDC | 4.20 m / 2.60 m |
| Cielo pistone TDC / BDC | 7.07 m / 5.47 m |
| Fondo testata | 7.17 m |
| Fascia luci di lavaggio | 5.55–5.85 m |

Sfasamento manovelle: 0°, 120°, 240°. Ordine di TDC osservato: C1 a 0°, C3 a 120°, C2 a 240° (ordine 1-3-2).

## 2. Cinematica biella–manovella

Per il cilindro i, con α_i = θ + φ_i (θ angolo globale, φ_i sfasamento):

\[
z_c = r\sin\alpha_i,\qquad y_c = y_{axis} + r\cos\alpha_i
\]

\[
y_{cross} = y_c + \sqrt{L^2 - z_c^2}
\]

La biella è costruita fra i punti A=(0,y_c,z_c) e B=(0,y_cross,0), con base ortonormale e quaternione; la distanza |B−A| è quindi esattamente L per costruzione. L'asta dello stantuffo e il pistone restano sull'asse verticale del cilindro.

Velocità del pistone (derivata esatta, visualizzata in m/s):

\[
\frac{dy_{cross}}{d\alpha} = -r\sin\alpha - \frac{r^2\sin\alpha\cos\alpha}{\sqrt{L^2-r^2\sin^2\alpha}}
\]

\[
v_{piston} = -\frac{dy_{cross}}{d\alpha}\,\omega,\qquad \omega = \frac{2\pi\,rpm}{60}
\]

## 3. Sincronizzazione del ciclo

- Valvola di scarico centrale: apertura 100°, piena 115°, permanenza fino a 230°, chiusura 245°; corsa massima 0.12 m, profilo lineare a tratti.
- Luci di lavaggio: apertura calcolata dal cielo del pistone rispetto alla fascia 5.55–5.85 m: `clamp((5.85 - pistonTop)/0.30, 0, 1)`; a BDC (180°) il pistone scopre completamente le luci.
- Fasi visualizzate: combustione (0–21° e 348–360°), espansione (21–100°), scarico (100–245°), lavaggio quando le luci sono aperte, compressione (245–348°).

## 4. Semplificazioni termodinamiche dichiarate

Modello qualitativo, non calibrato su un ciclo reale: gas ideale; combustione istantanea a volume costante; espansione politropica; pareti adiabatiche; lavaggio con aria a 2 bar; nessuna cinetica chimica, nessuno scambio di calore, nessun blow-down; curva p–V indicativa (picco qualitativo ≈150 bar). Le particelle e i colori sono illustrativi, non un campo di flusso risolto.

## 5. Validazione eseguita in browser

- Cinematica su 361 campioni (1° per un'intera rotazione): errore massimo lunghezza biella = 8.88e-16 m; disallineamento verticale = 0; errore di corsa = 0; minima luce radiale tra parti mobili = 0.004 m (fascia elastica pistone/camicia).
- TDC osservati [0°, 240°, 120°] → sfasamento [0°, 120°, 240°].
- Nessun errore JavaScript (console.error, error, unhandledrejection).
- Pulsanti reali, slider rpm 0–100, slow motion, avanzamento manuale, orbita (drag), zoom (rotella), traslazione (tasto destro/Shift+drag), selezione raycast e modalità vista testati in browser.
- Pannello misura 865 px su 865 px a 1440×900; diagramma p–V interamente visibile.
- Modulo dinamica X72-1.2: tab reale, slider 63–89 rpm, selettori volano/rigidezza, grafico coppia 360° con marker, readout sincronizzati; nessun errore JavaScript; baseline browser uguale al modello Python (coppia media 2.5197 MNm, ripple p-p 4.815%, picco elastico 5.2701 MNm ordine 3, modo 1 28.2138 Hz, incrocio ordine 24 a 70.5346 rpm).
- QA visiva con almeno quattro angolazioni/viste: completa, sezione longitudinale, esplosa, orbitata; ispezionate anche trasparente e isolamento cilindro.

## 6. Compenetrazioni corrette e limite del controllo

Sono state corrette in particolare: anelli del pistone, bronzine di banco/biella, anello di biella lato testa a croce, boccola della testa a croce, collare di supporto, premistoppa, albero lato volano e flange dei collettori. Restano passaggi coaxiali intenzionali (asta attraverso premistoppa, valvola/testata, iniettori nella testata), non modellati come fori separati. Non è stato eseguito un test di intersezione triangolo-triangolo: il controllo è analitico sulle luci principali e visivo.

## 7. Modulo dinamica X72-1.2 integrato

Il pannello sinistro ha due schede: **Ciclo** (lettura del ciclo due tempi) e **Dinamica X72-1.2**. La scheda dinamica è un modulo di riferimento separato: i dati sono quelli del WinGD X72-1.2 (6 cilindri, 89 rpm, MIP 21 bar), non la dinamica del motore didattico a 3 cilindri visualizzato.

- Dataset compatto `dynamics/x72_dynamics_ui.json` (20 KB) generato da `dynamics/x72_dynamics.py` e incorporato in fase di build nel file HTML; nessun calcolo Python nel browser.
- Controlli: regime 63–89 rpm, volano light/medium/heavy, fattore di rigidezza 0.3/0.5/0.75/1.0; 12 catene precalcolate.
- Readout: coppia media, ripple rigido picco–picco, picco elastico e ordine, modo 1 e incrocio ordine 24; grafico della coppia gas+inerzia su 360° con marker all'angolo corrente.
- Baseline browser verificata: 2.5197 MNm, 4.815% p-p, 5.2701 MNm (ordine 3), 28.2138 Hz, incrocio 70.5346 rpm. Incertezza dichiarata: `J`, `k`, `ζ` sono stime; modello solo motore, free-free, senza elica/governatore e non è un TVC WinGD.

## 8. Dashboard UI e report

- **Dashboard offline** `X72_1_2_Dashboard.html` (102 KB, generata da `build_dashboard.py`): layout a **sidebar sinistra persistente + contenuto selezionato a destra** con sette voci sempre visibili (Panoramica, Sweep di esercizio, Risposta armonica, Modi elastici, Sensibilità, Validazione, Provenienza). Panoramica raccoglie sei indicatori chiave, stato e perimetro; Sweep 63–89 rpm con volano/k; risposta armonica ordini 1–24 in scala log con toggle coppia netta; modi M1–M6 a 7 nodi; heatmap 3×4 cliccabile; validazione; provenienza e fonti. Dataset incorporato (nessun server esterno, nessuna rete); solver modale in JS.
- **QA browser dashboard** (Chromium headless, 1440×900 e 390×844): sidebar sticky con sette voci e una sola vista visibile alla volta; click su ogni voce aggiorna pannello e titolo; nessun errore JavaScript; nessun overflow mobile (docW 375/390); baseline = Python (2,5197 MNm; 4,815% p-p; 5,2701 MNm ord. 3; 28,2138 Hz; 70,5346 rpm); slider 63 rpm → ripple 9,8268% e picco 3,9558 MNm; light/k 0,3 → modo 1 18,7435 Hz, ripple 11,6384%, picco 4,0170 MNm; click coppia netta/M3/cella heatmap applicano la catena; reset a medium/k 1 restituisce il baseline.
- **Report** `REPORT_X72_1_2.md` → `X72_1_2_Report.html` (22 KB) → `X72_1_2_Report.pdf` (13 pagine, 1,6 MB, Chromium `printToPDF`); contiene sintesi, provenienza, modello, validazione, risultati, Campbell/sensibilità, integrazione twin, dashboard, limiti, riproducibilità e fonti. Le immagini del report caricano correttamente; QA browser senza errori.
- **Limite**: la dashboard e il report non sono un TVC WinGD; `J`, `k`, `ζ` restano stime dichiarate e il modello è free-free del solo motore.

## 9. Limiti residui

- p–V qualitativa e pressione non calibrata; la scheda dinamica X72-1.2 è un modello di riferimento separato e non la dinamica del 3 cilindri visualizzato; `J`, `k`, `ζ` restano stime, senza elica/governatore/TVC.
- Il rotore del turbo è animato in modo illustrativo (proporzionale a θ), non accoppiato fisicamente.
- Sezione e trasparenza sono strumenti didattici: il clip taglia rigidamente z>0; la finestra di osservazione è un artificio.
- La selezione restituisce il primo componente visibile colpito dal raggio; componenti coperti possono richiedere rotazione/isolamento.
- Testi minuti nel diagramma e nella nota termodinamica; la scheda inferiore sinistra copre parte del basamento nella vista completa.
- Modello stilizzato, non un disegno costruttivo quotabile.
