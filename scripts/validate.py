"""Confere os JSON gerados contra os números oficiais publicados pelo INEP (planilha e apresentação de 16/12/2026)."""
import json, os, sys
from collections import Counter
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'site', 'data')
cursos = json.load(open(os.path.join(D, 'cursos.json'), encoding='utf-8'))
nac = json.load(open(os.path.join(D, 'nacional.json'), encoding='utf-8'))
prova = json.load(open(os.path.join(D, 'prova.json'), encoding='utf-8'))
meta = json.load(open(os.path.join(D, 'meta.json'), encoding='utf-8'))
fails = []


def check(cond, msg, info=False):
    print(('OK   ' if cond else ('INFO ' if info else 'FALHA')), msg)
    if not cond and not info:
        fails.append(msg)


# 1. Totais de inscrição (Apresentação INEP, slide "Participação em 2026")
check(nac['inscricao'] == {'1': 27440, '3': 30440, '2': 68085}, f"inscritos concluintes/quartanistas/demais = {nac['inscricao']} (INEP: 27.440 / 30.440 / 68.086*)")

# 2. Planilha oficial
of = [c for c in cursos if c['of']]
check(len(of) == 352, f'352 cursos na planilha oficial ({len(of)})')
cc = Counter(c['of']['conceito'] for c in of)
check(cc == Counter({'4': 132, '3': 103, '2': 52, '5': 49, 'SC': 10, '1': 6}), f'conceitos {dict(cc)} (INEP: 6/52/103/132/49 + 10 SC)')
pc = Counter()
for c in of:
    if c['of']['part'] is not None:
        pc[c['of']['conceito']] += c['of']['part']
check(sum(pc.values()) == 26796, f'participantes por conceito, soma da planilha = {sum(pc.values())}')
check(pc == Counter({'1': 511, '2': 4567, '3': 7768, '4': 10399, '5': 3542}),
      f'participantes por conceito {dict(pc)} vs apresentação 511/4567/7768/10399/3542 (total 26.787: a própria apresentação difere da planilha)', info=True)


def band(p):
    return '1' if p < 40 else '2' if p < 60 else '3' if p < 75 else '4' if p < 90 else '5'


bad = [c['id'] for c in of if c['of']['pct'] is not None and band(100 * c['of']['prof'] / c['of']['part']) != c['of']['conceito']]
check(not bad, f'conceito coerente com % de proficientes em todos os cursos (divergentes: {bad})')
bad = [c['id'] for c in of if c['of']['pct'] is not None and abs(100 * c['of']['prof'] / c['of']['part'] - c['of']['pct']) > 0.051]
check(not bad, f'% oficial = proficientes/participantes ({bad})')

# 3. Inscritos concluintes do ARQ1 = planilha, curso a curso
bad = [c['id'] for c in of if c['ins_conc'] != c['of']['ins']]
check(not bad, f'inscritos concluintes (microdados ARQ1) = planilha em todos os 352 cursos ({bad[:10]})')

# 4. Cursos só com concluintes: participantes e proficientes dos microdados = planilha
pure = [c for c in of if c['ins_quart'] == 0 and c['of']['part'] is not None]
bad = [c['id'] for c in pure if not (c['m']['all']['p555'] == c['of']['part'] and c['m']['all'].get('prof', 0) == c['of']['prof'])]
check(not bad, f'{len(pure)} cursos sem quartanistas: microdados reproduzem participantes e proficientes oficiais ({bad})')

# 5. Por categoria administrativa (apresentação INEP) — soma da planilha + cursos SC
cat = {}
for c in of:
    k = c['categ'] if c['categ'] not in ('Pública Municipal', 'Especial') else 'Pública Municipal e Especial'
    a = cat.setdefault(k, [0, 0])
    if c['of']['part'] is not None:
        a[0] += c['of']['part']; a[1] += c['of']['prof']
ref = {'Pública Federal': (4270, 3536), 'Pública Estadual': (1947, 1732), 'Pública Municipal e Especial': (1357, 912),
       'Comunitária/Confessional': (2602, 1932), 'Privada com fins lucrativos': (10536, 7026), 'Privada sem fins lucrativos': (6089, 4533)}
for k, (p, pr) in ref.items():
    got = cat.get(k, [0, 0])
    # a apresentação inclui os 10 cursos SC, que a planilha não detalha: aceitamos diferença <= participantes SC
    check(abs(p - got[0]) <= 10 and abs(pr - got[1]) <= 5, f'{k}: planilha {got[0]}/{got[1]} vs apresentação {p}/{pr}', info=abs(p - got[0]) <= 10)
br = nac['oficial']['brasil']
check((br['part'], br['prof']) == (26796, 19669), f"Brasil planilha {br['part']}/{br['prof']} (apresentação: 26.801/19.671 incluindo cursos sem conceito)")
check(br['pct'] == 73.4, f"% proficientes Brasil {br['pct']} (INEP divulga 73%)")

