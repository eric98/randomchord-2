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

A **Escales per acords**, el nom de l’escala ocupa el lloc dels graus. L’aplicació tria l’escala quan prepara l’acord i la conserva des de l’anticipació fins que sona. Amb l’ajuda activada, el pentagrama mostra en blanc les notes de l’acord i en gris la resta de l’escala. La bebop es llegeix en sentit descendent des de l’octava superior. Les altres escales comencen a la fonamental i pugen.

En aquest mode, l’acompanyament canvia d’acord al ritme marcat. Es pot triar **Progressions**, **Cicle de quartes** o **Aleatori**. El nivell és **Normal**. Les opcions **Fàcil** i **Repetició espaiada** queden bloquejades. En entrar-hi, el micròfon s’apaga i s’amaga la franja d’escolta. En sortir-ne, es recupera l’estat anterior del micròfon.

### Durada i acompanyament

- A **Normal**, el tempo marca la durada de cada pulsació. A 120 bpm, quatre temps duren dos segons.
- La barra inferior permet triar el compàs, de 2/4 a 12/4, i l’agrupació dels temps. El compàs d’entrada segueix els mateixos accents. En canviar el tempo, el so i els indicadors visuals s’ajusten a l’instant sense reiniciar la pulsació.
- A **Progressió personalitzada**, cada barra vertical separa dos compassos. En 4/4, a `Dm7 G7 | Cmaj7` les durades són 2, 2 i 4 temps. Sense barres, cada acord ocupa un compàs. La franja mostra quatre compassos per pàgina i reserva les caselles buides del final.
- Si el nombre d’acords coincideix amb el de grups del compàs, cada acord ocupa un grup. En els altres casos, els temps es reparteixen tan uniformement com és possible i els primers acords reben els temps sobrants. Si hi ha més acords que temps, els que sobren passen al compàs següent.
- Cada canvi d’acord inicia una permutació i una avaluació noves als modes amb puntuació. La bateria, el metrònom i els cercles mantenen la posició dins del compàs. La guia s’atura al canvi d’acord, encara que quedin graus per tocar.
- A **Configuració → Pràctica**, l’anticipació avança el xifrat gran, els graus o el nom de l’escala i el pentagrama un o dos temps abans del canvi, o des del primer temps del compàs. Es pot desactivar. La franja superior marca en groc l’acord que sona. Quan el xifrat i els graus anticipats apareixen en lila, la barra de la guia desapareix encara que la marimba continuï tocant la permutació anterior. La puntuació segueix l’acord que sona i la consulta de l’ajuda visual s’atribueix a l’acord del pentagrama.
- A **Fàcil**, l’acord es manté fins que s’han encertat tots els graus o se salta manualment. Els selectors de compàs i agrupació queden desactivats.

L’aplicació sintetitza el baix, el piano, la bateria, el coixí i la marimba. El músic pot ajustar la mescla i triar swing, bossa nova, reggae, balada, acompanyament senzill, coixí o només clic. Per als instruments transpositors, les notes es mostren en l’afinació escrita i l’acompanyament sona en el to real.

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

Sobre C9, la disminuïda semitò-to conté re♭ i re♯. La novena de l’acord continua sent re natural. El pentagrama només ressalta en blanc les notes que l’escala comparteix amb l’acord. En l’escala bebop descendent, el segon grau és re sobre C9 i re♭ sobre C7♭9.

L’acord semidisminuït es manté. El disminuït queda fora dels exercicis. Al blues, el IV7 es repeteix. A la secció A de la roda de *rhythm changes*, el IVmaj7 passa a IVm7 abans del IIIm7.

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

El micròfon detecta una nota cada vegada. En un instrument polifònic cal arpegiar l’acord. Si els altaveus se senten massa pel micròfon, el calibratge també pot filtrar notes fluixes. Per comprovar la detecció convé començar amb auriculars.

Les dades es desen al navegador per a cada origen web. Per passar de la prova local al domini públic o canviar de dispositiu, cal exportar el progrés i importar-lo al destí. L’aplicació no sincronitza dades entre dispositius ni desa gravacions.

El fitxer [README.md](README.md) explica com posar en marxa l’aplicació, provar-la amb Cmaj7 i executar les proves automatitzades.
