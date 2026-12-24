# RandomChord

RandomChord és una aplicació web per practicar acords i improvisar amb acompanyament. T’escolta pel micròfon o rep les notes d’un teclat MIDI. Amb la **repetició espaiada**, et proposa més sovint els acords que et costen i espacia el repàs dels que ja domines.

**[Obre RandomChord](https://randomchord.ericg.cat/)** · [Execució en local](#execució-en-local) · [Com funciona](#com-funciona)

## Què vols practicar?

| Mode | Exercici | Exemple amb Cmaj7 |
| --- | --- | --- |
| **Notes de l’acord** | Toca els graus demanats en qualsevol ordre i octava. | Toca do, mi, sol i si. També pots començar pel si. |
| **Permutacions** | Segueix l’ordre indicat. La marimba et pot fer de guia. | Si veus **3 → 7 → 1 → 5**, toca mi, si, do i sol. |
| **Escales per acords** | Improvisa amb l’escala suggerida mentre avança la roda, sense puntuació. | Explora l’escala de do major i prova d’acabar la frase en mi o en si. |

## El primer acord

1. A la benvinguda, prem **Activa el micròfon** o **Connecta MIDI**. Si fas servir el micròfon, posa’t auriculars perquè l’acompanyament no interfereixi en la detecció.
2. Tria l’afinació del teu instrument i prem **Comença a practicar**. Per exemple, **Do** per a piano, guitarra o veu, **Si♭** per a trompeta en si bemoll i **Mi♭** per a saxo alt.
3. Tria **Notes de l’acord** i, a **Ordre dels acords**, selecciona **Progressions → Progressió personalitzada**. Escriu `Cmaj7` i deixa marcats els graus **1, 3, 5 i 7**. Amb el xifrat de jazz veuràs **CΔ7**.
4. Selecciona **Fàcil** i prem **Començar**. Toca les notes **d’una en una**. L’acord es mantindrà fins que l’hagis completat.

Toca **do, mi, sol** i un altre **do** més agut. Veuràs tres graus marcats en verd, perquè repetir el do en una altra octava només compta una vegada. Toca **si** per completar l’acord. A mesura que encertes les notes, apareixen al pentagrama.

Els graus es mostren sense alteracions. Per exemple, si veus **Cm7♭5** i l’ordre **5 3 7 1**, toca sol♭, mi♭, si♭ i do. Si l’exercici demana la tretzena de **C7♭9** i ha de ser menor, el xifrat ho concreta amb **C7♭9(♭13)**. El grau **13** correspon aleshores a la♭.

Si necessites una pista, prem **H** per veure les notes o **L** per escoltar l’acord. L’ajuda visual comença desactivada i el navegador recorda la teva tria.

## Improvisa sobre un ii–V–I

Tria **Escales per acords** i escriu `Dm7 G7 | Cmaj7` a la progressió pròpia. Selecciona **Swing**, **120 bpm** i **4/4**. Cada acord durarà dos segons.

Prova de mantenir el **fa** quan passis de Dm7 a G7 i de baixar al **mi** quan arribis a Cmaj7. El fa és la tercera de Dm7 i la setena de G7. En baixar mig to, arribes a la tercera de Cmaj7.

Prem **H** per veure l’escala al pentagrama. Les notes de l’acord hi apareixen en blanc i la resta, en gris. Sobre G7 et pot sortir la mixolídia, la bebop descendent o la disminuïda semitò-to. La tria és aleatòria a cada volta.

En aquest mode, el micròfon s’apaga i pots improvisar lliurement. Quan tornes als altres modes, es recupera l’estat anterior del micròfon.

## Compàs i anticipació

A **Normal**, cada acord dura un compàs. A la barra inferior pots triar de **2/4** a **12/4** i canviar l’agrupació. Prova **5/4** a **3+2** i després a **2+3**. El segon accent passa del quart temps al tercer. L’entrada, el metrònom i els cercles de pulsació segueixen la mateixa agrupació.

Les files **Actual** i **Següent** sempre són visibles i canvien amb la música. Si vols preparar el proper acord sense moure la mirada, fixa’t en el xifrat gran i els graus que té a sota. A **Escales per acords** hi veuràs el nom de l’escala.

Mentre el xifrat gran correspon a l’acord que sona, els graus que encertes es marquen en verd tant a dalt com a la fila **Actual**. A **Permutacions**, el cursor de la marimba també es mou als dos llocs. Quan el xifrat gran s’avança, pots acabar l’acord seguint la fila **Actual**.

A **Configuració → Pràctica → Anticipació del següent acord** pots avançar la part superior i el pentagrama un temps, dos temps (per defecte) o des del primer temps del compàs. Per exemple, en un 4/4 de Dm7 a G7, a partir del tercer temps ja veuràs G7 a dalt mentre continues tocant Dm7. A **Fàcil** o amb l’anticipació desactivada, a dalt sempre hi veuràs l’acord actual.

## Repàs i progrés

A **Notes de l’acord** i **Permutacions**, tria **Repetició espaiada** per combinar acords nous amb els que tens pendents. Si superes un acord sense ajuda, trigarà més a tornar a sortir. Si necessites ajuda, es mantindrà a la mateixa caixa de repàs.

A **Progrés** pots consultar l’historial i els graus que et costen més. El navegador desa els resultats al dispositiu. Per continuar en un altre navegador o dispositiu, exporta el progrés des de **Configuració → Les teves dades** i importa la còpia al nou dispositiu.

## Execució en local

Descarrega el projecte i executa aquesta ordre des de l’arrel del repositori amb Python 3.

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Obre [localhost:8765](http://localhost:8765/) al navegador. Prem **Ctrl+C** al terminal per aturar el servidor. Per fer servir el micròfon, obre l’aplicació a `localhost` o per HTTPS. La connexió MIDI requereix un navegador compatible amb Web MIDI.

## Com funciona

RandomChord està escrit en HTML, CSS i JavaScript. S’executa al navegador sense cap pas de compilació. L’àudio del micròfon es processa al dispositiu i l’aplicació no en desa gravacions.

| Component | Funció |
| --- | --- |
| [Entrada de notes](js/pitch.js) | Estima l’altura d’una nota amb l’algorisme YIN o llegeix les notes MIDI. |
| [Teoria musical](js/theory.js) | Interpreta el xifrat i calcula les notes dels acords, les tensions i les escales. |
| [Pràctica](js/app.js) | Prepara la roda, compara les notes tocades amb els graus esperats i actualitza la puntuació. |
| [Acompanyament](js/audio.js) | Sintetitza els instruments amb Web Audio i programa les pulsacions. |
| [Notació](js/notation.js) | Dibuixa el pentagrama en SVG. |
| [Repetició espaiada](js/srs.js) | Programa els repassos amb cinc caixes de Leitner i desa el progrés a `localStorage`. |

### Proves

Amb Node.js pots executar les [proves automatitzades](tests/practice.test.cjs) sense instal·lar paquets.

```bash
node tests/practice.test.cjs
```

Les proves simulen el navegador, el rellotge i els dispositius d’àudio. Per comprovar els permisos i la resposta del teu instrument, prova [l’exercici amb Cmaj7](#el-primer-acord) al navegador.

## Origen del projecte

RandomChord és una aplicació d’**Eric G.** que va néixer com a [projecte universitari](https://github.com/eric98/RandomChord) el 2024. El treball amb progressions també s’inspira en [JazzDojo](https://github.com/dudutorne/jazzdojo), d’Edu Torné.

A [ANALISI.md](ANALISI.md) hi trobaràs l’evolució del prototip, els criteris musicals i el funcionament del repàs.
