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
| Acords | Toca els graus demanats en qualsevol ordre i octava. | Cada grau encertat compta una vegada. |
| Permutacions | Toca els graus en l’ordre indicat. Pot seguir la marimba, que toca a corxeres, i el cursor. | Compta l’ordre dels graus dins de l’acord. El ritme de la marimba és orientatiu. |
| Escales | Improvisa amb l’escala suggerida mentre sona l’acompanyament. | La improvisació és lliure i queda fora de la puntuació, l’historial i el repàs. |

### Primer ús i detecció de notes

L’aplicació s’obre directament a **Practicar**. La primera vegada que es mostra **Acords** o **Permutacions**, una pista al costat del micròfon explica com activar la detecció de notes. Es pot començar a tocar sense tancar cap diàleg. El navegador demana permís quan l’intèrpret activa l’entrada, si encara no l’ha concedit. En activar el micròfon per primera vegada, l’aplicació recomana fer servir auriculars.

El panell **? → Instrument i entrada d’àudio** permet configurar el micròfon o el MIDI i relaciona les quatre afinacions **C**, **B♭**, **E♭** i **F** amb exemples d’instruments. En seleccionar **B♭**, per exemple, el xifrat de jazz mostra **Sona CΔ7** i **Llegeixes DΔ7**.

### Lectura i ajuda

En el mode **Acords**, si es demanen els graus 1, 3, 5 i 7 de Cmaj7, tocar do, mi, sol i un altre do dona tres encerts de quatre. Falta el si. Tant en aquest mode com a **Permutacions**, els graus apareixen sense alteracions al costat del xifrat gran o a sota, segons l’orientació de la pantalla. El xifrat indica les tensions alterades demanades. Els encerts es marquen en verd i els percentatges i les caixes es consulten a **Progrés**.

L’ajuda comença desactivada. El botó **Ajuda** i la tecla **H** permeten mostrar o amagar el pentagrama. El navegador recorda la tria. Amb l’ajuda activada es veuen l’acord complet, els encerts i una escala suggerida.

A **Escales**, el nom de l’escala ocupa el lloc dels graus. L’aplicació tria l’escala quan prepara l’acord i la conserva des de l’anticipació fins que sona. Amb l’ajuda activada, el pentagrama mostra en blanc les notes de l’acord i en lila la resta de l’escala, excepte en la disminuïda semitò-to, que té un pentagrama per sentit i fa servir el color per marcar el ritme. Els noms de les notes de l’acord apareixen en negreta, fins i tot quan tots els noms es mostren en lila durant l’anticipació. La bebop es llegeix en sentit descendent des de l’octava superior. Les altres escales comencen a la fonamental i pugen.

En aquest mode, l’acompanyament canvia d’acord al ritme marcat. A **Seqüència** es pot triar **Progressions**, **Cicle de quartes** o **Aleatori**. El nivell sempre és **Normal** i s’amaga **Canvi d’acord**. La repetició espaiada queda bloquejada. El micròfon s’apaga i les caselles de la nota detectada i del micròfon deixen pas al menú i a l’interruptor del solista. En sortir d’**Escales**, es recupera l’estat anterior del micròfon.

### Durada i acompanyament

