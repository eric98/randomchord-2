# RandomChord · Crèdits i avisos de llicència

Copyright © 2026 Eric G.

El [codi de RandomChord](https://github.com/eric98/randomchord-2), les proves i la documentació pròpia es distribueixen sota la [GNU General Public License, versió 3](LICENSE) (`GPL-3.0-only`), sense garantia. Els recursos següents tenen un tractament específic.

## Tipografies

Les fonts s’allotgen amb l’aplicació. Són subconjunts en format WOFF2 dels tipus de lletra del projecte Noto.

| Fitxer | Font original | Versió |
| --- | --- | --- |
| `assets/NotoSans-Black.woff2` | [Noto Sans Black](https://github.com/notofonts/latin-greek-cyrillic) | 2.015 |
| `assets/NotoSans-CondensedBlack.woff2` | [Noto Sans Condensed Black](https://github.com/notofonts/latin-greek-cyrillic) | 2.015 |
| `assets/NotoMusic-Regular.woff2` | [Noto Music Regular](https://github.com/notofonts/music) | 2.004 |

Copyright 2022 The Noto Project Authors. Les tres fonts es distribueixen sota la [SIL Open Font License 1.1](assets/OFL.txt). Si redistribueixes les fonts, conserva els avisos d’autoria i la llicència que les acompanyen.

## Estadístiques de fraseig

Els perfils de Charlie Parker, Chet Baker, Pat Metheny i Herbie Hancock utilitzen estadístiques agregades obtingudes de la [Weimar Jazz Database](https://jazzomat.hfm-weimar.de/download/download.html), de The Jazzomat Research Project. La base està disponible sota l’[Open Database License 1.0 (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

RandomChord genera frases originals amb regles pròpies i els bancs de so següents. El projecte no distribueix la base de dades, les transcripcions ni enregistraments dels intèrprets. El [mètode de càlcul](ANALISI.md#perfils-de-fraseig) descriu la mostra i l’adaptació a cada tempo.

## Mostres del solista i de l’acompanyament

Els bancs SoundFont són fitxers d’àudio independents del codi. Els bancs de la taula, la bateria i les seves adaptacions es distribueixen sota [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). El piano elèctric jRhodes3d es distribueix per separat sota CC BY 4.0, amb els crèdits que figuren més avall.

| Banc | Enregistrament i procedència | Selecció |
| --- | --- | --- |
| `assets/solo/alto.sf2` | [Weresax, Karoryfer Samples](https://github.com/sfzinstruments/karoryfer.weresax/tree/a4d756b21d2a573aca0d840cce7e71ba5effd4c6/Samples/alto). © 2015, 2018 Karoryfer Lecolds. [CC0 1.0](https://github.com/sfzinstruments/karoryfer.weresax/blob/a4d756b21d2a573aca0d840cce7e71ba5effd4c6/LICENSE). | Saxo alt, micròfon de condensador, 17 notes per intensitat (piano i forte), de re♭3 a la♭5 en so real. |
| `assets/solo/sax.sf2` | [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/7f9e4b50cf48d03092cbcb8091c77bc67cd81409/Aerophones/Reed%20Aerophones/Tenor%20Saxophone/Non-Vibrato), Versilian Studios | Saxo tenor sense vibrato, micròfon principal, 17 notes des de si♭2 en dues intensitats (capes 2 i 3). |
| `assets/solo/piano.sf2` | [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/7f9e4b50cf48d03092cbcb8091c77bc67cd81409/Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B/NoSus), Versilian Studios | Piano de cua Steinway B sense pedal, micròfon proper, capes 3 i 4. |
| `assets/solo/trumpet.sf2` | [Versilian Studios Chamber Orchestra 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/52ceb8232052f43e60090dbdccc6eff7d0252ac2/Brass/Trumpet/sus), Sam Gossner i Simon Dalzell. Edició de les mostres d’Elan Hickler (Soundemote). | Trompeta amb so sostingut, capes 1 i 3. S’ha suavitzat la variació de nivell dels bucles, sobretot al registre greu. |
| `assets/solo/jazz-guitar.sf2` | [FreePats, Electric Guitar FSBS Jazz](https://github.com/freepats/electric-guitar-FSBS-jazz/releases/tag/2026-08-07), versió del 7 d’agost de 2026 | Set notes d’una Fender amb amplificació de jazz, pastilla del pont. Sis atacs suaus i una presa de sol4 amb menys aguts. Filtratge de pas baix a 1.550 Hz. |
| `assets/solo/club.sf2` | [VCSL, Steinway B](https://github.com/sgossner/VCSL/tree/7f9e4b50cf48d03092cbcb8091c77bc67cd81409/Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B/NoSus), Versilian Studios | Piano sense pedal, micròfon proper, capes 2 i 3. Nou notes per capa de do3 a sol♯5, amb filtratge de pas baix a 2.700 Hz. Compartit entre l’acompanyament i el solista. |
| `assets/backing/bass.sf2` | [Meatbass v1.001](https://github.com/sfzinstruments/karoryfer.meatbass/tree/v1.001/Samples/pizz), Karoryfer Samples. Interpretació i mapatge de Drogomir Smolken, enregistrament de Ludwik Zamenhof. [Llicència](https://github.com/sfzinstruments/karoryfer.meatbass/blob/v1.001/LICENSE). | Contrabaix Otto Rubner de 1958 en pizzicato. Onze notes per capa, de do1 a sol♭3, capes 2 i 3, primera presa. |

S’han ajustat l’atac, la durada, l’afinació i els nivells de les notes i s’han convertit a PCM mono de 16 bits a 32 kHz. Els vents, el contrabaix i el piano de club tenen bucles amb fosa creuada per sostenir les notes llargues.

### Bateria acústica de jazz

`assets/backing/drums.sf2` combina cops aïllats de dues col·leccions publicades sota [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- [Virtuosity Drums](https://versilian-studios.com/virtuosity-drums/), de Versilian Studios i Karoryfer Samples, amb Austin McMahon a la bateria. Bombo, caixa, cop al cèrcol, xarles, plat de ritme i agitador. [Mostres](https://github.com/sfzinstruments/virtuosity_drums/tree/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/Samples) i [llicència](https://github.com/sfzinstruments/virtuosity_drums/blob/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/LICENSE).
- [Swirly Drums](https://shop.karoryfer.com/pages/free-swirly-drums), de Karoryfer Samples. Cops i fregaments d’escombretes a la caixa. [Mostres](https://github.com/sfzinstruments/karoryfer.swirly-drums/tree/c40dafe0011cb2e54c0c220ff0fa308a11fc60f5/Samples) i [llicència](https://github.com/sfzinstruments/karoryfer.swirly-drums/blob/c40dafe0011cb2e54c0c220ff0fa308a11fc60f5/license).

Adaptació per a RandomChord amb retall, filtratge, ajust de nivells, combinació de cops i fregaments d’escombretes i conversió a SoundFont mono de 32 kHz i 16 bits. Set sons amb dues, tres o quatre capes de velocitat, sense bucles.

### Piano elèctric jRhodes3d · CC BY 4.0

`assets/solo/rhodes.sf2` és una adaptació de [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d), de Jeffrey Learman, distribuïda sota [Creative Commons Reconeixement 4.0 Internacional](https://creativecommons.org/licenses/by/4.0/). La [llicència de la revisió utilitzada](https://github.com/sfzinstruments/jlearman.jRhodes3d/blob/4508215a0ec6613a2af19d6f4dc7b329e0e7bba0/LICENSE) regula expressament la redistribució de les mostres en aplicacions i instruments virtuals.

Del [banc mono](https://github.com/sfzinstruments/jlearman.jRhodes3d/tree/4508215a0ec6613a2af19d6f4dc7b329e0e7bba0/jRhodes3d-mono) s’han seleccionat dotze mostres del Rhodes Mark I Stage 73 de 1977, notes MIDI 59, 62, 65, 71, 76 i 81 a les intensitats 2 i 4. RandomChord n’ha ajustat l’atac, l’afinació i el nivell, ha filtrat els aguts, ha escurçat i fos les cues i ha convertit les mostres a SoundFont mono de 32 kHz i 16 bits.

Si redistribueixes aquest banc, conserva l’atribució a Jeffrey Learman, els enllaços a l’original i a la llicència i la indicació dels canvis. Els fitxers que obre l’usuari al dispositiu queden fora de la distribució.

## Imatges de RandomChord

- `assets/trompeta.webp` i `assets/pistons.webp` són retalls de dues propostes visuals generades amb IA per al redisseny de RandomChord el desembre de 2026. Es van retallar i convertir a WebP per adaptar-les a les pantalles de pràctica.
- `randomchord.png` és una exportació del disseny vectorial creat per a la previsualització de RandomChord quan es comparteix l’enllaç.

Aquestes tres imatges queden fora de l’abast de la GPLv3 del codi i de l’OFL de les fonts. Aquest document no atorga cap llicència addicional sobre les imatges.

## Origen i referents

RandomChord reprèn la proposta pedagògica del [prototip universitari d’Eric G.](https://github.com/eric98/RandomChord) de 2024. [JazzDojo](https://github.com/dudutorne/jazzdojo), d’Edu Torné, ha inspirat el treball amb progressions. L’aplicació funciona sense instal·lar ni carregar cap dels dos projectes.

La detecció de l’altura es basa en l’algorisme YIN, d’Alain de Cheveigné i Hideki Kawahara. Web Audio programa el solista i l’acompanyament a partir de síntesi o de mostres individuals.
