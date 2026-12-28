# RandomChord

RandomChord és una aplicació web per practicar acords i improvisar amb acompanyament. T’escolta pel micròfon o rep les notes d’un teclat MIDI. Amb la **repetició espaiada**, et proposa més sovint els acords que et costen i espacia el repàs dels que ja domines.

**[Obre RandomChord](https://randomchord.ericg.cat/)** · [Execució en local](#execució-en-local) · [Com funciona](#com-funciona)

## Què vols practicar?

| Exercici | Què cal fer | Exemple amb Cmaj7 |
| --- | --- | --- |
| **Acords** | Toca els graus demanats en qualsevol ordre i octava. | Toca do, mi, sol i si. També pots començar pel si. |
| **Permutacions** | Segueix l’ordre indicat. La marimba et pot fer de guia. | Si veus **3 → 7 → 1 → 5**, toca mi, si, do i sol. |
| **Escales** | Improvisa amb l’escala suggerida mentre avança la roda, sense puntuació. | Explora l’escala de do major i prova d’acabar la frase en mi o en si. |

## El primer acord

RandomChord s’obre directament a **Practicar**. Prem **▶** per escoltar l’acompanyament. A **Normal**, la roda avança al tempo que hagis triat. Sense micròfon actiu ni entrada MIDI connectada, els acords i les permutacions queden fora de la puntuació i del repàs.

Per provar la detecció de notes amb **Cmaj7**, comença amb la reproducció aturada.

1. Tria **Acords**. La primera vegada que entris a **Acords** o **Permutacions**, veuràs una pista al costat del micròfon. Pots tancar-la tocant qualsevol altre punt de la pantalla.
2. Activa el micròfon o connecta un teclat MIDI. Amb el micròfon, posa’t auriculars perquè no capti l’acompanyament. L’aplicació t’ho recordarà la primera vegada que l’activis.
3. Obre **Seqüència**, deixa marcats només els graus **1, 3, 5 i 7** i selecciona **Fàcil** a **Canvi d’acord**. Si ja ets a **Progressions**, passa primer a **Aleatori** per veure aquest selector.
4. A **Ordre dels acords**, selecciona **Progressions**. A **Tipus**, tria **Progressió personalitzada** i escriu `Cmaj7`. A **En repetir**, tria **Següent per quartes**. Tanca **Seqüència** i prem **▶** a la barra inferior o la barra espaiadora. Amb el xifrat de jazz veuràs **CΔ7**. L’acord es mantindrà fins que l’hagis completat.

Toca **do, mi, sol** i un altre **do** més agut. Veuràs tres graus marcats en verd, perquè repetir el do en una altra octava només compta una vegada. Toca **si** per completar l’acord.

A **Fàcil**, RandomChord espera que completis l’acord. Si no hi ha cap entrada activa, un avís t’indica que cal activar el micròfon o connectar un teclat MIDI perquè la roda avanci automàticament.

## Controls de pràctica

El botó **?** obre la **Guia de pràctica**. Hi trobaràs un exemple amb **D-7** i **G7**. A **Instrument i entrada d’àudio** pots consultar quina afinació correspon al teu instrument, veure l’exemple **Sona / Llegeixes** i triar com vols que RandomChord detecti les notes. Si estàs tocant, l’acompanyament es posa en pausa mentre consultes la guia. Prem **▶** quan vulguis reprendre’l.

En els exercicis **Acords** i **Permutacions**, prem la icona del micròfon al costat de la nota detectada per activar o desactivar l’escolta. També pots connectar un teclat MIDI des de **Configuració → Escolta**.

A **Practicar**, el botó de l’esquerra de la franja crema mostra l’afinació del teu instrument en tots tres exercicis. Tria **C** per a piano, guitarra o veu, **B♭** per a trompeta en si bemoll, **E♭** per a saxo alt o **F** per a trompa. A **Configuració → Lectura** pots triar la clau, el xifrat i l’idioma.

Si passes de piano a trompeta en si bemoll, el **Cmaj7** que sona es llegeix com a **Dmaj7**. Al pentagrama veuràs **re, fa♯, la i do♯**. La progressió personalitzada també es llegeix i s’edita en l’afinació de l’instrument. El so, el tempo i els encerts es mantenen.

Els graus es mostren sense alteracions. Per exemple, si veus **Cm7♭5** i l’ordre **5 3 7 1**, toca sol♭, mi♭, si♭ i do. Si l’exercici demana la tretzena de **C7♭9** i ha de ser menor, el xifrat ho concreta amb **C7♭9(♭13)**. El grau **13** correspon aleshores a la♭.

Prem **Ajuda** o la tecla **H** per mostrar o amagar el pentagrama. Amb l’ajuda activada veuràs els encerts en verd. Sota el pentagrama, les notes de l’acord destaquen en negreta. L’ajuda comença desactivada i el navegador recorda la teva tria.

Prem l’**altaveu** de la barra inferior, a la dreta dels bpm, per ajustar el baix, el piano, la bateria, el clic i el volum general mentre toques. A **Permutacions** hi trobaràs també el control **Guia** per ajustar el volum de la marimba. A **Escales** hi trobaràs el del **Solista**. El control **Clic** regula el metrònom mentre sona la base. El compàs d’entrada se sent encara que el clic estigui a zero i respecta el volum general. El navegador desa la mescla. La icona indica el volum general, que és l’últim control i comença al 100 %. **Restablir** recupera els volums inicials i manté l’estil i el tempo. Pots escoltar l’acord amb la tecla **L**.

## Improvisa sobre un ii–V–I

Tria **Escales** i escriu `Dm7 G7 | Cmaj7` a la progressió personalitzada. Per repetir en do, selecciona **Tonalitat a l’atzar** i deixa marcada només **C**. Tria **Swing**, **120 bpm** i **4/4**. Dm7 i G7 duraran un segon cadascun. Cmaj7 ocuparà tot el segon compàs i durarà dos segons.

Prova de mantenir el **fa** quan passis de Dm7 a G7 i de baixar al **mi** quan arribis a Cmaj7. El fa és la tercera de Dm7 i la setena de G7. En baixar mig to, arribes a la tercera de Cmaj7.

Prem **H** per veure l’escala al pentagrama. Sobre G7 et pot sortir la mixolídia, la bebop descendent o la disminuïda semitò-to. La tria és aleatòria a cada volta. A la mixolídia i la bebop, les notes de l’acord apareixen en blanc i la resta, en lila. A la disminuïda, els colors indiquen el ritme.

A **Escales** pots improvisar lliurement, sense puntuació. El micròfon s’apaga i els controls del solista ocupen l’espai de la nota detectada i del micròfon. Quan tornes a **Acords** o **Permutacions**, el micròfon recupera l’estat anterior.

## Fes quatre compassos amb un solista

A **Escales**, activa l’interruptor **Solista** a la dreta de la franja crema. Prem el botó que mostra el músic i el so seleccionats, per exemple **Charlie Parker · Saxo alt**. Al menú, tria el fraseig a **Articulació** i el so a **Instrument**. La indicació **Torns de quatre compassos** et recorda quan us alterneu.

| Família | Articulació | Instrument en seleccionar-la | Què pots escoltar |
| --- | --- | --- | --- |
| Guitarra | Pat Metheny | Guitarra de jazz | Notes més separades abans dels salts i alguns lliscaments de guitarra. |
| Piano | Herbie Hancock | Piano de club | Notes molt lligades i recorreguts per graus conjunts. |
| Saxo | Charlie Parker | Saxo alt · Weresax | Entrades a contratemps, més notes per pulsació i terceres consecutives. |
| Trompeta | Chet Baker | Trompeta · VSCO 2 CE | Frases més llargues que les de Parker i més espai entre atacs. |
| | Lliure | Conserva l’instrument actual | El fraseig general de RandomChord. |

Després pots triar qualsevol altre instrument, inclòs un so del teu ordinador. Si tornes a seleccionar el músic, recuperaràs el seu instrument predeterminat. Quan apagues el solista, el botó amb el músic i el so queda gris i el menú es bloqueja. En tornar-lo a encendre recuperes la combinació que havies triat.

Per comparar el fraseig, prova **Charlie Parker** amb el **ii–V–I major** en 4/4 i swing a 165 bpm. Després tria **Chet Baker** i torna a seleccionar manualment el saxo alt Weresax. Així sents les dues articulacions amb el mateix timbre.

Amb **Herbie Hancock** i **Pat Metheny**, prova el mateix exercici amb **Piano de club** per a tots dos. Fixa’t en el silenci que queda entre dues notes, sobretot abans d’un salt. Per sentir també els lliscaments, torna a triar **Pat Metheny** amb la guitarra de jazz.

RandomChord improvisa melodies noves a partir de l’harmonia de l’exercici. Els perfils utilitzen estadístiques agregades de la [Weimar Jazz Database](https://jazzomat.hfm-weimar.de/download/download.html) del projecte Jazzomat, disponible sota [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Pots consultar el [mètode de càlcul](ANALISI.md#perfils-de-fraseig).

Cada família ofereix una veu de síntesi i els sons enregistrats següents.

| Família | Instruments enregistrats |
| --- | --- |
| Guitarra | Guitarra de jazz |
| Piano | Piano de club, Rhodes Mark I i piano de cua |
| Saxo | Saxo alt Weresax i saxo tenor |
| Trompeta | Trompeta VSCO 2 CE |

Prem **▶** per escoltar la combinació amb l’acompanyament. A les notes llargues dels vents, sentiràs com el músic recupera i deixa anar l’aire abans de tallar el so.

Si tries una veu enregistrada o carregues un instrument del teu ordinador, t’acompanyaran un contrabaix pizzicato, un piano acústic i una bateria enregistrats. La primera vegada, el compte d’entrada espera que es carreguin els sons. La base es manté durant el teu torn. El clic del metrònom és independent.

Prova el **ii–V–I major** en do, en 4/4 a 120 bpm.

1. Escolta els primers quatre compassos. El marcador i el xifrat de l’acord que sona són de color **lila**. Fixa’t en com el solista acaba la frase quan arriba al Cmaj7.
2. Quan el marcador passi a **groc** i aparegui **El teu torn 1/4**, improvisa durant quatre compassos amb les escales que apareixen a la pantalla.
3. Al novè compàs, el solista torna amb una frase nova. L’acompanyament continua durant tots dos torns.

El comptador segueix el marcador de la franja. Si comences a la segona casella, veuràs **2/4**. Dos acords en un mateix compàs comparteixen número. Un compàs amb 𝄎 també compta. En general, el torn canvia quan el marcador torna a la primera casella. Si l’última fila té dos compassos, el torn dura dos compassos.

A **Terceres majors amb dominants** el solista entra a la primera casella després del compte de negres. Si repeteixes per quartes, el primer torn dura tres compassos, `A♭maj7 B7 | Emaj7 G7 | Cmaj7`. Entres a la quarta casella amb `E♭m7 A♭7`, que resol en `D♭maj7`, el primer acord de la volta en fa. A partir d’aquí, tots els torns segueixen les caselles **4 → 1 → 2 → 3**. En aquest exercici no hi ha anacrusa.

A les altres progressions, de vegades el solista entra en **anacrusa** amb una o dues corxeres durant l’últim temps del compte d’entrada o del teu torn. El marcador canvia amb el primer temps del compàs.

Segons el tempo i l’estil, el solista intercala grups breus de semicorxeres. En un ii–V–I, quan la tònica ocupa dos compassos, pot tancar la frase al tercer o deixar l’última nota per al primer temps del quart. L’acompanyament continua mentre el solista deixa espai per a la teva entrada.

En canvi, si després de la resolució ve un altre canvi harmònic, el solista enllaça els dos acords. A la primera fila de la progressió personalitzada, `Em7 A7 | Dmaj7 | Dm7 G7 | Cmaj7`, escolta com la frase travessa el re major i continua cap al re menor abans de reposar en do.

El solista pot començar en qualsevol grau de l’escala. Escolta com entra a temps si comença amb una nota de l’acord i a contratemps si ho fa amb una nota de pas. En la **bebop**, els trams d’escala baixen i es poden enllaçar amb salts o arpegis. Sobre G7, prova de baixar **sol–fa♯–fa**, fer caure **sol** i **si** a les dues pulsacions següents i reprendre la baixada cap al **la**.

El solista combina graus conjunts amb **arpegis** de tres o quatre notes. Sobre Dm7, prova de respondre a una pujada com **fa–la–do–mi** amb **mi–do–la–fa**, i acaba baixant per graus conjunts fins al re. El mi és la novena de Dm7. Si canvia l’acord, escolta com s’adapta la novena a l’escala.

Prova d’identificar les **aproximacions cromàtiques** dins de les frases. Sobre Dm7, el solista pot tocar do♯ i mi per arribar a re a temps. Sobre G7 amb la bebop, pot envoltar el re amb mi♭ i do♯. Fixa’t en com continua la melodia després de la nota de destí.

### Toca amb un so del teu ordinador

A **Escales**, activa el solista i prem el botó amb el músic i el so. A **Instrument**, selecciona **Carrega un instrument** i prem **Tria un fitxer**. Tens dues opcions.

- **Banc SoundFont 2** (`.sf2`, PCM de 16 bits, fins a 128 MiB). Tria un instrument del banc. El lector reprodueix la primera capa compatible amb cada nota i intensitat. Els efectes i les envolupants del banc poden sonar diferents de com ho fan en un altre reproductor.
- **Una nota enregistrada** (fins a 15 segons i 8 MiB). Obre un WAV o un altre format que pugui descodificar el navegador. Confirma la **Nota original de la mostra**. Per exemple, si has enregistrat un la de 440 Hz, tria **A4 · MIDI 69**. RandomChord omet el silenci inicial, ajusta el nivell i transporta la mostra per tocar la resta de notes.

A **Registre del solista (so real)** pots corregir el registre suggerit a partir del nom del fitxer o de la veu. El saxo alt toca entre re♭3 i mi5, el tenor entre si♭2 i si♭4, la guitarra entre mi3 i re5, la trompeta entre la♭3 i mi5 i el piano entre do4 i si5. La tria no afecta l’afinació de l’instrument amb què practiques.

El fitxer s’obre al dispositiu i l’hauràs de tornar a seleccionar quan recarreguis la pàgina. Si utilitzes un connector VST o AU, pots exportar-ne una nota en WAV si la llicència de l’instrument ho permet.

### Prova la disminuïda semitò-to

Si sobre **C7** et surt la disminuïda semitò-to, prem **H**. Segueix les fletxes liles del pentagrama superior per pujar i les de l’inferior per baixar. Toca les notes **blanques a la pulsació** i les **liles al contratemps**.

| Sentit | Parelles | Ritme |
| --- | --- | --- |
| Ascendent | C → D♭, D♯ → E, F♯ → G, A → B♭ | Comença al contratemps i arriba a la pulsació següent. |
| Descendent | C → B♭, A → G, F♯ → E, D♯ → D♭ | Comença a la pulsació i arriba al contratemps. |

Tria **5/4** si vols practicar les quatre parelles ascendents dins d’un sol compàs. Deixa passar la primera corxera i entra amb el do al contratemps del primer temps. El si♭ cau al cinquè temps. El solista segueix les mateixes fletxes i ajusta el contratemps quan tries **Swing**.

Escolta també els salts entre parelles. Sobre **G7**, després de **sol–fa, mi–re**, el solista pot saltar al **si♭** agut i continuar baixant. També pot tocar **sol–fa, mi** i anticipar la pujada amb **do♯–re, mi–fa**. El do♯ cau a contratemps i el re arriba a la pulsació següent.

## Compàs i anticipació

Amb l’ajuda oberta, els noms de les notes de l’acord apareixen en negreta i els de la resta de l’escala, en lletra regular. Durant l’anticipació tots són liles. Quan sona l’acord, els noms en negreta passen a blanc.

A **Normal**, tria un compàs de **2/4** a **12/4** a la barra inferior. La pràctica comença amb un compàs d’entrada i el metrònom marca tota la roda. Pots ajustar el volum del clic al mesclador. Per ajustar el tempo, prem els **bpm** i mou el lliscador o utilitza els botons **−** i **+**.

Quan canvies d’estil, el tempo s’ajusta automàticament. Pots modificar-lo després i el navegador recordarà la teva tria.

| Acompanyament | Tempo en seleccionar-lo |
| --- | ---: |
| Balada | 70 bpm |
| Reggae i Senzill | 80 bpm |
| Bossa nova | 120 bpm |
| Swing | 140 bpm |

A **Seqüència**, la reproducció s’atura si canvies **Ordre dels acords**, **Tipus**, **Tonalitat** o **En repetir**, o si edites la progressió personalitzada. També s’atura si canvies el solista a la pantalla principal. Prem **▶** per començar amb la nova configuració.

El primer cop que obres RandomChord, tens seleccionats els graus **1, 3, 5, 7 i 9** i tots els tipus d’acord disponibles a **Seqüència**. **Acords** i **Permutacions** comparteixen aquesta tria. Si la canvies, el navegador la recorda.

El **Cicle de quartes** comença en do de concert i recorre **C, F, B♭, E♭, A♭, D♭, F♯, B, E, A, D i G**. Pots triar els tipus d’acord. El filtre **Fonamentals** només apareix a **Aleatori** i **Repetició espaiada**.

A **Aleatori** i a **Tonalitat a l’atzar**, les dotze opcions estan marcades per defecte. El navegador recorda la teva selecció i sempre en deixa almenys una de marcada. Els botons **Totes** i **Cap** només apareixen a **Repetició espaiada**.

A **Progressions**, els acords de la roda determinen els tipus d’acord i les fonamentals. Aquests dos selectors i **Canvi d’acord** s’amaguen. Es conserva el nivell que havies triat. A **Escales** el nivell sempre és **Normal**.

A **En repetir** tens dues opcions.

- Amb **Següent per quartes**, les progressions predefinides comencen en do de concert. Les personalitzades comencen tal com les has escrites. Cada volta puja una quarta.
- Amb **Tonalitat a l’atzar**, marca les tonalitats que vols practicar. La primera volta manté el to original si està marcat. Si l’has desmarcat, ja comença en un dels tons seleccionats. A cada repetició, tots els tons marcats tenen la mateixa probabilitat de sortir, inclòs el que acaba de sonar. Si en marques un de sol, es manté tota l’estona.

La progressió personalitzada inicial té vuit compassos. En un instrument en do es llegeix així.

```text
Em7 A7 |  Dmaj7 |  Dm7  G7 | Cmaj7 |
Cm7 F7 | B♭maj7 | Em7b5 A7 | Dmaj7
```

El primer ii–V–I de l’exemple resol en re. Amb **Següent per quartes**, el primer compàs passa d’Em7 A7 a Am7 D7 en la segona volta. Si marques només **F** a **Tonalitat a l’atzar**, la roda comença amb `Gm7 C7 | Fmaj7`. El text de l’editor conserva la versió original.

Per facilitar la lectura, RandomChord escriu les tonalitats de **Si♭, La♭, Re♭ i Mi♭ major** amb bemolls. El xifrat i el pentagrama segueixen la tonalitat de cada resolució. Per exemple, quan la roda arriba a Re♭ major, veuràs `E♭m7 A♭7 | D♭maj7`.

Cada casella de la franja representa un compàs. Quan hi ha més de quatre compassos, la lectura continua a l’esquerra d’una nova fila de quatre. Les caselles sobrants queden en blanc.

- El **ii–V–I major** i el **ii–V–i menor** duren quatre compassos. El signe 𝄎 del quart compàs allarga la tònica del tercer.
- **Terceres majors** baixa per terceres majors i sosté la tònica dos compassos. En do, toca `A♭maj7 | Emaj7 | Cmaj7 | %`.
- **Terceres majors amb dominants** acaba amb el ii–V del primer acord de la volta següent. Si la fila següent comença amb `Cmaj7`, el quart compàs és `Dm7 G7`. Si comença amb `Gmaj7`, és `Am7 D7`.
- El **Blues de jazz** té 12 compassos. En 4/4, els compassos 4, 11 i 12 tenen dos acords de dos temps cadascun.
- **Rhythm changes** té 32 compassos en forma AABA. Al pont, del compàs 17 al 24, cada dominant ocupa dos compassos.
- Si escrius `Cmaj7 A7 Dm7 G7` sense barres, cada acord ocupa un compàs.
- Amb barres, els acords entre dues barres comparteixen compàs. En **4/4**, els dos acords de `Dm7 G7` duren dos temps cadascun.
- Escriu `%` o enganxa 𝄎 per allargar l’últim acord. La franja mostra 𝄎 en tots dos casos. En 4/4, a `Dm7 G7 | % | Cmaj7`, G7 dura sis temps seguits. La guia toca una sola permutació i disposes dels sis temps per completar-la.
- Prova **5/4** a **3+2** i després a **2+3**. El canvi de Dm7 a G7 i el segon accent passen del quart temps al tercer. L’entrada, el metrònom i els cercles de pulsació segueixen l’agrupació.

Cada acord té com a mínim un temps. Si n’escrius més dels que hi caben, l’aplicació t’avisa i passa els sobrants al compàs següent.

Amb la pràctica aturada o en pausa, prem qualsevol acord de la franja per començar des d’allà. També pots triar el segon acord d’un compàs o el signe 𝄎. En aquest darrer cas, sonarà l’acord que s’hi manté a partir del punt triat. El xifrat gran és **lila blavós** durant l’anticipació. Quan sona l’acord, el xifrat pren el color del marcador. Durant el compte d’entrada i la reproducció, la selecció queda bloquejada.

En tots els modes, també amb **Repetició espaiada**, la franja manté els quatre compassos fixos. El marcador avança d’esquerra a dreta. Quan acaba el quart compàs es renoven les quatre caselles. Prova la progressió `Cmaj7 A7 Dm7 G7`. En un 4/4 amb dos temps d’anticipació, al tercer temps de Dm7 ja veuràs G7 i els graus nous en **lila**. La franja continuarà marcant Dm7 fins al primer temps de G7.

A **Permutacions**, l’interruptor **Guia** de la pantalla principal activa o silencia la marimba. Toca a corxeres, amb swing quan tries aquest estil. A **Normal** es barregen tots els graus disponibles i es mostren només els que caben. Per exemple, si un acord dura dos temps i has triat **1 3 5 7 9**, et pot sortir **1 5 3 9**. La guia i la puntuació segueixen aquests quatre graus. A **Fàcil** tens temps per tocar-los tots. Una barra sota el grau indica quina nota toca. Quan apareix la nova permutació, la barra s’amaga. Pots acabar la permutació anterior mentre sona l’acord. Els encerts compten per a aquell acord.

A **Configuració → Pràctica → Anticipació del següent acord** pots triar un temps, dos temps (per defecte) o tot el compàs. També s’anticipen el pentagrama, si l’has activat, i el nom de l’escala a **Escales**. Quan tries un o dos temps d’anticipació, el primer temps de cada acord queda reservat per veure el xifrat que sona. A **Fàcil** o amb l’anticipació desactivada, el xifrat gran sempre correspon a l’acord que sona.

## Repàs i progrés

En els modes **Acords** i **Permutacions**, tria **Repetició espaiada** per combinar acords nous amb els que tens pendents. Si superes un acord sense ajuda, trigarà més a tornar a sortir. Si necessites ajuda, es mantindrà a la mateixa caixa de repàs.

A **Progrés**, el gràfic **Activitat** mostra els minuts de pràctica dels últims set dies. El temps, la ratxa de dies seguits i el percentatge d’encerts setmanal inclouen tant **Acords** com **Permutacions**.

Tria un dels dos modes per consultar el repàs d’avui, les caixes de Leitner i el mapa de domini. **Més estudiats** mostra les cinc combinacions de fonamental i tipus d’acord amb més intents registrats en aquest mode. Toca un acord de la llista o del mapa per consultar els encerts de cada grau, el proper repàs i les últimes puntuacions. Des d’allà el pots tornar a practicar.

El navegador desa els resultats al dispositiu. Per continuar en un altre navegador o dispositiu, exporta el progrés des de **Configuració → Dades** i importa la còpia al nou dispositiu.

## Compatibilitat amb navegadors

Pots practicar amb l’acompanyament sense activar cap entrada. Per fer servir el micròfon o connectar un teclat MIDI, obre RandomChord per HTTPS o a `localhost` i concedeix el permís corresponent.

| Navegadors actuals | Web Audio i accés al micròfon | Web MIDI natiu |
| --- | --- | --- |
| Chrome i Edge d’escriptori, Chrome per a Android | Sí | Sí |
| Firefox d’escriptori | Sí | Sí, segons la configuració i els permisos |
| Firefox per a Android, Safari per a macOS i iOS | Sí | No |

La taula indica quines tecnologies ofereix cada navegador segons les dades de [Web Audio](https://caniuse.com/audio-api), [micròfon](https://caniuse.com/stream) i [Web MIDI](https://caniuse.com/midi). El resultat també depèn del dispositiu. Si el navegador no ofereix MIDI, RandomChord desactiva el botó de connexió.

Si actives el micròfon i la barra de nivell no es mou, comprova els permisos del navegador i del sistema. A **Configuració → Escolta** pots triar l’entrada d’àudio. Si fas servir auriculars amb micròfon, prova també el micròfon integrat.

Si la barra es mou però no apareixen notes, atura l’acompanyament, obre **Configuració → Escolta** i mantén una nota mentre mires la lectura del micròfon.

- **Senyal per sota del llindar**. Puja la sensibilitat o prem **Calibra el soroll** i fes silenci durant dos segons.
- **Senyal sense una nota clara**. Prova una sola nota sostinguda, sense altres sons ni cancel·lació d’eco.
- **Soroll fort sense cap nota clara**. El micròfon es torna taronja i l’avaluació per micròfon queda en pausa. RandomChord demana al navegador que redueixi el soroll només per a aquesta connexió. Quan el senyal es recupera, el micròfon torna a ser verd. Si l’avís persisteix, prova una altra entrada.
- **Nota detectada**. Comprova que la freqüència es mantingui estable. Si no es registra l’encert, revisa el temps mínim de nota i, a Permutacions, l’ordre dels graus.

Si sents cops mentre sona l’acompanyament, abaixa **Clic** a zero al mesclador. El compàs d’entrada se seguirà sentint. Si els cops continuen durant la roda, compara el resultat amb el micròfon apagat i encès, preferiblement amb auriculars amb cable.

Si sents interferències, obre **Configuració → Escolta → Diagnòstic d’àudio** abans de recarregar la pàgina. Fixa’t en quins comptadors pugen quan sents el soroll.

- **Atacs amb retard** indica quants sons ha preparat tard l’aplicació i quants ha descartat per evitar que sonin de cop. **Retard màxim** mostra el retard més llarg en mil·lisegons.
- **Talls de sortida** indica quantes vegades el navegador s’ha quedat sense àudio a punt per reproduir. Si apareix **Sense dades del navegador**, aquesta mesura no està disponible.

Pots consultar aquestes dades amb el micròfon apagat. Si les interferències persisteixen, anota els valors i prem **Reinicia l’àudio** al mateix apartat. Es posa la pràctica en pausa, s’apaga el micròfon i es reinicien els comptadors. Prem **▶** per reprendre la progressió des de l’acord on eres. Si vols que es tornin a avaluar les notes, activa el micròfon o fes servir el MIDI.

## Execució en local

Descarrega el projecte i executa aquesta ordre des de l’arrel del repositori amb Python 3.

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Obre [localhost:8765](http://localhost:8765/) al navegador. Prem **Ctrl+C** al terminal per aturar el servidor.

## Com funciona

RandomChord està escrit en HTML, CSS i JavaScript. S’executa al navegador sense cap pas de compilació. L’àudio del micròfon es processa al dispositiu i l’aplicació no en desa gravacions.

| Component | Funció |
| --- | --- |
| [Entrada de notes](js/pitch.js) | Estima l’altura d’una nota amb l’algorisme YIN o llegeix les notes MIDI. |
| [Teoria musical](js/theory.js) | Interpreta el xifrat i calcula les notes dels acords, les tensions i les escales. |
| [Pràctica](js/app.js) | Prepara la roda, compara les notes tocades amb els graus esperats i actualitza la puntuació. |
| [Acompanyament](js/audio.js) | Programa les pulsacions i reprodueix la base de síntesi o enregistrada amb Web Audio. |
| [Solista](js/solo.js) | Genera frases de quatre compassos segons l’harmonia, l’escala, la mètrica i l’estil. |
| [Mostres](js/samples.js) i [lector SoundFont 2](js/soundfont.js) | Carreguen els bancs del solista i de la base o el fitxer que obres al dispositiu. |
| [Desplegables](js/pickers.js) | Permeten triar l’exercici, l’afinació, el compàs, l’agrupació, l’acompanyament, l’articulació i l’instrument del solista amb el ratolí, el teclat o la pantalla tàctil. |
| [Notació](js/notation.js) | Dibuixa el pentagrama en SVG. |
| [Recursos visuals](assets/) | Inclou les imatges de la trompeta i les tipografies locals Noto Sans i Noto Music. |
| [Repetició espaiada](js/srs.js) | Programa els repassos amb cinc caixes de Leitner i desa el progrés a `localStorage`. |

### Proves

Amb Node.js pots executar les proves de [pràctica](tests/practice.test.cjs), [detecció de notes](tests/pitch.test.cjs), [programació de l’àudio](tests/audio.test.cjs), [fraseig del solista](tests/solo.test.cjs), [transposició](tests/theory.test.cjs) i [bancs de so](tests/soundfont.test.cjs) sense instal·lar paquets.

```bash
node --test tests/*.test.cjs
```

Les proves simulen el navegador, el rellotge i els dispositius d’àudio. Per comprovar els permisos i la resposta del teu instrument, prova [l’exercici amb Cmaj7](#el-primer-acord) al navegador.

## Origen del projecte

RandomChord és una aplicació d’**Eric G.** que va néixer com a [projecte universitari](https://github.com/eric98/RandomChord) el 2024. El treball amb progressions també s’inspira en [JazzDojo](https://github.com/dudutorne/jazzdojo), d’Edu Torné.

A [ANALISI.md](ANALISI.md) hi trobaràs l’evolució del prototip, els criteris musicals i el funcionament del repàs.

## Llicències

Copyright © 2026 Eric G.

El codi, les proves i la documentació pròpia de RandomChord es distribueixen sota la [GNU General Public License, versió 3](LICENSE) (`GPL-3.0-only`). Pots utilitzar el programa, estudiar-lo, modificar-lo i redistribuir-lo, també amb finalitats comercials.

Si distribueixes una versió modificada, conserva els avisos d’autoria i de llicència, indica els canvis i la data, i ofereix als destinataris el codi font corresponent sota la mateixa llicència. RandomChord es distribueix sense garantia.

El banc del piano elèctric adapta [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d), de Jeffrey Learman, sota [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Els altres bancs, de VCSL, VSCO 2 Community Edition, FreePats, Karoryfer i Virtuosity Drums, es distribueixen sota [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Les tipografies Noto Sans i Noto Music mantenen la [SIL Open Font License 1.1](assets/OFL.txt). Les dues imatges de la trompeta i la previsualització per compartir queden fora d’aquestes llicències. Consulta els [crèdits i avisos](THIRD_PARTY_NOTICES.md) per conèixer la procedència dels recursos.
