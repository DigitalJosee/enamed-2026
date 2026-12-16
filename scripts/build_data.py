"""
Gera os arquivos JSON do site a partir dos microdados oficiais do ENAMED 2026 (INEP)
e da planilha oficial "Conceito Enamed 2026".

Uso:  python scripts/build_data.py
Saída: site/data/*.json  e  site/data/cursos/<CO_CURSO>.json
"""
import json, math, os, re, sys
from collections import Counter, defaultdict
import numpy as np
import pandas as pd
import openpyxl
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estimate as EST

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DADOS = os.path.join(ROOT, 'DADOS')
LEIAME = os.path.join(ROOT, '1. LEIA-ME')
FONTES = os.path.join(ROOT, 'fontes_inep')
OUT = os.path.join(ROOT, 'site', 'data')
os.makedirs(os.path.join(OUT, 'cursos'), exist_ok=True)

PROF_CUT = 60.0          # nota >= 60 = proficiente (Nota Técnica 19/2025 e 40/2025)
CONC_LIMIT = 20271       # conclusão prevista até 1º semestre de 2027 => "concluinte" (aproximação)
MIN_PERFIL = 5           # distribuições de perfil só com >= 5 respondentes

AREAS = [
    ('Clínica Médica', 16), ('Pediatria', 16), ('Cirurgia Geral', 14),
    ('Ginecologia e Obstetrícia', 16), ('Medicina de Família e Comunidade', 15),
    ('Saúde Coletiva', 10), ('Saúde Mental', 10),
]


def rd(rel):
    return pd.read_csv(os.path.join(DADOS, rel), sep=';', encoding='utf-8-sig', dtype=str,
                       keep_default_na=False)


def num(s):
    return pd.to_numeric(s.replace({'': np.nan, '.': np.nan}).str.replace(',', '.'), errors='coerce')


def r1(x, d=1):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    return round(float(x), d)


NAN_FOUND = []


def clean(o, path=''):
    if isinstance(o, dict):
        return {k: clean(v, f'{path}.{k}') for k, v in o.items()}
    if isinstance(o, list):
        return [clean(v, f'{path}[{i}]') for i, v in enumerate(o)]
    if isinstance(o, float) and math.isnan(o):
        NAN_FOUND.append(path)
        return None
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return clean(float(o), path)
    return o


def dump(name, obj):
    obj = clean(obj, name)
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


# ---------------------------------------------------------------- dicionário
def parse_dictionary():
    wb = openpyxl.load_workbook(os.path.join(LEIAME, 'Dicionário_arquivos_variáveis_microdados_Enamed_2026.xlsx'))
    out = {}
    munis = {}
    for sheet, key in [('DICIONÁRIO DE VARIÁVEIS - ENADE', 'enade'), ('DICIONÁRIO DE VARIÁVEIS - DP', 'dp')]:
        ws = wb[sheet]
        cur = None
        d = {}
        for row in ws.iter_rows(values_only=True):
            name, tipo, tam, desc, cat = (list(row) + [None] * 5)[:5]
            if name and re.fullmatch(r'[A-Z0-9_]+', str(name).strip()) and tipo:
                cur = str(name).strip()
                d[cur] = {'desc': ' '.join(str(desc).split()), 'cats': {}}
                cats = [cat]
            elif name is None and cur and cat:
                cats = [cat]
            else:
                if name is not None:
                    cur = None
                continue
            for c in cats:
                for part in str(c).split('\n'):
                    m = re.match(r'^\s*([A-Z0-9*.]{1,2})\s*=\s*(.+?)\s*$', part)
                    if m:
                        d[cur]['cats'][m.group(1)] = m.group(2).rstrip('.') if m.group(1) != '.' else m.group(2)
        out[key] = d
    ws = wb['MUNICÍPIOS']
    for row in ws.iter_rows(values_only=True):
        row = list(row)
        if len(row) >= 4 and isinstance(row[1], (int, float)) or (len(row) >= 4 and str(row[1]).isdigit()):
            munis[str(int(row[1]))] = {'nome': str(row[2]).strip(), 'uf_nome': str(row[3]).strip()}
    return out, munis


DIC, MUNIS = parse_dictionary()
# sanity: categorias essenciais
assert DIC['enade']['QE_I03']['cats']['A'] == 'Branca', DIC['enade']['QE_I03']
assert DIC['enade']['QE_I18']['cats']['6'].startswith('Concordo totalmente')
assert len(MUNIS) > 200

UF_SIGLA = {'11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO', '21': 'MA', '22': 'PI',
            '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL', '28': 'SE', '29': 'BA', '31': 'MG', '32': 'ES',
            '33': 'RJ', '35': 'SP', '41': 'PR', '42': 'SC', '43': 'RS', '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF'}
REGIAO = {'1': 'Norte', '2': 'Nordeste', '3': 'Sudeste', '4': 'Sul', '5': 'Centro-Oeste'}
CATEG = {'1': 'Pública Federal', '2': 'Pública Estadual', '3': 'Pública Municipal', '4': 'Privada com fins lucrativos',
         '5': 'Privada sem fins lucrativos', '7': 'Especial', '8': 'Comunitária/Confessional'}