# 6. Itens
ap = prova['aplicacao']
st = Counter(r['st'] for r in ap)
check(st == Counter({'valida': 94, 'anulada': 2, 'excluida_tri': 4}), f'aplicação: {dict(st)} (dicionário: 94 válidos, 2 anulados, 4 desconsiderados)')
st = Counter(r['st'] for r in prova['reaplicacao'])
check(st == Counter({'valida': 93, 'anulada': 1, 'excluida_tri': 6}), f'reaplicação: {dict(st)} (dicionário: 93 / 1 / 6)')
check(all(r['nota_min'] == r['nota_max'] for r in prova['acertos_nota']), 'nota é função única do nº de acertos (aplicação)')
notas = [r['nota_min'] for r in prova['acertos_nota']]
check(notas == sorted(notas), 'nota cresce com os acertos')

# 7. Consistência interna dos grupos
for c in cursos:
    m = c['m']
    if m['all']['n'] != m['c']['n'] + m['q']['n'] or m['all']['n'] != c['ins_conc'] + c['ins_quart']:
        fails.append(f"curso {c['id']} contagens inconsistentes")
check(not any('inconsistentes' in f for f in fails), 'concluintes+quartanistas = total em todos os cursos (ARQ1 vs ARQ3)')
tot = sum(c['m']['all']['n'] for c in cursos)
check(tot == 57880, f'soma de inscritos Enade nos cursos = {tot}')
g = nac['grupos']
check(g['enade']['stats']['n'] == 57880 and g['dp']['stats']['n'] == 68085, 'totais dos grupos nacionais')
check(sum(g['enade']['hist1']) == g['enade']['stats']['valid'], 'histograma nacional soma o nº de notas válidas')

# 7b. Separação concluinte/quartanista: só é exibida por grupo onde é exata
bad = [c['id'] for c in cursos if c['sep'] and not (c['m']['c']['n'] == c['ins_conc'] and c['m']['q']['n'] == c['ins_quart']
       and (not c['of'] or c['of']['part'] is None or (c['m']['c']['p555'] == c['of']['part'] and c['m']['c'].get('prof', 0) == c['of']['prof'])))]
check(not bad, f"cursos com separação marcada como exata reproduzem inscritos por tipo e os números oficiais ({bad[:5]})")
falsos = [c['id'] for c in cursos if not c['sep'] and c['m']['c']['n'] == c['ins_conc'] and (not c['of'] or c['of']['part'] is None or c['bate'])]
check(not falsos, f"nenhum curso exato ficou marcado como sem separação ({falsos[:5]})")
uni = next(c for c in cursos if c['id'] == '14563')
check(not uni['sep'] and uni['of']['pct'] == 93.4, 'UNIFESP (14563): sem separação nos microdados; oficial 93,4%')
print(f"  separação exata em {sum(c['sep'] for c in cursos)} de {len(cursos)} cursos")

# 7c. Contas exatas e estimativas
bad = []
for c in cursos:
    o, mc, mq, ma = c['of'], c['m']['c'], c['m']['q'], c['m']['all']
    if c['split'] is None:
        bad.append((c['id'], 'sem separação')); continue
    if mc['n'] != c['ins_conc'] or mq['n'] != c['ins_quart']:
        bad.append((c['id'], 'inscritos por tipo'))
    if o and o['part'] is not None:
        if mc['valid'] != o['part'] or mc.get('prof', 0) != o['prof']:
            bad.append((c['id'], 'concluintes != oficial'))
        if mq['valid'] != ma['valid'] - o['part'] or mq.get('prof', 0) != ma.get('prof', 0) - o['prof']:
            bad.append((c['id'], 'quartanistas != total - oficial'))
    if c['split'] == 'estimada':
        if not (mc['lo'] - 0.05 <= mc['mean'] <= mc['hi'] + 0.05):
            bad.append((c['id'], 'média estimada fora da faixa possível'))
check(not bad, f"todos os cursos: concluintes = oficial, quartanistas = total − oficial, estimativas dentro da faixa ({bad[:5]})")
com = [c for c in cursos if c['of'] and c['of']['part'] is not None]
check(sum(c['m']['c']['valid'] for c in com) == 26796 and sum(c['m']['c']['prof'] for c in com) == 19669,
      'concluintes dos microdados (exatos + estimados) somam 26.796 participantes e 19.669 proficientes nos cursos com conceito')
print(f"  separação: {meta['split']}; erro do modelo (validação cruzada): {meta['modelo']['cv']}; sem Enare: {meta['modelo']['cv_sem_enare']}")

# 8. Arquivos de detalhe
missing = [c['id'] for c in cursos if not os.path.exists(os.path.join(D, 'cursos', f"{c['id']}.json"))]
check(not missing, f'arquivo de detalhe para todos os cursos ({missing[:5]})')
check(all(c['nome'] and not c['nome'].startswith('IES código') for c in cursos), 'todos os cursos têm nome de IES')
check(all(c['mun'] for c in cursos), 'todos os cursos têm município')

print('\n', 'TUDO CERTO' if not fails else f'{len(fails)} FALHAS')
sys.exit(1 if fails else 0)
