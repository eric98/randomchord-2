# SPDX-FileCopyrightText: 2026 Eric G.
# SPDX-License-Identifier: GPL-3.0-only
"""Compara les pistes de Firefox i Chrome sense desar les captures d'AudioFlinger."""

import re
import subprocess
import sys
import time
from pathlib import Path


def pistes(text):
    # Els clients apareixen amb PID, UID i nom. Les referències de sessió
    # porten dues columnes més al davant. Només mostrem el nom del navegador.
    navegadors = {}
    for linia in text.splitlines():
        camps = linia.split()
        if len(camps) not in (3, 5) or not camps[-3].isdigit():
            continue
        nom = camps[-1].split(':')[0].removesuffix('.sharedID')
        if nom in ('org.mozilla.firefox', 'org.mozilla.firefox_beta', 'org.mozilla.fenix'):
            navegadors[camps[-3]] = 'Firefox'
        elif nom in ('com.android.chrome', 'com.chrome.beta', 'com.chrome.dev', 'com.chrome.canary'):
            navegadors[camps[-3]] = 'Chrome'

    columnes = []
    for linia in text.splitlines():
        if 'Underruns' in linia and 'FrmCnt' in linia and 'Active' in linia:
            # Alguns encapçalaments ocupen dues paraules. El tipus de pista
            # pot ser buit, de manera que alineem les files a partir d’Active.
            noms = re.sub(r'\s+(?:mask|[dD][bB])\b', '', linia.replace('Port Id', 'PortId')).split()
            columnes = noms[noms.index('Active'):]
            continue
        if not columnes:
            continue
        camps = linia.split()
        if 'no' in camps:
            continue
        if 'yes' not in camps:
            columnes = []
            continue
        inici = camps.index('yes')
        fila = dict(zip(columnes, camps[inici:]))
        pid = fila.get('Client')
        if pid not in navegadors or not inici:
            continue
        ident = (navegadors[pid], camps[inici - 1], pid, fila.get('Session'))
        try:
            hz = int(fila['SRate'])
            mida = int(fila['FrmCnt'].rstrip('re'))
            comptador = int(fila['Underruns'].rstrip('*<?'))
        except (KeyError, ValueError):
            continue
        if hz > 0:
            yield ident, (mida, hz, comptador)


def mostra(text, instant, anteriors):
    hora = time.strftime('%H:%M:%S', time.localtime(instant))
    actuals = dict(pistes(text))
    if not actuals:
        print(f'{hora} · Cap pista activa identificada de Firefox o Chrome', flush=True)
    for clau, (mida, hz, valor) in actuals.items():
        navegador, pista, _, _ = clau
        anterior = anteriors.get(clau)
        canvi = 'inici'
        if anterior and anterior[:2] == (mida, hz) and valor >= anterior[2]:
            canvi = f'+{valor - anterior[2]}'
        print(f'{hora} · {navegador} #{pista} · búfer {mida} ({1000*mida/hz:g} ms) · '
              f'Underruns {canvi}', flush=True)
    return actuals


def main(fitxers):
    if '--help' in fitxers or '-h' in fitxers:
        print('python3 tests/diagnostic_android.py [captures.txt ...]\n'
              'Sense fitxers, llegeix Android amb ADB cada 12 segons fins que premis Ctrl+C.')
        return
    print('Underruns en fotogrames d’àudio. Els blocs parcials també compten sencers.')
    anteriors = {}
    if fitxers:
        for fitxer in map(Path, fitxers):
            text = fitxer.read_text(encoding='utf-8', errors='replace')
            anteriors = mostra(text, fitxer.stat().st_mtime, anteriors)
        return
    while True:
        resultat = subprocess.run(
            ['adb', 'shell', 'dumpsys', 'media.audio_flinger'], timeout=10,
            capture_output=True, text=True, errors='replace', check=True)
        if 'Output thread' not in resultat.stdout:
            sys.exit('No s’ha pogut llegir la sortida d’AudioFlinger.')
        anteriors = mostra(resultat.stdout, time.time(), anteriors)
        time.sleep(12)


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except KeyboardInterrupt:
        print()
    except (OSError, subprocess.SubprocessError):
        sys.exit('No s’ha pogut obrir la captura.' if len(sys.argv) > 1 else
                 'Comprova que ADB estigui instal·lat i que «adb devices» mostri un únic mòbil autoritzat.')