ORG = {'10020': 'Centro Universitário', '10022': 'Faculdade', '10028': 'Universidade'}

# ---------------------------------------------------------------- planilha oficial
of = pd.read_excel(os.path.join(FONTES, 'conceito_enamed_2026.xlsx'), dtype=str)
of = of[of['Ano'] == '2026'].copy()
of.columns = ['ano', 'co_area', 'area', 'grau', 'co_ies', 'nome_ies', 'sigla', 'org', 'categ', 'co_curso', 'modal',
              'co_mun', 'mun', 'uf', 'ins', 'part', 'prof', 'pct', 'conceito', 'cebas']
for c in ['ins', 'part', 'prof']:
    of[c] = pd.to_numeric(of[c])
of['pct'] = pd.to_numeric(of['pct'])
assert of.co_curso.is_unique and len(of) == 352
OF = of.set_index('co_curso')

# nomes de IES de cursos sem linha oficial (só quartanistas) — do Censo da Educação Superior 2024
ies_extra_path = os.path.join(FONTES, 'ies_extra.json')
IES_EXTRA = json.load(open(ies_extra_path, encoding='utf-8')) if os.path.exists(ies_extra_path) else {}
IES_OF = of.drop_duplicates('co_ies').set_index('co_ies')[['nome_ies', 'sigla', 'org', 'categ']].to_dict('index')

# ---------------------------------------------------------------- ENADE (concluintes + quartanistas)
a1 = rd('Enade/MICRODADOS_ENADE_2026_ARQ1.txt')
a3 = rd('Enade/MICRODADOS_ENADE_2026_ARQ3.txt')
assert len(a1) == len(a3) == 57880
a3['nt'] = num(a3.NT_GER)
a3['theta'] = num(a3.PROFICIENCIA)
# Presentes com resultado válido (555) e nota divulgada. 5 registros 555 vêm sem nota/vetores: cursos com
# apenas 1 participante válido, cujos resultados o INEP omite (Manual, seção 4 — LGPD).
a3['p555'] = a3.TP_PRES == '555'
a3['valid'] = a3.p555 & a3.nt.notna()
assert a3.loc[~a3.p555, 'nt'].isna().all()
assert (a3.p555 & a3.nt.isna()).sum() == 5
a3['ac'] = a3.NU_ANO_CURSO.astype(int) * 10 + a3.IN_SEMESTRE_CURSO.astype(int)
a3['grp'] = np.where(a3.ac <= CONC_LIMIT, 'c', 'q')
for i in range(1, 8):
    a3[f'a{i}'] = num(a3[f'QT_ACERTO_AREA_{i}'])
a3['aplic'] = a3.IN_REAPLICACAO == '0'
# sanity: área acertos <= máximo do dicionário (na aplicação)
for i, (nm, mx) in enumerate(AREAS, 1):
    assert a3.loc[a3.valid & a3.aplic, f'a{i}'].max() <= mx, (nm, a3[f'a{i}'].max())

cursos_info = a1.drop_duplicates('CO_CURSO').set_index('CO_CURSO')
tp_counts = a1.groupby(['CO_CURSO', 'TP_INSCRICAO']).size().unstack(fill_value=0)

