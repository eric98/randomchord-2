# Anàlisi de RandomChord

## Del prototip a l’aplicació

El [prototip universitari de RandomChord](https://github.com/eric98/RandomChord) proposava una roda d’acords de setena. L’intèrpret veia l’acord anterior, l’actual i el següent, i podia practicar amb metrònom i acompanyament. El micròfon permetia comprovar si havia tocat la fonamental, la tercera, la cinquena i la setena. Els acords es podien ordenar a l’atzar, per quintes o amb caixes de Leitner.

L’aplicació conserva el nom **RandomChord** i adapta el repàs als encerts i a les dificultats de cada músic. Ara es pot treballar amb una selecció de graus, preparar l’acord següent mentre sona l’actual i reprendre el repàs un altre dia.

## Què va motivar els canvis

| Observació del prototip | Decisió a l’aplicació |
| --- | --- |
| Quan es repetia un acord, el màxim de punts creixia sense acumular tots els encerts. | El percentatge d’encerts es calcula dividint el nombre total de notes encertades pel de notes demanades. |
| Quan una fitxa canviava de caixa, també podia canviar l’acord anunciat. | La franja de progressió i l’anticipació llegeixen els acords de la mateixa cua que l’acompanyament. |
| L’última caixa era inabastable. Les fitxes es perdien en recarregar la pàgina. | El navegador desa la caixa de cada fitxa i la data del proper repàs. |
| Un únic nom per semitò produïa grafies com la♭ en lloc de sol♯ en mi major. | La fonamental i el grau determinen la lletra. La distància en semitons determina l’alteració. |
| El metrònom depenia d’un temporitzador de la interfície i algunes notes es tallaven. | Web Audio programa els sons amb antelació. La interfície segueix el rellotge de l’àudio. |
| El prototip demanava accés al micròfon en carregar la pàgina i costava entendre els missatges d’error. | L’intèrpret tria entre micròfon i teclat MIDI. Pot calibrar el soroll de fons i ajustar la sensibilitat i la durada mínima de les notes. |
| L’acompanyament o una nota sostinguda podien generar encerts involuntaris. | El detector identifica l’inici de cada nota. El calibratge amb acompanyament i els auriculars redueixen les deteccions falses. |

## Què practica el músic

RandomChord ofereix tres maneres de practicar sobre una roda d’acords. L’aplicació [JazzDojo](https://github.com/dudutorne/jazzdojo), d’Edu Torné, ha estat una font d’inspiració per al treball amb progressions.

| Mode | Què fa l’intèrpret | Què avalua l’aplicació |
| --- | --- | --- |
| Notes de l’acord | Toca els graus demanats en qualsevol ordre i octava. | Cada grau encertat compta una vegada. |
| Permutacions | Toca els graus en l’ordre indicat. Pot seguir la marimba, que toca a corxeres, i el cursor. | Compta l’ordre dels graus dins de l’acord. El ritme de la marimba és orientatiu. |
| Escales per acords | Improvisa amb l’escala suggerida mentre sona l’acompanyament. | La improvisació és lliure i queda fora de la puntuació, l’historial i el repàs. |

### Lectura i ajuda

A **Notes de l’acord**, si es demanen els graus 1, 3, 5 i 7 de Cmaj7, tocar do, mi, sol i un altre do dona tres encerts de quatre. Falta el si. Tant en aquest mode com a **Permutacions**, els graus apareixen sense alteracions al costat del xifrat gran o a sota, segons l’orientació de la pantalla. El xifrat indica les tensions alterades demanades. Els encerts es marquen en verd i els percentatges i les caixes es consulten a **Progrés**.

L’ajuda comença desactivada. El botó **Ajuda** i la tecla **H** permeten mostrar o amagar el pentagrama. El navegador recorda la tria. Amb l’ajuda activada es veuen l’acord complet, els encerts i una escala suggerida.

A **Escales per acords**, el nom de l’escala ocupa el lloc dels graus. L’aplicació tria l’escala quan prepara l’acord i la conserva des de l’anticipació fins que sona. Amb l’ajuda activada, el pentagrama mostra en blanc les notes de l’acord i en lila la resta de l’escala, excepte en la disminuïda semitò-to, que té un pentagrama per sentit i fa servir el color per marcar el ritme. Els noms de les notes de l’acord apareixen en negreta, fins i tot quan tots els noms es mostren en lila durant l’anticipació. La bebop es llegeix en sentit descendent des de l’octava superior. Les altres escales comencen a la fonamental i pugen.

En aquest mode, l’acompanyament canvia d’acord al ritme marcat. Es pot triar **Progressions**, **Cicle de quartes** o **Aleatori**. El nivell és **Normal**. Les opcions **Fàcil** i **Repetició espaiada** queden bloquejades. En entrar-hi, el micròfon s’apaga i s’amaga la franja d’escolta. En sortir-ne, es recupera l’estat anterior del micròfon.

### Durada i acompanyament

- A **Normal**, el tempo marca la durada de cada pulsació. A 120 bpm, quatre temps duren dos segons.
- La barra inferior permet triar el compàs, de 2/4 a 12/4, i l’agrupació dels temps. El compàs d’entrada segueix els mateixos accents. En canviar el tempo, el so i els indicadors visuals s’ajusten a l’instant sense reiniciar la pulsació.
- A **Progressió personalitzada**, cada barra vertical separa dos compassos. En 4/4, a `Dm7 G7 | Cmaj7` les durades són 2, 2 i 4 temps. Sense barres, cada acord ocupa un compàs. El signe `%` allarga l’últim acord amb les seves tensions. El marcador avança fins a la casella del `%` i la pulsació segueix el compàs. Es mantenen l’harmonia i l’escala fins al canvi real d’acord. L’intent es manté mentre segueix el torn del músic. La franja mostra quatre compassos per pàgina i reserva les caselles buides del final.
- Si el nombre d’acords coincideix amb el de grups del compàs, cada acord ocupa un grup. En els altres casos, els temps es reparteixen tan uniformement com és possible i els primers acords reben els temps sobrants. Si hi ha més acords que temps, els que sobren passen al compàs següent.
- Cada canvi d’acord inicia una permutació i una avaluació noves als modes amb puntuació. La bateria, el metrònom i els cercles mantenen la posició dins del compàs. A **Permutacions**, primer es barregen tots els graus seleccionats disponibles. Després, a **Normal**, la guia, la pantalla i l’avaluació es limiten a dues notes per temps disponible. Es conserva l’ordre complet per si s’allarga l’acord o es passa a **Fàcil**.
- A **Configuració → Pràctica**, l’anticipació avança el xifrat gran, els graus o el nom de l’escala i el pentagrama un o dos temps abans del canvi, o des del primer temps del compàs. Es pot desactivar. Quan es tria un o dos temps, l’anticipació respecta el primer temps de l’acord que sona. La franja superior marca l’acord que sona en groc durant el torn del músic i en lila durant el del solista. Quan el xifrat i els graus anticipats apareixen en lila, la barra de la guia desapareix encara que la marimba continuï tocant la permutació anterior. La puntuació segueix l’acord que sona i la consulta de l’ajuda visual s’atribueix a l’acord del pentagrama.
- A **Fàcil**, l’acord es manté fins que s’han encertat tots els graus o se salta manualment. Els selectors de compàs i agrupació queden desactivats.

En tots els modes, el marcador recorre una pàgina de quatre compassos fixos. La pantalla conserva els compassos ja tocats mentre la cua de so continua avançant. Amb la pràctica aturada o en pausa, es pot escollir el punt d’entrada a la franja superior. El xifrat gran queda en lila fins que sona l’acord. Les fitxes de repàs saltades continuen pendents i tornar enrere conserva les mateixes fitxes.

L’aplicació sintetitza el baix, el piano, la bateria, el coixí i la marimba. A la barra inferior el músic pot ajustar la mescla i triar swing, bossa nova, reggae, balada, acompanyament senzill o coixí. A **Normal** sempre hi ha un compàs d’entrada i el metrònom marca tota la roda. El mesclador permet ajustar el volum del clic.

Quan el músic canvia l’ordre dels acords, el tipus de progressió, la tonalitat, l’opció **En repetir** o el solista, l’aplicació tanca l’intent en curs i atura la reproducció. També ho fa en editar la progressió personalitzada.

La cua d’acords, l’àudio, l’avaluació i les caixes de Leitner comparteixen el to real. L’afinació de l’instrument només afecta la lectura. Si es passa de piano a trompeta en si bemoll mentre sona Cmaj7, el xifrat passa a Dmaj7 sense interrompre l’acompanyament. L’editor de progressions mostra els acords en el to escrit i els converteix al to real quan es desen.

### Torns de quatre compassos

El mode *Trade Fours* de [Band-in-a-Box](https://www.pgmusic.com/manuals/bbm2018full/chapter9.htm) i el treball amb gramàtiques d’[Impro-Visor](https://www.cs.hmc.edu/~keller/jazz/improvisor/UsingImpro-Visor.pdf) són dues referències per a la pràctica de pregunta i resposta. RandomChord genera les frases al navegador amb regles pròpies, sense enregistraments ni solos transcrits.

El solista i el seu control de volum només apareixen a **Escales per acords**. El solista, el xifrat i el pentagrama comparteixen la mateixa tria d’escala des de l’anticipació. Després del compte d’entrada, el primer compàs estableix un motiu rítmic i melòdic. Al tercer, si es manté la mètrica i l’harmonia no resol, se’n pot recuperar el ritme. La melodia té en compte la tessitura, els accents dels grups i el desplaçament del contratemps en el swing.

El solista pot ornamentar dues notes del motiu separades per una pulsació amb un grup de semicorxeres. En fa com a màxim un per torn, durant els tres primers compassos. La probabilitat depèn de l’estil, disminueix per sobre de 130 bpm i arriba a zero a 170 bpm. La marimba conserva les corxeres de l’exercici.

En una resolució de dominant a tònica, el solista busca la fonamental o la tercera del nou acord. Per exemple, de G7 a Cmaj7 pot pujar de si a do o baixar de fa a mi. La baixada bebop i les parelles de la disminuïda conserven el seu recorregut propi sobre el dominant. Si el I ocupa els dos últims compassos, la frase acaba al tercer o resol amb una sola nota al primer temps del quart. Tant si s’ha escrit un `%` com si s’ha repetit la tònica, el solista deixa espai per a l’entrada del músic.

En la bebop, el solista baixa per graus conjunts des de la fonamental aguda. La sensible cau al primer contratemps i la setena menor, a la pulsació següent si encara dura l’acord. El solista distribueix la baixada dins la tessitura de l’instrument i continua la frase a través dels compassos amb `%` fins al canvi d’acord o de torn.

En la disminuïda semitò-to, els dos pentagrames i el solista comparteixen les mateixes parelles de notes. Una fletxa lila arquejada uneix cada parella per sota. El blanc indica la pulsació i el lila, el contratemps. De pujada, cada parella puja un semitò des del contratemps fins a la pulsació següent. De baixada, cada parella baixa un to des de la pulsació fins al contratemps. El solista toca fragments de parelles senceres dins de la tessitura de l’instrument. Si l’acord només dura un temps, tria una parella descendent. Així la resolució queda dins de la mateixa harmonia.

La pantalla marca qui toca i en quin dels quatre compassos es troba. El rellotge dels torns és independent de l’anticipació i de la longitud de la roda. Si un relleu cau sobre un `%`, l’acompanyament continua. Cap dels dos torns genera puntuació ni modifica les caixes de Leitner. A **Permutacions**, la guia i l’avaluació continuen durant tota la sessió.

La guitarra i el piano tenen un atac breu i parcials que s’apaguen a velocitats diferents. El saxo i la trompeta tenen una entrada de buf, una obertura progressiva del timbre i vibrato en notes llargues. El canal **Solista** del mesclador regula qualsevol d’aquestes veus independentment del piano d’acompanyament.

### La novena

El xifrat fixa la novena de l’exercici, encara que es proposin diverses escales per improvisar. Sobre do, la novena major és re i la menor és re♭. La nota que es demana és la mateixa a **Notes de l’acord** i a **Permutacions**.

A **Escales per acords**, tant l’escala principal com les alternatives entren en el sorteig amb la mateixa probabilitat.

| Xifrat | Novena | Escala principal | Alternatives |
| --- | --- | --- | --- |
| CMaj9 | Re | Major | — |
| C9 | Re | Mixolídia | Bebop, disminuïda semitò-to |
| C7♭9 | Re♭ | Mixolídia ♭9♭13 | Bebop, disminuïda semitò-to |
| Cm9 | Re | Dòrica | — |
| Cm9♭5 | Re | Lòcria ♯2 | — |
| Cm7♭5♭9 | Re♭ | Lòcria | — |
| C9♯5 | Re | Tons sencers | — |
| C7♯5♭9 | Re♭ | Tons sencers ♭9 | Alterada |
| CmMaj9 | Re | Menor melòdica | Menor harmònica |

Sobre C9, la disminuïda semitò-to conté re♭ i re♯. La novena de l’acord continua sent re natural. En l’escala bebop descendent, el segon grau és re sobre C9 i re♭ sobre C7♭9.

L’acord semidisminuït es manté. El disminuït queda fora dels exercicis. El blues de jazz reparteix 15 acords en 12 compassos. Els compassos 4, 11 i 12 contenen dos acords cadascun i el IV7 ocupa els compassos 5 i 6.

Les rodes ii–V–I major i ii–V–i menor allarguen la tònica amb `%` al quart compàs. La roda de *rhythm changes* té quatre seccions de vuit compassos (AABA). La primera i l’última A acaben amb un retorn a l’inici. La segona A reposa dos compassos sobre la tònica abans del pont. En do, els dominants del pont són E7, A7, D7 i G7, amb dos compassos per acord.

**Terceres majors** enllaça tres acords de setena major i allarga el tercer amb `%`. **Terceres majors amb dominants** intercala els dominants i reserva el quart compàs per al ii–V del to següent. Cada volta conserva la tonalitat actual i la de destí. Així, fins i tot amb **Tonalitat a l’atzar**, la franja, l’anticipació i l’acompanyament comparteixen la mateixa cadència. Triar un altre punt d’entrada dins la volta conserva el destí.

## Com es reprèn el repàs

Cada combinació de mode amb puntuació, tipus d’acord i fonamental té una fitxa. Per exemple, C9 comparteix fitxa amb C7 i C7♭9 en té una de pròpia. La cua combina acords pendents i nous. Quan s’esgota, el reforç dona més pes als acords amb pitjors resultats.

| Caixa | Quan es torna a proposar l’acord per al repàs |
| --- | --- |
| 1 | Durant la pràctica |
| 2 | Al cap d’un dia |
| 3 | Al cap de tres dies |
| 4 | Al cap d’una setmana |
| 5 | Al cap de tres setmanes |

Cada acord superat sense ajuda fa pujar la fitxa una caixa, fins a arribar a la cinquena. Amb ajuda, la fitxa es manté a la mateixa caixa. L’interval de repàs es redueix a la meitat, amb un mínim de deu minuts. Si l’intèrpret falla, la fitxa torna a la primera caixa o baixa un nivell, segons la configuració.

La pràctica és lliure. Es pot canviar de dificultat sense perdre els encerts de l’intent o aturar-se sense obrir cap resum. En tornar a entrar, es recuperen les preferències i es reconstrueix la cua segons les dates desades. El micròfon i l’acompanyament s’activen a petició de l’usuari.

## Límits i comprovacions

Si durant els dos primers segons el micròfon només envia zeros, l’aplicació prova una vegada d’activar la cancel·lació d’eco a la mateixa pista. El canvi no es desa. Si al cap de cinc segons encara no arriba cap senyal, apareix un avís. Una entrada fluixa, per sota del llindar de detecció, també compta com a senyal.

El micròfon detecta una nota cada vegada. En un instrument polifònic cal arpegiar l’acord. Si els altaveus se senten massa pel micròfon, el calibratge també pot filtrar notes fluixes. Per comprovar la detecció convé començar amb auriculars.

Les dades es desen al navegador per a cada origen web. Per passar de la prova local al domini públic o canviar de dispositiu, cal exportar el progrés i importar-lo al destí. L’aplicació no sincronitza dades entre dispositius ni desa gravacions.

El fitxer [README.md](README.md) explica com posar en marxa l’aplicació, provar-la amb Cmaj7 i executar les proves automatitzades.