- A **Normal**, el tempo marca la durada de cada pulsació. A 120 bpm, quatre temps duren dos segons.
- La barra inferior permet triar el compàs, de 2/4 a 12/4, i l’agrupació dels temps. El compàs d’entrada segueix els mateixos accents. En canviar el tempo, el so i els indicadors visuals s’ajusten a l’instant sense reiniciar la pulsació.
- A **Progressió personalitzada**, cada barra vertical separa dos compassos. En 4/4, a `Dm7 G7 | Cmaj7` les durades són 2, 2 i 4 temps. Sense barres, cada acord ocupa un compàs. L’editor accepta `%` i 𝄎 per allargar l’últim acord amb les seves tensions. A la franja, el [signe de repetició de compàs](https://w3c.github.io/smufl/releases/1.4/tables/bar-repeats.html) 𝄎 (U+1D10E) representa aquesta prolongació fins i tot si el compàs anterior tenia més d’un acord. El marcador avança fins a la casella del signe i la pulsació segueix el compàs. Es mantenen l’harmonia i l’escala fins al canvi real d’acord. L’intent es manté mentre segueix el torn del músic. La franja mostra quatre compassos per pàgina i reserva les caselles buides del final.
- A **Cicle de quartes**, la primera fonamental és do de concert i cada acord avança cinc semitons. El filtre de fonamentals queda reservat a **Repetició espaiada** i **Aleatori**.
- A **Progressions**, la tonalitat de referència és do de concert. A les rodes pròpies, el motor pren la tònica que dedueix per al primer acord o, si és ambigua, la seva fonamental. **Següent per quartes** parteix de l’original i transporta tota la roda cinc semitons més a cada volta.
- Amb **Tonalitat a l’atzar**, els botons representen tons de concert mostrats en l’afinació de l’instrument. El motor sorteja el primer to si l’original està desmarcat i reserva el següent abans de mostrar l’anticipació. Cada sorteig és independent i equiprobable entre els tons marcats. La transposició es calcula respecte a l’original i conserva els canvis de tonalitat interns. Tant aquí com a **Aleatori**, les dotze opcions estan marcades per defecte. Si l’usuari intenta desmarcar l’última, es mostra un avís dins de **Seqüència** i es conserva la tria sense interrompre la reproducció.
- Si el nombre d’acords coincideix amb el de grups del compàs, cada acord ocupa un grup. En els altres casos, els temps es reparteixen tan uniformement com és possible i els primers acords reben els temps sobrants. Si hi ha més acords que temps, els que sobren passen al compàs següent.
- Cada canvi d’acord inicia una permutació i una avaluació noves als modes amb puntuació. La bateria, el metrònom i els cercles mantenen la posició dins del compàs. A **Permutacions**, primer es barregen tots els graus seleccionats disponibles. Després, a **Normal**, la guia, la pantalla i l’avaluació es limiten a dues notes per temps disponible. Es conserva l’ordre complet per si s’allarga l’acord o es passa a **Fàcil**.
- A **Configuració → Pràctica**, l’anticipació avança el xifrat gran, els graus o el nom de l’escala i el pentagrama un o dos temps abans del canvi, o des del primer temps del compàs. Es pot desactivar. Quan es tria un o dos temps, l’anticipació respecta el primer temps de l’acord que sona. La franja superior marca l’acord que sona en groc durant el torn del músic i en lila durant el del solista. Quan el xifrat i els graus anticipats apareixen en lila, la barra de la guia desapareix encara que la marimba continuï tocant la permutació anterior. La puntuació segueix l’acord que sona i la consulta de l’ajuda visual s’atribueix a l’acord del pentagrama.
- A **Fàcil**, l’acord es manté fins que s’han encertat tots els graus o se salta manualment. Si no hi ha cap entrada activa, un avís indica que cal activar el micròfon o connectar un dispositiu MIDI per avançar automàticament. Els selectors de compàs i agrupació queden desactivats.

En tots els modes, el marcador recorre una pàgina de quatre compassos fixos. La pantalla conserva els compassos ja tocats mentre la cua de so continua avançant. Amb la pràctica aturada o en pausa, es pot escollir el punt d’entrada a la franja superior. El xifrat gran queda en lila fins que sona l’acord. Les fitxes de repàs saltades continuen pendents i tornar enrere conserva les mateixes fitxes.

L’aplicació combina síntesi amb mostres enregistrades. La marimba i el clic sempre són de síntesi. A la barra inferior el músic pot ajustar la mescla i triar swing, bossa nova, reggae, balada o acompanyament senzill. A **Normal** sempre hi ha un compàs d’entrada i el metrònom marca tota la roda. El volum del clic només regula el metrònom de la roda. El compte inicial conserva el nivell de referència del 60 % i passa pel volum general.

Quan el músic canvia l’ordre dels acords, el tipus de progressió, la tonalitat, l’opció **En repetir** o el solista, l’aplicació tanca l’intent en curs i atura la reproducció. També ho fa en editar la progressió personalitzada.

La cua d’acords, l’àudio, l’avaluació i les caixes de Leitner comparteixen el to real. El selector d’afinació es troba a l’esquerra de la franja crema en tots tres exercicis. La tria entre **C**, **B♭**, **E♭** i **F** només afecta la lectura. Si es passa de piano a trompeta en si bemoll mentre sona Cmaj7, el xifrat passa a Dmaj7 sense interrompre l’acompanyament. L’editor de progressions mostra els acords en el to escrit i els converteix al to real quan es desen.

En les progressions, la grafia de l’acord es calcula a partir de la tonalitat escrita i del grau. Les tòniques majors de B♭, A♭, D♭ i E♭ s’escriuen amb bemolls, també en les modulacions per terceres majors. El ii–V de D♭ major és E♭−7 A♭7. Sobre F♯ major es manté G♯−7 C♯7 i sobre B major, C♯−7 F♯7. A les rodes pròpies, els enllaços ii–V i V–I ajuden a identificar canvis de tonalitat. Un maj7 que no sigui el I ni el IV de la tonalitat vigent indica una nova tònica. L’editor conserva el text original en el to de concert.

### Torns de quatre compassos

El mode *Trade Fours* de [Band-in-a-Box](https://www.pgmusic.com/manuals/bbm2018full/chapter9.htm) i el treball amb gramàtiques d’[Impro-Visor](https://www.cs.hmc.edu/~keller/jazz/improvisor/UsingImpro-Visor.pdf) són dues referències per a la pràctica de pregunta i resposta. RandomChord genera les frases al navegador amb regles pròpies, a partir de l’harmonia i les escales de cada torn.

El solista i el seu control de volum només apareixen a **Escales**. El solista, el xifrat i el pentagrama comparteixen la mateixa tria d’escala des de l’anticipació. Després del compte d’entrada, el primer compàs estableix un motiu rítmic i melòdic. Al tercer, si es manté la mètrica i l’harmonia no resol, se’n pot recuperar el ritme. La melodia té en compte la tessitura, els accents dels grups i el desplaçament del contratemps en el swing.

El solista pot entrar amb dues corxeres en anacrusa durant l’últim temps del compte d’entrada o del torn anterior. Els perfils de músics també poden entrar amb una sola corxera a contratemps. En un relleu, les notes han de pertànyer també a l’escala que encara sona. En swing, el contratemps del perfil Lliure cau al 55 % de la pulsació, o al 52 % per sobre de 200 bpm. Els quatre perfils de músics utilitzen la posició del contratemps mesurada a les transcripcions. L’acompanyament i la marimba mantenen el seu propi patró.

El solista pot intercalar fins a dos grups de semicorxeres per torn, separats per almenys un compàs. A partir de 170 bpm i al quart compàs es reserva espai per al fraseig a corxeres. Les aproximacions ràpides compten dins del mateix límit.

En una resolució de dominant a tònica, el solista busca la fonamental o la tercera del nou acord. Per exemple, de G7 a Cmaj7 pot pujar de si a do o baixar de fa a mi. La baixada bebop i les parelles de la disminuïda conserven el seu recorregut propi sobre el dominant. Per decidir si convé tancar la frase, el generador compta els temps que falten fins al relleu i comprova quins acords de la cua els ocupen. Només reserva un final cadencial si la tònica arriba als dos últims compassos o s’hi manté i dura fins al relleu. Si el I ocupa els dos últims compassos, la frase acaba al tercer o resol amb una sola nota al primer temps del quart. Tant si s’ha escrit un `%` com si s’ha repetit la tònica, el solista deixa espai per a l’entrada del músic.

A `A♭maj7 B7 | Emaj7 G7 | Cmaj7`, el si dominant resol en mi, però el sol dominant següent demana continuïtat. Després de l’arribada, el generador busca un enllaç de fins a dos semitons amb la tercera o la setena de l’acord següent si la tessitura i el recorregut de l’escala ho permeten. En una seqüència aleatòria o personalitzada detecta els moviments locals de dominant a tònica per la qualitat dels acords i el salt de quarta ascendent entre fonamentals. Sense una resolució clara, deixa espai al final del torn sense assignar una tonalitat global.

Aquesta regla és una heurística musical de RandomChord. La distinció entre el ritme harmònic i els límits de les frases es pot ampliar amb [l’estudi de Stefan Love sobre el fraseig de Parker](https://mtosmt.org/issues/mto.12.18.3/mto.12.18.3.love.html).

El solista pot obrir una frase en qualsevol grau. Si la primera nota és de l’acord entra a pulsació i, si és de pas, a contratemps. Els inicis tendeixen al centre de la tessitura. En la bebop es tria una octava que deixi prou espai per baixar. Els compassos amb `%` comparteixen una sola línia melòdica.

El generador pot substituir tres o quatre atacs del motiu per un fragment ascendent o descendent de l’arpegi. Pren les notes reals de l’acord i hi afegeix la novena de l’escala. Així, la mateixa idea melòdica té un re sobre C7 mixolidi i un re♭ sobre C7♭9. Es prefereixen els enllaços per graus conjunts i es conserven el destí de l’aproximació cromàtica i la preparació de la cadència.

En la bebop, els fragments per graus conjunts sempre baixen. Un salt pot desplaçar el fragment següent un nombre parell de graus de l’escala per conservar les notes de l’acord a temps. També es poden enllaçar tres notes de l’acord a pulsacions consecutives, pujant o baixant. Sobre G7, a `G F♯ F G B A` les quatre pulsacions corresponen a sol, fa, sol i si. El fa♯ i el la cauen a contratemps. El solista reserva el tram de l’arpegi perquè una aproximació cromàtica no n’esborri cap nota.

El vocabulari d’aproximacions es defineix en semitons respecte al destí. La dòrica admet quatre aproximacions a la fonamental, la tercera, la cinquena o la setena del II menor. Es reconeix aquest acord pel segon grau de la tonalitat coneguda o per la relació ii–V amb el dominant següent. La bebop admet una aproximació des del semitò superior i l’inferior a la fonamental o la cinquena. El destí cau a pulsació i cal que hi hagi notes de la frase abans del gir i després de la resolució. Si no hi ha prou espai o el gir surt de la tessitura, es manté el motiu original.

En la disminuïda semitò-to, els dos pentagrames i el solista comparteixen les mateixes parelles de notes. Una fletxa lila arquejada uneix cada parella per sota. El blanc indica la pulsació i el lila, el contratemps. De pujada, cada parella puja un semitò des del contratemps fins a la pulsació següent. De baixada, cada parella baixa un to des de la pulsació fins al contratemps. El solista pot preparar les parelles amb una nota d’entrada. Si l’acord només dura un temps, tria una parella descendent o resol l’anacrusa.

El solista pot desplaçar un grup de parelles per múltiples de tres semitons dins la tessitura. Per passar de baixada a pujada, deixa l’origen d’una parella a la pulsació i salta una tercera menor cap a l’anacrusa. Per exemple, sobre G7 a `G F E C♯ D E F G`, el mi del segon temps dona pas a do♯–re. Si l’harmonia s’allarga amb `%`, l’última corxera resol al primer temps del compàs següent. Al final del torn, la resolució queda dins del compàs i deixa espai per al relleu.

La casella activa de la franja determina el comptador, independentment de l’anticipació. En general, cada canvi de fila fa el relleu. En una roda de sis compassos, el primer torn ocupa quatre compassos i el segon en dura dos. Si un relleu cau sobre un `%`, l’acompanyament continua. Cap dels dos torns genera puntuació ni modifica les caixes de Leitner. A **Permutacions**, la guia i l’avaluació continuen durant tota la sessió.

A **Terceres majors amb dominants**, el ii–V de la quarta casella prepara el primer acord de la fila següent. Després del compte de negres s’entra directament al primer compàs de la tonalitat escollida. El primer torn marca 1/3, 2/3 i 3/3. A partir del primer relleu, cada torn comença a la quarta casella amb el comptador a 1/4, continua per les dues primeres de la fila següent i acaba a la tercera amb el comptador a 4/4. El relleu es fa abans del següent ii–V. L’anacrusa queda desactivada per evitar que el solista envaeixi l’última pulsació de la tònica del músic. Si es tria un altre punt de partida a la franja, el comptador respecta la posició dins d’aquest mateix torn.

En les veus de síntesi, la guitarra i el piano tenen un atac breu i parcials que s’apaguen a velocitats diferents. El saxo i la trompeta tenen una entrada de buf, una obertura progressiva del timbre i vibrato en notes llargues. El canal **Solista** del mesclador regula qualsevol d’aquestes veus independentment del piano d’acompanyament.

### Perfils de fraseig

**Articulació** agrupa els quatre solistes per la família del seu instrument predeterminat. **Lliure** queda al final. El [generador](js/solo.js) fa servir les estadístiques agregades de la [Weimar Jazz Database](https://jazzomat.hfm-weimar.de/download/download.html) del projecte Jazzomat, disponible sota [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les frases es generen a partir de l’harmonia de l’exercici. El navegador no necessita la base de dades ni les transcripcions.

Hem aplicat les mateixes 31 mesures als quatre músics. La mostra conté 34 solos, 616 frases i 12.243 notes. Cada columna de la taula descriu les interpretacions analitzades. Per a cada mesura es calcula primer el valor de cada solo i després la mediana dels solos, de manera que una interpretació llarga pesa tant com una de curta. Els recomptes i els extrems de tempo són totals de la mostra.

| Mesura | Metheny | Hancock | Parker | Baker |
| --- | ---: | ---: | ---: | ---: |
| Solos | 4 | 5 | 17 | 8 |
| Frases | 97 | 130 | 311 | 78 |
| Notes | 2.374 | 2.769 | 5.672 | 1.428 |
| Tempo mínim i màxim (bpm) | 127,7–308,1 | 262,1–293,8 | 63,7–299,4 | 65,2–225,4 |
| Pulsacions per frase | 11,94 | 9,91 | 7,05 | 12,06 |
| Notes per pulsació dins de la frase | 1,48 | 1,61 | 2,12 | 1,46 |
| Inicis de frase entre pulsacions | 66,33 % | 44,00 % | 84,62 % | 64,58 % |
| Atacs entre pulsacions | 56,90 % | 60,28 % | 72,40 % | 55,21 % |
| Posició del contratemps | 51,58 % | 51,13 % | 56,80 % | 53,46 % |
| Retard dels atacs a pulsació | 8,78 ms | 14,30 ms | 18,87 ms | 23,37 ms |
| Ocupació | 76,63 % | 94,31 % | 91,67 % | 82,55 % |
| Ocupació abans d’un pas o repetició | 78,98 % | 94,67 % | 92,06 % | 82,71 % |
| Ocupació abans d’un salt de tres semitons o més | 72,12 % | 93,38 % | 92,31 % | 81,87 % |
| Notes curtes (ocupació inferior al 60 %) | 15,00 % | 4,76 % | 3,58 % | 12,28 % |
| Notes connectades (ocupació del 90 al 105 %) | 11,10 % | 72,32 % | 58,51 % | 24,18 % |
| Durada de l’última nota en pulsacions | 0,57 | 0,73 | 0,93 | 0,64 |
| Pausa entre frases en pulsacions | 1,55 | 3,34 | 2,03 | 2,43 |
| Notes repetides | 6,83 % | 1,70 % | 1,15 % | 5,48 % |
| Salts de tres semitons o més | 38,70 % | 35,56 % | 39,16 % | 32,82 % |
| Salts de cinc semitons o més | 9,07 % | 9,69 % | 10,86 % | 6,41 % |
| Retorn per pas contrari després d’un salt de cinc semitons o més | 16,23 % | 23,53 % | 35,29 % | 16,25 % |

L’**ocupació** és la durada d’una nota dividida pel temps fins a l’atac següent dins de la mateixa frase. Amb 200 ms entre els atacs, el 77 % deixa 46 ms de silenci i el 94 % en deixa 12. El motor distingeix sis situacions combinant dos tipus d’atac (a pulsació o entremig) amb tres possibilitats per a la nota següent (pas o repetició, salt o interval encara desconegut). A cada grup interpola els percentils 1, 5, 10, 25, 50, 75, 90, 95 i 99 de l’ocupació. Això evita sumar dues vegades l’efecte d’una nota que cau a contratemps i precedeix un salt.

La **densitat** es calcula entre l’inici i el final de cada frase, deixant fora la pausa posterior. La posició del contratemps es mesura entre dos atacs del solista a pulsació amb una sola nota entremig. El retard es mesura respecte a la graella de la base i només afecta el solista. Per limitar el desplaçament a tempos alts, es pren el menor valor entre el retard en segons i l’equivalent de la fracció de pulsació observada. El motor hi afegeix una variació de fins al 15 % per tram.

La densitat, la durada de frase, els inicis febles, els atacs febles i la posició del contratemps en swing s’adapten al tempo. S’agrupen els solos per sota de 140 bpm, de 140 a 199, de 200 a 249 i a partir de 250. A cada grup amb dades, la mediana global del músic rep el pes d’un solo addicional. El motor interpola els resultats entre els tempos medians dels grups i es queda a l’extrem més proper si se surt del rang. Tots els solos de Hancock superen els 260 bpm que admet l’aplicació. El seu perfil conserva les proporcions de la mostra a tots els tempos.

Les mesures es relacionen entre elles. La durada i el silenci interior es desprenen de l’interval entre atacs i de l’ocupació. La durada de frase orienta la respiració i la pausa observada ajuda a decidir quan cedir el torn. El registre es limita a la tessitura del timbre triat. La sonoritat relativa modula l’accent inicial, final i mètric. La posició del pic acústic pot incloure l’acompanyament i es conserva com a mesura de diagnòstic. Els bancs mantenen l’atac propi. Les transcripcions monofòniques no permeten deduir l’ús de pedal o la disposició de les veus d’un acord de piano.

### Gestos dels instruments

| Anotacions | Lliscaments | Inflexions ascendents | Caigudes | Vibratos |
| --- | ---: | ---: | ---: | ---: |
| Metheny | 78 | 3 | 13 | 0 |
| Hancock | 0 | 0 | 0 | 0 |
| Parker | 143 | 20 | 4 | 189 |
| Baker | 20 | 1 | 2 | 79 |

Les freqüències orienten el sorteig de gestos compatibles amb la família de l’instrument i amb la durada disponible. La probabilitat de vibrato de vent depèn de la durada en segons. Entre 300 i 400 ms hi ha 15 anotacions en 121 notes de Parker i 10 en 60 de Baker. Entre 400 i 600 ms, 79 de 126 i 47 de 94. A partir de 600 ms, 88 de 99 i 22 de 42. Per sota de 300 ms només hi ha set casos en 6.558 notes i el motor omet el vibrato. Les corbes d’afinació i l’amplitud del vibrato són aproximacions del [motor d’àudio](js/audio.js). Una absència d’anotacions no demostra l’absència de la tècnica.

### Vocabulari de sis notes

Cada finestra comprèn sis atacs consecutius dins d’una mateixa frase. Per detectar un motiu en altres tonalitats es comparen els cinc intervals amb signe. Un patró es considera recurrent quan apareix en almenys dos solos diferents del mateix intèrpret. La comparació no exigeix el mateix ritme. Els trets es poden solapar i els percentatges de la taula es calculen sobre les finestres recurrents.

| Mesura | Metheny | Hancock | Parker | Baker |
| --- | ---: | ---: | ---: | ---: |
| Finestres recurrents sobre el total | 407/1.895 | 615/2.121 | 1.454/4.135 | 183/1.062 |
| Patrons recurrents diferents | 122 | 144 | 440 | 73 |
| Inici entre pulsacions | 63,39 % | 59,51 % | 74,48 % | 57,38 % |
| Tots els intervals d’un o dos semitons | 32,92 % | 60,65 % | 31,29 % | 46,45 % |
| Dues terceres seguides en el mateix sentit | 4,67 % | 6,18 % | 27,24 % | 8,74 % |
| Algun salt de cinc semitons o més | 1,47 % | 5,53 % | 18,71 % | 3,28 % |
| Alguna nota repetida consecutivament | 5,16 % | 0,33 % | 1,44 % | 3,83 % |
| Últim interval d’un semitò | 50,37 % | 52,85 % | 36,24 % | 28,42 % |
| Aproximació final pels dos costats | 4,91 % | 7,80 % | 9,83 % | 8,74 % |

L’aproximació es detecta quan les dues notes anteriors queden a costats oposats del destí, a un o dos semitons. L’última nota de la finestra pot caure enmig de la frase. També es poden repetir escales, arpegis o parts del tema. Amb més solos és més fàcil observar recurrències i les finestres se superposen.

### Com es travessen els canvis

Sumem els recomptes de tots els contextos harmònics. Cada canvi compta una vegada. La continuïtat indica quants canvis travessa una mateixa frase. La recurrència només compta canvis amb una finestra de sis notes que travessa el canvi dins de la frase.

| Canvi | Metheny | Parker | Baker |
| --- | ---: | ---: | ---: |
| Continuïtat ii–V | 39/43 | 154/190 | 58/63 |
| Continuïtat V–I | 40/47 | 88/106 | 24/26 |
| Continuïtat V–i | 20/22 | 82/92 | 26/29 |
| Recurrència ii–V | 11/38 | 86/152 | 21/56 |
| Recurrència V–I | 12/39 | 46/87 | 7/24 |
| Recurrència V–i | 8/19 | 44/80 | 9/26 |

L’informe de Hancock no conté cadències classificades i s’hi aplica la conducció harmònica general. Quan hi ha dades, el motor també considera la freqüència d’arribada a la fonamental o la tercera i la continuïtat durant almenys una pulsació. Conserva fins a cinc atacs de la melodia que acaba de generar i pot comparar fins a sis continuacions. Tria la que reuneix més trets dels que ha sortejat per al perfil.

### Validació del fraseig

Les [proves de fraseig](tests/solo.test.cjs) comparen els quatre perfils amb el mateix piano en les dotze tonalitats. També comproven el canvi de tempo, el registre, els gestos de cada família, el descens bebop, les parelles de la disminuïda i la resolució del I.

En una simulació de 1.000 torns per perfil amb el seu instrument predeterminat, el ii–V–I major en 4/4 amb swing a 165 bpm recorre les dotze tonalitats i alterna mixolídia, bebop i disminuïda sobre el V. L’ocupació programada es mesura entre atacs dins del mateix tram i de la mateixa frase, abans de la ressonància del banc. Els intervals inclouen els canvis de compàs.

| Mesura de la simulació | Metheny | Hancock | Parker | Baker |
| --- | ---: | ---: | ---: | ---: |
| Ocupació mediana | 76,4 % | 94,4 % | 91,6 % | 82,7 % |
| Notes connectades | 11,5 % | 70,7 % | 56,4 % | 26,0 % |
| Atacs entre pulsacions | 51,1 % | 52,6 % | 58,9 % | 51,5 % |
| Salts de tres semitons o més | 32,5 % | 30,0 % | 35,4 % | 30,5 % |

L’ocupació és força estable quan es retira un solo cada vegada de la mostra. La mediana queda entre el 76,25 % i el 77,01 % en Metheny, el 93,89 % i el 94,69 % en Hancock, el 91,67 % i el 91,79 % en Parker i el 82,31 % i el 82,79 % en Baker. Aquesta prova mesura la sensibilitat de la mostra. La precisió musical de les frases noves s’ha de valorar també d’oïda.

Els salts i els contratemps queden per sota de la mostra en aquest exercici. Els recorreguts de la bebop i la disminuïda, el límit de semicorxeres i el tancament al final del torn tenen prioritat. Les xifres de l’exercici i les de les transcripcions cobreixen harmonies i tempos diferents.

### Timbres enregistrats i sons locals

A **Escales**, l’interruptor **Solista** activa el botó que mostra el músic i el so seleccionats. El botó obre un menú amb els selectors **Articulació** i **Instrument** i la indicació **Torns de quatre compassos**. En desactivar el solista, el menú es bloqueja i conserva la tria. El selector d’instrument agrupa les quatre veus de síntesi i les set veus enregistrades en quatre famílies, **Guitarra**, **Piano**, **Saxo** i **Trompeta**. L’opció **Carrega un instrument** permet obrir un so del dispositiu.

Parker selecciona el saxo alt Weresax, Baker la trompeta VSCO 2 CE, Metheny la guitarra de jazz i Hancock el piano de club. Es pot canviar el timbre manualment i recuperar el predeterminat tornant a triar el músic. **Lliure** conserva el timbre actual. La tessitura depèn de l’instrument. Per comparar timbres convé mantenir la mateixa articulació, progressió, velocitat i volum.

| So i origen | Criteri de selecció | Ús a RandomChord |
| --- | --- | --- |
| Guitarra de jazz de FreePats | La variant FSBS Jazz ja incorpora amplificació. S’han buscat preses amb un atac suau i s’han reduït els aguts per deixar espai al plat de ritme. | Solista. |
| Piano de club de VCSL | El mateix Steinway B del piano de cua, amb pulsacions més suaus, sense pedal i amb menys aguts. El registre de l’acompanyament baixa fins a do3. | Acompanyament i solista amb controls de volum independents. L’opció Piano de cua conserva les pulsacions més fortes. |
| Rhodes Mark I de Jeffrey Learman | El piano elèctric ofereix un atac i una ressonància diferents dels del piano acústic. Dues intensitats per conservar el contrast entre accents i notes de pas. | Solista. El piano acústic manté els acords a la base. |
| Saxo alt de Karoryfer | Weresax combina dues intensitats i conserva el so propi de cada registre. | El fraseig arriba fins a mi5, quatre semitons per sota del límit del banc. |
| Saxo tenor de VCSL i trompeta de VSCO 2 CE | Les notes sostingudes admeten bucles. L’absència de vibrato mostrejat al tenor evita repetir la mateixa oscil·lació a cada atac. | Solistes de vent amb registres diferents. |
| Meatbass de Karoryfer | El pizzicato permet articular el baix caminant de swing. El bucle a la cua manté les notes lligades en balades. | Contrabaix, amb dues intensitats. |
| Virtuosity Drums i Swirly Drums | El plat de ritme i el xarles sostenen el swing. Els fregaments d’escombretes donen continuïtat a la balada. | Set sons de bateria i percussió amb diverses intensitats. |

La base es genera cop a cop i nota a nota. Així es conserven els accents dels compassos d’amalgama, les síncopes, la conducció de veus, els canvis de tempo i els compassos amb `%`. La secció rítmica sona amb mostres durant tots dos torns si el solista és enregistrat o local. En triar síntesi o desactivar el solista es recupera la base de síntesi.

En prémer Play es carreguen en paral·lel els bancs necessaris per al solista i la base des del mateix servidor. La base ocupa 5,85 MB i el piano de club es comparteix. Si falla un banc, es pot reintentar sense repetir les descàrregues que ja han acabat. El compte d’entrada comença quan tots els bancs necessaris estan disponibles.

El solista de vent conserva l’atac de la mostra o de la síntesi. Per sobre de 190 ms, el motor modula el volum amb petites variacions irregulars de la pressió de l’aire. Algunes notes guanyen suport al mig. Les llargues perden una part del volum al final i el tall de l’aire marca el silenci. Si es canvia el tempo, el motor ajusta el tram pendent sense repetir l’atac.

#### Llicències dels instruments

Per incorporar un banc al web cal poder distribuir les mostres individuals. El codi manté la GPLv3 i els bancs es publiquen com a fitxers independents amb les seves pròpies condicions. Els [avisos de tercers](THIRD_PARTY_NOTICES.md) identifiquen la versió de cada font, la llicència i les adaptacions. Per a jRhodes3d es pren com a referència la [llicència inclosa amb les mostres](https://github.com/sfzinstruments/jlearman.jRhodes3d/blob/4508215a0ec6613a2af19d6f4dc7b329e0e7bba0/LICENSE), que permet distribuir-les en una aplicació amb atribució CC BY 4.0.

#### Sons locals i tessitures

El lector local de SoundFont 2 interpreta mostres PCM de 16 bits, parelles estèreo, bucles, rangs de tecla i intensitat, afinació i atenuació. En cas de solapament pren la primera capa compatible. Aplica l’envolupant de RandomChord i prescindeix dels efectes i moduladors del banc. També es pot obrir una nota d’àudio i indicar-ne l’altura original.

Els límits següents defineixen el registre escollit per improvisar en so de concert. Per als fitxers locals es proposa el registre segons el nom de la veu o del fitxer. Si no es reconeix, es proposa la guitarra. El músic el pot canviar.

| Veu | So real | Notes MIDI |
| --- | --- | --- |
| Saxo alt | Re♭3–Mi5 | 49–76 |
| Saxo tenor | Si♭2–Si♭4 | 46–70 |
| Guitarra | Mi3–Re5 | 52–74 |
| Trompeta | La♭3–Mi5 | 56–76 |
| Piano | Do4–Si5 | 60–83 |

### La novena

El xifrat fixa la novena de l’exercici, encara que es proposin diverses escales per improvisar. Sobre do, la novena major és re i la menor és re♭. La nota que es demana és la mateixa a **Acords** i a **Permutacions**.

A **Escales**, tant l’escala principal com les alternatives entren en el sorteig amb la mateixa probabilitat.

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

**Terceres majors** enllaça tres acords de setena major i allarga el tercer amb `%`. **Terceres majors amb dominants** intercala els dominants i reserva el quart compàs per al ii–V del primer acord de la volta següent. Cada volta conserva la tonalitat actual i la de destí. El motor transporta el primer acord a la tonalitat de destí i hi calcula el segon i el cinquè graus. Per exemple, la volta en mi comença amb `Cmaj7`, de manera que la fila anterior acaba amb `Dm7 G7`. Així, fins i tot amb **Tonalitat a l’atzar**, la franja, l’anticipació i l’acompanyament comparteixen la mateixa cadència. Triar un altre punt d’entrada dins la volta conserva el destí.

## Com es reprèn el repàs

A **Normal**, l’acompanyament continua encara que el micròfon estigui apagat i no hi hagi cap entrada MIDI connectada. Els acords i les permutacions que passen sense cap entrada activa no compten com a intents, no afecten el percentatge d’encerts i no modifiquen les caixes de Leitner.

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

## Què es pot aprendre de les estadístiques d’Anki

**Més estudiats** ordena les fitxes del mode seleccionat pel total d’intents. En cas d’empat, l’acord practicat més recentment apareix primer. Un acord pot ocupar la primera posició perquè l’intèrpret el tria sovint o perquè les errades el fan tornar a la cua. Per interpretar la xifra, es pot obrir el detall i consultar els encerts per grau i les últimes dotze puntuacions.

El mapa i la llista inclouen les nou qualitats disponibles a **Seqüència**. La distribució per caixes es calcula per als tipus seleccionats. Les fitxes antigues de sisena major, sisena menor i setena suspesa es conserven a la còpia de seguretat. L’editor de progressions encara n’admet el xifrat.

### Propostes per a futures versions

El [manual d’estadístiques d’Anki](https://docs.ankiweb.net/manual/stats) distingeix l’activitat, la càrrega futura i la capacitat de recordar. En una pràctica instrumental també importen el tempo, l’ajuda i la possibilitat d’esperar fins a encertar. La taula recull com es podria adaptar cada gràfic.

| Vista d’Anki | Aplicació musical i prioritat | Què permeten les dades actuals |
| --- | --- | --- |
| Avui | **Alta.** Resumir minuts i intents superats sense ajuda, amb ajuda i fallits. | Els minuts es desen per dia. Els tres resultats es desen per sessió tancada. Cal distingir la pràctica en curs. |
| Repassos previstos | **Alta.** Mostrar els acords pendents ara i set barres amb els venciments dels dies següents. | Cada fitxa té una data de repàs. Comptar-la una sola vegada i separar els vençuts. La previsió canvia amb cada intent. |
| Calendari | **Alta.** Mostrar les últimes dotze setmanes en mòbil i els minuts del dia en tocar una casella. | Hi ha totals diaris locals dels modes puntuats. Els dies antics no es poden separar de manera fiable per mode. |
| Repassos i temps | **Mitjana.** Comparar set i trenta dies amb un selector entre intents i minuts. | Es conserven les últimes 200 sessions, però el resum de minuts per dia pot arribar més enrere. Cal indicar si falta historial. |
| Nombre de fitxes | **Ja disponible.** Les caixes mostren com es reparteixen les fitxes i el mapa identifica cada acord. | Afegir un gràfic circular repetiria la mateixa informació. |
| Intervals de repàs | **Baixa.** Els intervals es poden llegir al peu de cada caixa. | Hi ha cinc intervals bàsics i ajustos per ajuda. Un histograma aportaria poc detall addicional. |
| Facilitat | **Baixa.** És més útil localitzar quin grau falla en un acord concret. | Leitner no calcula el factor de facilitat d’Anki. Cada acord ja té encerts i intents per grau. |
| Retenció | **Alta, amb dades noves.** Mesurar el primer intent sense ajuda quan l’acord torna a vèncer després d’almenys un dia. | Cal guardar, per intent, l’interval previst, el temps transcorregut, l’ajuda, el resultat i les condicions de pràctica. |
| Franja horària | **Baixa.** Les hores amb poques observacions o exercicis més ràpids poden semblar més difícils. | L’hora d’inici de la sessió no determina l’hora de cada intent. |
| Botons de resposta | **Mitjana.** Mostrar els tres resultats del resum diari en una sola barra, amb recomptes. | Es poden aprofitar els totals de cada sessió. No cal afegir botons d’autoavaluació mentre es toca. |
| Fitxes noves | **Baixa.** Comptar les combinacions de fonamental i qualitat estudiades per primera vegada. | La fitxa conserva la data més recent. Per reconstruir altes caldria desar també la primera data. |

Per exemple, si un músic falla G7 després de tres dies i l’encerta cinc vegades seguides durant el reforç, ha superat cinc dels sis intents. La primera recuperació, en canvi, ha fallat. Per calcular la retenció, comptaria només aquesta primera resposta i mostraria sempre la mida de la mostra. Separaria els intents amb ajuda i els del nivell Fàcil, que permet esperar fins a completar l’acord. A **Escales** mantindria la improvisació lliure de puntuació.

## Límits i comprovacions

Si durant els dos primers segons el micròfon només envia zeros, l’aplicació prova una vegada d’activar la cancel·lació d’eco a la mateixa pista. El canvi no es desa. Si al cap de cinc segons encara no arriba cap senyal, apareix un avís. Una entrada fluixa, per sota del llindar de detecció, també compta com a senyal.

Si el nivell mitjà es manté per sobre de 0,12 RMS durant almenys 1,2 segons i 24 lectures consecutives sense una altura clara, l’aplicació demana una sola vegada la reducció de soroll a la pista activa. Durant la incidència, l’anàlisi passa de cada 12 a cada 36 ms. Se suspenen el calibratge i l’avaluació per micròfon fins que el senyal es recupera. Les notes MIDI continuen comptant. La barra mostra el nivell entre −60 i 0 dBFS.

Als dispositius amb punter principal tàctil, el motor demana al navegador més marge per preparar la reproducció. Això pot afegir latència. Per reduir la feina durant cada compàs, el motor prepara els timbres del piano sintètic en iniciar l’àudio i simula la sala amb dues reflexions curtes. Els instruments enregistrats mantenen les seves mostres.

En els modes **Acords** i **Permutacions**, el músic pot activar o desactivar el micròfon des de la pantalla principal, al costat de la nota detectada. El micròfon detecta una nota cada vegada. En un instrument polifònic cal arpegiar l’acord. Si els altaveus se senten massa pel micròfon, el calibratge també pot filtrar notes fluixes. Per comprovar la detecció convé començar amb auriculars.

Les dades es desen al navegador per a cada origen web. Per passar de la prova local al domini públic o canviar de dispositiu, cal exportar el progrés i importar-lo al destí. L’aplicació no sincronitza dades entre dispositius ni desa gravacions.

El fitxer [README.md](README.md) explica com posar en marxa l’aplicació, provar-la amb Cmaj7 i executar les proves automatitzades.