# ---------------------------------------------------------------- separação concluinte/quartanista
# a3.wc = peso de "concluinte" de cada registro (1/0 quando se sabe; probabilidade quando estimado).
# split por curso: 'exata' (data de conclusão reproduz tudo), 'deducao' (contas exatas), 'estimada' (modelo).
AREAS_MAX = [mx for _, mx in AREAS]
a3['wc'] = np.nan
SPLIT, SPLIT_MOTIVO, BOUNDS = {}, {}, {}
grp_idx = a3.groupby('CO_CURSO').indices
for cid, ix in grp_idx.items():
    df = a3.iloc[ix]
    ins_c = int(tp_counts.loc[cid].get('1', 0)); ins_q = int(tp_counts.loc[cid].get('3', 0))
    o = OF.loc[cid] if cid in OF.index else None
    part = None if o is None or pd.isna(o.part) else int(o.part)
    prof = None if o is None or pd.isna(o.prof) else int(o.prof)
    pc = (df.grp == 'c')
    exata = (pc.sum() == ins_c and (~pc).sum() == ins_q and
             (part is None or (int((pc & df.p555).sum()) == part and int((pc & df.valid & (df.nt >= PROF_CUT)).sum()) == prof)))
    nv = int(df.valid.sum()); supp = df.p555 & df.nt.isna()
    w = None
    if exata:
        w = pc.astype(float).values; SPLIT[cid] = 'exata'
    elif ins_q == 0:
        w = np.ones(len(df)); SPLIT[cid] = 'deducao'; SPLIT_MOTIVO[cid] = 'O curso não tem quartanistas inscritos: todos os estudantes são concluintes.'
    elif ins_c == 0:
        w = np.zeros(len(df)); SPLIT[cid] = 'deducao'; SPLIT_MOTIVO[cid] = 'O curso não tem concluintes inscritos: todos os estudantes são quartanistas.'
    elif part is not None and part == nv:
        w = np.where(df.valid, 1.0, (ins_c - part) / max(1, len(df) - nv)); SPLIT[cid] = 'deducao'
        SPLIT_MOTIVO[cid] = f'O Inep registra {part} concluintes participantes, exatamente o nº de notas válidas do curso: todas as notas são de concluintes.'
    elif part is not None and part == 0:
        w = np.where(df.valid, 0.0, ins_c / max(1, len(df) - nv)); SPLIT[cid] = 'deducao'
        SPLIT_MOTIVO[cid] = 'O Inep registra 0 concluintes participantes: todas as notas válidas são de quartanistas.'
    elif part is None and int(supp.sum()) == ins_c and ins_c > 0:
        # curso sem conceito: o(s) concluinte(s) presente(s) teve(tiveram) a nota omitida pelo Inep (menos de 2 participantes válidos)
        w = supp.astype(float).values; SPLIT[cid] = 'deducao'
        SPLIT_MOTIVO[cid] = (f'Curso sem conceito com {ins_c} concluinte(s), cuja nota o Inep omite (menos de dois participantes válidos): '
                             'todas as notas divulgadas são de quartanistas.')
    elif part is not None:
        SPLIT[cid] = 'estimada'  # pesos calculados depois do modelo
    else:
        SPLIT[cid] = None
    if w is not None:
        a3.iloc[ix, a3.columns.get_loc('wc')] = w

# modelo: treinado nos alunos com nota dos cursos de separação exata
tr = a3[a3.valid & a3.CO_CURSO.map(lambda c: SPLIT.get(c) == 'exata')]
EST_X = EST.features(tr, AREAS_MAX)
EST_MODEL = EST.fit(EST_X, (tr.grp == 'c').astype(int).values)
EST_INFO = {'treino_alunos': int(len(tr)), 'treino_cursos': int(tr.CO_CURSO.nunique()), 'treino_concluintes': int((tr.grp == 'c').sum())}
_ytr = (tr.grp == 'c').astype(int).values
EST_INFO['cv'] = EST.cv_report(tr, AREAS_MAX, _ytr)
EST_INFO['cv_sem_enare'] = EST.cv_report(tr, AREAS_MAX, _ytr, hide_enare=True)
print('validação cruzada do modelo:', EST_INFO)
for cid, sp in SPLIT.items():
    if sp != 'estimada':
        continue
    ix = grp_idx[cid]; df = a3.iloc[ix]
    o = OF.loc[cid]; part, prof = int(o.part), int(o.prof)
    ins_c = int(tp_counts.loc[cid].get('1', 0))
    vm = df.valid.values
    nt = df.nt.values[vm]
    k_hi, k_lo = prof, part - prof
    assert k_hi <= (nt >= PROF_CUT).sum() and k_lo <= (nt < PROF_CUT).sum(), cid
    lg = EST_MODEL.decision_function(EST.features(df[vm], AREAS_MAX).values)
    pv = EST.constrained(lg, nt, k_hi, k_lo)
    nonv = len(df) - vm.sum()
    assert 0 <= ins_c - part <= nonv, cid
    w = np.full(len(df), (ins_c - part) / nonv if nonv else 0.0)
    w[vm] = pv
    a3.iloc[ix, a3.columns.get_loc('wc')] = w
    BOUNDS[cid] = EST.bounds(nt, k_hi, k_lo)
assert a3.wc.notna().sum() == sum(len(grp_idx[c]) for c, sp in SPLIT.items() if sp)
a3['wq'] = 1 - a3.wc

# ---------------------------------------------------------------- demais participantes
d1 = rd('Público Geral/MICRODADOS_DEMAIS_PART_2026_ARQ1.txt')
d1['nt'] = num(d1.NT_GER)
d1['p555'] = d1.TP_PRES == '555'
d1['valid'] = d1.p555 & d1.nt.notna()
assert d1.valid.sum() == d1.p555.sum()
d1['aplic'] = d1.IN_REAPLICACAO == '0'
for i in range(1, 8):
    d1[f'a{i}'] = num(d1[f'QT_ACERTO_AREA_{i}'])


# ---------------------------------------------------------------- funções de agregação
def wcount(x):
    x = float(x)
    return int(round(x)) if abs(x - round(x)) < 1e-6 else round(x, 1)


def score_stats(df, wcol=None):
    """Estatísticas de nota. Com wcol, cada registro pesa df[wcol] (peso fracionário = estimativa)."""
    if wcol is None or ((df[wcol] == 0) | (df[wcol] == 1)).all():
        if wcol is not None:
            df = df[df[wcol] == 1]
        v = df[df.valid]
        n = int(len(df)); nv = int(len(v))
        res = {'n': n, 'valid': nv, 'p555': int(df.p555.sum()), 'aus': int((df.TP_PRES == '222').sum()),
               'elim': int((df.TP_PRES == '334').sum())}
        if nv:
            x = v.nt.values
            res.update({'mean': r1(x.mean()), 'median': r1(float(np.median(x))), 'sd': r1(x.std(ddof=1)) if nv > 1 else None,
                        'p25': r1(float(np.percentile(x, 25))), 'p75': r1(float(np.percentile(x, 75))),
                        'min': r1(x.min()), 'max': r1(x.max()),
                        'prof': int((x >= PROF_CUT).sum()), 'pct': r1(100 * (x >= PROF_CUT).mean())})
        return res
    w = df[wcol].values
    vm = df.valid.values
    x, wv = df.nt.values[vm], w[vm]
    res = {'n': wcount(w.sum()), 'valid': wcount(wv.sum()), 'p555': wcount(w[df.p555.values].sum()),
           'aus': None, 'elim': None, 'est': True}
    if wv.sum() > 0:
        m = (x * wv).sum() / wv.sum()
        res.update({'mean': r1(m), 'median': r1(EST.wquant(x, wv, .5)),
                    'sd': r1(math.sqrt((wv * (x - m) ** 2).sum() / wv.sum())),
                    'p25': r1(EST.wquant(x, wv, .25)), 'p75': r1(EST.wquant(x, wv, .75)),
                    'min': None, 'max': None,
                    'prof': wcount(wv[x >= PROF_CUT].sum()), 'pct': r1(100 * wv[x >= PROF_CUT].sum() / wv.sum())})
    return res


def hist(x, width, lo=0, hi=100, w=None):
    bins = np.arange(lo, hi + width, width)
    h, _ = np.histogram(np.clip(x, lo, hi - 1e-9), bins=bins, weights=w)
    return [int(v) for v in h] if w is None else [round(float(v), 2) for v in h]


def areas(df, wcol=None):
    v = df[df.valid & df.aplic]
    w = v[wcol].values if wcol else np.ones(len(v))
    if not len(v) or w.sum() <= 0:
        return None
    return [r1(100 * (v[f'a{i}'].values * w).sum() / w.sum() / mx) for i, (nm, mx) in enumerate(AREAS, 1)]


def cat_counts(series, multi=False):
    s = series[series != '']
    if multi:
        c = Counter()
        n = 0
        for val in s:
            if val in ('.', ''):
                c['.'] += 1
                continue
            n += 1
            opts = {o.strip() for o in val.split(',') if o.strip()}
            assert all(re.fullmatch(r'[A-Z]', o) for o in opts), val
            for ch in opts:
                c[ch] += 1
        return dict(c), n
    c = series.value_counts().to_dict()
    return {k: int(v) for k, v in c.items()}, int((series != '.').sum())


# ---------------------------------------------------------------- itens da prova
par = rd('microdados2026_parametros_itens.txt')
for c in ['PARAMETRO_B', 'COR_BISSERIAL', 'INFIT', 'OUTFIT']:
    par[c] = num(par[c])
gab = {c: a3[a3.CO_CADERNO == c].DS_VT_GAB_OBJ.iloc[0] for c in '6789'}
for c in '6789':
    assert a3[a3.CO_CADERNO == c].DS_VT_GAB_OBJ.nunique() == 1


def item_table(reap):
    c1, c2 = ('6', '7') if reap == '0' else ('8', '9')
    p = par[par.IN_REAPLICACAO == reap]
    rows = []
    m = {int(a): int(b) for a, b in zip(p.NU_ITEM_PROVA_1, p.NU_ITEM_PROVA_2)}
    pi = p.set_index(p.NU_ITEM_PROVA_1.astype(int))
    for pos1 in range(1, 101):
        g1 = gab[c1][pos1 - 1]
        if pos1 in m:
            pos2 = m[pos1]
            assert gab[c2][pos2 - 1] == g1
            r = pi.loc[pos1]
            st = 'valida' if r.ITEM_MANTIDO == '1' else 'excluida_tri'
            rows.append({'p1': pos1, 'p2': pos2, 'gab': g1, 'st': st, 'b': r1(r.PARAMETRO_B, 3),
                         'bis': r1(r.COR_BISSERIAL, 3), 'infit': r1(r.INFIT, 3), 'outfit': r1(r.OUTFIT, 3)})
        else:
            assert g1 == '6', (reap, pos1, g1)
            rows.append({'p1': pos1, 'p2': None, 'gab': '6', 'st': 'anulada', 'b': None, 'bis': None, 'infit': None, 'outfit': None})
    # posição no caderno 2 das anuladas: posições que sobram com '6'
    used2 = {r['p2'] for r in rows if r['p2']}
    rest2 = [i + 1 for i in range(100) if (i + 1) not in used2]
    assert all(gab[c2][i - 1] == '6' for i in rest2) and len(rest2) == sum(r['st'] == 'anulada' for r in rows)
    an = [r for r in rows if r['st'] == 'anulada']
    if len(an) == 1:
        an[0]['p2'] = rest2[0]
    return rows, m


ITEMS_AP, MAP_AP = item_table('0')
ITEMS_RE, MAP_RE = item_table('1')


def item_stats(df, reap='0', wcol=None):
    """% de acerto e distribuição de respostas por item (posição no caderno 1), só presentes com resultado válido."""
    c1, c2 = ('6', '7') if reap == '0' else ('8', '9')
    mp = MAP_AP if reap == '0' else MAP_RE
    v = df[df.valid & (df.IN_REAPLICACAO == reap)]
    if wcol:
        v = v[v[wcol] > 0]
    out = {}
    if not len(v):
        return None, 0
    A1 = v[v.CO_CADERNO == c1]
    A2 = v[v.CO_CADERNO == c2]
    W = np.concatenate([A1[wcol].values, A2[wcol].values]) if wcol else np.ones(len(A1) + len(A2))
    frac = not ((W == 1).all())

    def mat(s):
        return np.array([list(x) for x in s.values]) if len(s) else np.empty((0, 100), dtype='<U1')
    E1, E2, C1, C2 = mat(A1.DS_VT_ESC_OBJ), mat(A2.DS_VT_ESC_OBJ), mat(A1.DS_VT_ACE_OBJ), mat(A2.DS_VT_ACE_OBJ)
    for p1, p2 in mp.items():
        esc = np.concatenate([E1[:, p1 - 1], E2[:, p2 - 1]])
        ace = np.concatenate([C1[:, p1 - 1], C2[:, p2 - 1]])
        n = len(esc)
        g = gab[c1][p1 - 1]
        hit = esc == g   # marcou o gabarito (vale também para itens excluídos pela TRI, marcados '8' no vetor de acertos)
        if n and set(np.unique(ace)) <= {'0', '1'}:
            assert (hit == (ace == '1')).all(), ('vetor de acerto difere do gabarito', reap, p1)
        if not frac:
            cnt = Counter(esc.tolist())
            out[p1] = {'n': n, 'ac': r1(100 * hit.mean()) if n else None,
                       'esc': {k: int(cnt.get(k, 0)) for k in ['A', 'B', 'C', 'D', '.', '*']}}
        else:
            out[p1] = {'n': round(float(W.sum()), 1), 'ac': r1(100 * (hit * W).sum() / W.sum()),
                       'esc': {k: round(float(W[esc == k].sum()), 1) for k in ['A', 'B', 'C', 'D', '.', '*']}}
    return out, (len(v) if not frac else round(float(W.sum()), 1))


# ---------------------------------------------------------------- tabela acertos -> nota
def acertos_nota():
    v = pd.concat([a3[a3.valid & a3.aplic][['DS_VT_ACE_OBJ', 'nt', 'CO_CADERNO']],
                   d1[d1.valid & d1.aplic][['DS_VT_ACE_OBJ', 'nt', 'CO_CADERNO']]])
    v = v.assign(k=v.DS_VT_ACE_OBJ.str.count('1'))
    g = v.groupby('k').nt.agg(['min', 'max', 'size'])
    return [{'acertos': int(k), 'nota_min': r1(r['min']), 'nota_max': r1(r['max']), 'n': int(r['size'])} for k, r in g.iterrows()]


ACERTOS_NOTA = acertos_nota()
n_validos = sum(1 for r in ITEMS_AP if r['st'] == 'valida')
# nota é função dos acertos nos itens válidos: checar unicidade
assert all(r['nota_min'] == r['nota_max'] for r in ACERTOS_NOTA), 'nota não é função única dos acertos'

# ---------------------------------------------------------------- questionários (por curso)
QE_FILES = {f'QE_I{n:02d}': f'Enade/MICRODADOS_ENADE_2026_ARQ{n + 6}.txt' for n in range(1, 18)}
MULTI = {'QE_I04', 'QE_I16'}
qe = {}
for var, f in QE_FILES.items():
    df = rd(f)
    assert var in df.columns
    qe[var] = df
a2 = rd('Enade/MICRODADOS_ENADE_2026_ARQ2.txt')
a4 = rd('Enade/MICRODADOS_ENADE_2026_ARQ4.txt')
a5 = rd('Enade/MICRODADOS_ENADE_2026_ARQ5.txt')
a6 = rd('Enade/MICRODADOS_ENADE_2026_ARQ6.txt')
a6['idade'] = num(a6.NU_IDADE)
SCALE_VARS = [f'QE_I{n}' for n in range(18, 57)]
REC_VARS = ['QE_I57', 'QE_I58']
RS_VARS = [f'CO_RS_I{n}' for n in range(1, 10)]


def scale_summary(df):
    res = {}
    for v in SCALE_VARS:
        s = df[v]
        cnt = s.value_counts().to_dict()
        x = pd.to_numeric(s[s.isin(list('123456'))])
        res[v] = {'n': int(len(x)), 'mean': r1(x.mean(), 2) if len(x) else None,
                  'c': {k: int(cnt.get(k, 0)) for k in ['1', '2', '3', '4', '5', '6', '7', '8', '.']}}
    for v in REC_VARS:
        x = pd.to_numeric(df[v][df[v] != '.'], errors='coerce').dropna()
        if len(x):
            prom = (x >= 9).mean(); det = (x <= 6).mean()
            res[v] = {'n': int(len(x)), 'mean': r1(x.mean(), 2), 'nps': r1(100 * (prom - det)),
                      'dist': [int((x == k).sum()) for k in range(11)]}
        else:
            res[v] = {'n': 0}
    return res


def perfil(curso_mask_fn):
    """curso_mask_fn(df) -> boolean mask"""
    out = {}
    for var, df in qe.items():
        sub = df[curso_mask_fn(df)][var]
        c, n = cat_counts(sub, var in MULTI)
        out[var] = {'n': n, 'c': c}
    s = a5[curso_mask_fn(a5)].TP_SEXO
    out['TP_SEXO'] = {'n': int(len(s)), 'c': {k: int(v) for k, v in s.value_counts().items()}}
    idade = a6[curso_mask_fn(a6)].idade.dropna()
    out['NU_IDADE'] = {'n': int(len(idade)), 'mean': r1(idade.mean()), 'median': r1(idade.median()),
                       'faixas': [int(((idade >= lo) & (idade <= hi)).sum()) for lo, hi in
                                  [(0, 22), (23, 24), (25, 26), (27, 29), (30, 34), (35, 200)]]}
    sub2 = a2[curso_mask_fn(a2)]
    out['CO_TURNO_GRADUACAO'] = {'n': int(len(sub2)), 'c': {k: int(v) for k, v in sub2.CO_TURNO_GRADUACAO.value_counts().items()}}
    ing = pd.to_numeric(sub2.ANO_IN_GRAD, errors='coerce')
    out['ANO_IN_GRAD'] = {'n': int(ing.notna().sum()), 'c': {str(int(k)): int(v) for k, v in ing.value_counts().sort_index().items()}}
    return out


def percepcao(df):
    v = df[df.valid]
    return {var: {k: int(c) for k, c in v[var].value_counts().items()} for var in RS_VARS}


# ---------------------------------------------------------------- nacional
def group_block(df, wcol=None):
    v = df[df.valid]
    return {'stats': score_stats(df, wcol), 'hist1': hist(v.nt.values, 1, w=v[wcol].values if wcol else None), 'areas': areas(df, wcol)}


nat_items_conc, _ = item_stats(a3, wcol='wc')
nat_items_all, _ = item_stats(a3)
nat_items_dp, _ = item_stats(d1)
it_ap = []
for r in ITEMS_AP:
    rr = dict(r)
    p = r['p1']
    for key, src in [('enade', nat_items_all), ('conc', nat_items_conc), ('dp', nat_items_dp)]:
        if p in src:
            rr[key] = src[p]
    it_ap.append(rr)
nat_items_re, _ = item_stats(pd.concat([a3, d1]), '1')
it_re = []
for r in ITEMS_RE:
    rr = dict(r)
    if r['p1'] in nat_items_re:
        rr['todos'] = nat_items_re[r['p1']]
    it_re.append(rr)

# percentis (para a calculadora "onde minha nota fica")
def cdf(x, w=None):
    grid = np.round(np.arange(0, 100.05, 0.1), 1)
    o = np.argsort(x, kind='stable'); x = x[o]
    if w is None:
        return [int(np.searchsorted(x, g - 1e-9, side='left')) for g in grid]  # nº de pessoas com nota < g
    cw = np.concatenate([[0.0], np.cumsum(w[o])])
    return [round(float(cw[np.searchsorted(x, g - 1e-9, side='left')]), 1) for g in grid]  # soma dos pesos com nota < g


nacional = {
    'grupos': {
        'conc': group_block(a3, 'wc'),
        'quart': group_block(a3, 'wq'),
        'enade': group_block(a3),
        'dp': group_block(d1),
    },
    'cdf': {
        'conc': cdf(a3[a3.valid].nt.values, a3[a3.valid].wc.values),
        'quart': cdf(a3[a3.valid].nt.values, a3[a3.valid].wq.values),
        'dp': cdf(d1[d1.valid].nt.values),
        'todos': cdf(np.concatenate([a3[a3.valid].nt.values, d1[d1.valid].nt.values])),
    },
    'inscricao': {k: int(v) for k, v in a1.TP_INSCRICAO.value_counts().items()} | {'2': int(len(d1))},
    'reaplicacao': {'enade': int((~a3.aplic).sum()), 'dp': int((~d1.aplic).sum())},
    'enare_optin': {'sim': int((a3.IN_USO_ENARE == '1').sum()), 'total': int(len(a3))},
    'perfil_enade': perfil(lambda df: pd.Series(True, index=df.index)),
    'avaliacao_curso': scale_summary(a4),
    'percepcao': {'enade': percepcao(a3), 'dp': percepcao(d1)},
}
# perfil demais participantes
dp_perfil = {}
dp_s = rd('Público Geral/MICRODADOS_DEMAIS_PART_2026_ARQ2.txt')
dp_i = rd('Público Geral/MICRODADOS_DEMAIS_PART_2026_ARQ3.txt')
dp_perfil['TP_SEXO'] = {'n': int(len(dp_s)), 'c': {k: int(v) for k, v in dp_s.TP_SEXO.value_counts().items()}}
ii = num(dp_i.NU_IDADE).dropna()
dp_perfil['NU_IDADE'] = {'n': int(len(ii)), 'mean': r1(ii.mean()), 'median': r1(ii.median()),
                         'faixas': [int(((ii >= lo) & (ii <= hi)).sum()) for lo, hi in [(0, 24), (25, 26), (27, 29), (30, 34), (35, 39), (40, 200)]]}
for n in range(1, 11):
    var = f'NU_QUESTAO_{n:02d}'
    df = rd(f'Público Geral/MICRODADOS_DEMAIS_PART_2026_ARQ{n + 3}.txt')
    c, nn = cat_counts(df[var], var == 'NU_QUESTAO_04')
    dp_perfil[var] = {'n': nn, 'c': c}
nacional['perfil_dp'] = dp_perfil

# ---------------------------------------------------------------- cursos
course_ids = sorted(cursos_info.index, key=int)
idx3 = a3.groupby('CO_CURSO').indices
idx4 = a4.groupby('CO_CURSO').indices
cursos = []
for cid in course_ids:
    info = cursos_info.loc[cid]
    o = OF.loc[cid] if cid in OF.index else None
    ies = info.CO_IES
    if o is not None:
        nome, sigla, org, categ = o.nome_ies, o.sigla, o.org, o.categ
        assert o.co_ies == ies and o.co_mun == info.CO_MUNIC_CURSO
        fonte_nome = 'conceito'
    elif ies in IES_OF:
        nome, sigla = IES_OF[ies]['nome_ies'], IES_OF[ies]['sigla']
        org, categ = ORG[info.CO_ORGACAD], CATEG[info.CO_CATEGAD]
        fonte_nome = 'conceito_ies'
    elif ies in IES_EXTRA:
        nome, sigla = IES_EXTRA[ies]['nome'], IES_EXTRA[ies].get('sigla') or ''
        org, categ = ORG[info.CO_ORGACAD], CATEG[info.CO_CATEGAD]
        fonte_nome = 'censo'
    else:
        nome, sigla = f'IES código {ies} (nome não divulgado nas bases oficiais usadas)', ''
        org, categ = ORG[info.CO_ORGACAD], CATEG[info.CO_CATEGAD]
        fonte_nome = None
    org = 'Centro Universitário' if org == 'Centro Universitario' else org
    mun = MUNIS.get(info.CO_MUNIC_CURSO, {}).get('nome')
    if o is not None:
        assert o.mun == mun, (cid, o.mun, mun)
    df = a3.iloc[idx3[cid]]
    ins_c0 = int(tp_counts.loc[cid].get('1', 0)); ins_q0 = int(tp_counts.loc[cid].get('3', 0))
    st_all = score_stats(df)
    split = SPLIT.get(cid)
    st_c, st_q = (score_stats(df, 'wc'), score_stats(df, 'wq')) if split else ({'n': ins_c0, 'valid': None}, {'n': ins_q0, 'valid': None})
    if split == 'estimada':
        st_c['lo'], st_c['hi'] = [r1(b) for b in BOUNDS[cid]]
    ins_c, ins_q = ins_c0, ins_q0
    oficial = None
    if o is not None:
        oficial = {'ins': int(o.ins), 'part': None if pd.isna(o.part) else int(o.part),
                   'prof': None if pd.isna(o.prof) else int(o.prof),
                   'pct': None if pd.isna(o.pct) else round(100 * float(o.pct), 1),
                   'conceito': o.conceito, 'cebas': o.cebas}
    # a aproximação por data de conclusão reproduz as contagens oficiais?
    st_px = score_stats(df[df.grp == 'c'])
    bate = None
    if oficial and oficial['part'] is not None:
        bate = (st_px['n'] == oficial['ins'] and st_px['p555'] == oficial['part'] and st_px.get('prof', 0) == oficial['prof'])
    elif oficial:
        bate = st_px['n'] == oficial['ins']
    assert (split == 'exata') == bool(st_px['n'] == ins_c and (bate is None or bate)), cid
    c = {
        'id': cid, 'ies': ies, 'nome': nome, 'sigla': sigla, 'org': org, 'categ': categ,
        'rede': 'Pública' if categ.startswith('Pública') else ('Especial' if categ == 'Especial' else 'Privada'),
        'mun': mun, 'co_mun': info.CO_MUNIC_CURSO, 'uf': UF_SIGLA[info.CO_UF_CURSO], 'reg': REGIAO[info.CO_REGIAO_CURSO],
        'fonte_nome': fonte_nome,
        'ins_conc': ins_c, 'ins_quart': ins_q,
        'of': oficial,
        'm': {'all': st_all, 'c': st_c, 'q': st_q}, 'bate': bate,
        # separação concluinte/quartanista: 'exata' | 'deducao' | 'estimada' | None
        'split': split, 'split_motivo': SPLIT_MOTIVO.get(cid),
        'sep': split in ('exata', 'deducao'),
        'enare': int((df.IN_USO_ENARE == '1').sum()),
    }
    cursos.append(c)

    # --------- detalhe do curso
    det = {'id': cid}
    dv = df[df.valid]
    det['hist'] = {g: (hist(dv.nt.values, 5, w=dv[wc].values) if split else None) for g, wc in [('c', 'wc'), ('q', 'wq')]}
    det['hist']['all'] = hist(dv.nt.values, 5)
    det['areas'] = {g: (areas(df, wc) if split else None) for g, wc in [('c', 'wc'), ('q', 'wq')]}
    det['areas']['all'] = areas(df)
    ist, nv = item_stats(df, wcol='wc') if split else (None, 0)
    det['itens_c'] = {str(k): v['ac'] for k, v in ist.items()} if ist else None
    det['itens_c_n'] = nv
    ist, nv = item_stats(df)
    det['itens_all'] = {str(k): v['ac'] for k, v in ist.items()} if ist else None
    det['itens_all_n'] = nv
    det['conclusao'] = {str(k): int(v) for k, v in df.ac.value_counts().sort_index().items()}
    det['percepcao'] = percepcao(df)
    sub4 = a4.iloc[idx4[cid]] if cid in idx4 else a4.iloc[0:0]
    det['avaliacao'] = scale_summary(sub4) if len(sub4) else None
    pf = perfil(lambda d, cid=cid: d.CO_CURSO == cid)
    for k, v in pf.items():
        if v.get('n', 0) < MIN_PERFIL:
            pf[k] = {'n': v.get('n', 0), 'suprimido': True}
    det['perfil'] = pf
    with open(os.path.join(OUT, 'cursos', f'{cid}.json'), 'w', encoding='utf-8') as f:
        json.dump(det, f, ensure_ascii=False, separators=(',', ':'), allow_nan=False)

# ---------------------------------------------------------------- agregados oficiais (planilha)
def agg_oficial(keyfn):
    acc = defaultdict(lambda: {'cursos': 0, 'com_conceito': 0, 'ins': 0, 'part': 0, 'prof': 0, 'conceitos': Counter()})
    for c in cursos:
        if not c['of']:
            continue
        k = keyfn(c)
        a = acc[k]
        a['cursos'] += 1
        a['ins'] += c['of']['ins']
        if c['of']['part'] is not None:
            a['com_conceito'] += 1
            a['part'] += c['of']['part']; a['prof'] += c['of']['prof']
        a['conceitos'][c['of']['conceito']] += 1
    out = {}
    for k, a in acc.items():
        a['pct'] = r1(100 * a['prof'] / a['part']) if a['part'] else None
        a['conceitos'] = dict(a['conceitos'])
        out[k] = a
    return out


nacional['oficial'] = {
    'brasil': agg_oficial(lambda c: 'Brasil')['Brasil'],
    'uf': agg_oficial(lambda c: c['uf']),
    'regiao': agg_oficial(lambda c: c['reg']),
    'categ': agg_oficial(lambda c: c['categ']),
    'org': agg_oficial(lambda c: c['org']),
}

meta = {
    'gerado_em': pd.Timestamp.now().strftime('%Y-%m-%d %H:%M'),
    'prof_cut': PROF_CUT, 'conc_limit': CONC_LIMIT, 'min_perfil': MIN_PERFIL,
    'areas': [{'nome': n, 'max': m} for n, m in AREAS],
    'n_cursos_micro': len(cursos), 'n_cursos_oficial': int(len(of)),
    'n_bate': int(sum(1 for c in cursos if c['bate'])),
    'n_sep': int(sum(1 for c in cursos if c['sep'])),
    'split': dict(Counter(str(c['split']) for c in cursos)),
    'modelo': EST_INFO,
    'itens_validos_aplic': n_validos,
}
labels = {'enade': DIC['enade'], 'dp': DIC['dp']}

dump('cursos.json', cursos)
dump('nacional.json', nacional)
dump('prova.json', {'aplicacao': it_ap, 'reaplicacao': it_re, 'acertos_nota': ACERTOS_NOTA})
dump('meta.json', meta)
dump('labels.json', labels)
print('ok', len(cursos), 'cursos;', meta)
print('NaN->null em', len(NAN_FOUND), 'campos; exemplos:', sorted(set(re.sub(r'\[\d+\]', '[]', p) for p in NAN_FOUND))[:20])
