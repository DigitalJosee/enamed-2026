"""Estimativa da separação concluinte/quartanista nos cursos em que os microdados não a permitem.

Ideia: o arquivo de notas não traz o tipo de inscrição. Nos cursos em que a data de conclusão
reproduz exatamente os números oficiais, sabemos quem é concluinte. Com esses alunos, treinamos
uma regressão logística que dá a cada estudante uma chance de ser concluinte a partir do que está
no próprio registro de notas (nota, acertos por área, opção pelo Enare, reaplicação, respostas do
questionário de percepção). A data de conclusão fica de fora: é justamente o dado que falha
nesses cursos.

Nos cursos a estimar, as chances são ajustadas para respeitar o que é exato: o nº de concluintes
com nota >= 60 (proficientes oficiais) e com nota < 60 (participantes - proficientes). O ajuste é
um deslocamento do logit em cada um dos dois estratos, de modo que a soma das probabilidades seja
exatamente a contagem oficial. O resultado é um peso por estudante (probabilidade de ser
concluinte); médias, distribuições e acertos estimados são médias ponderadas.
"""
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

PROF_CUT = 60.0
RS = [f'CO_RS_I{i}' for i in range(1, 10)]


def features(df, areas_max):
    """Matriz de atributos por estudante (só alunos com nota válida)."""
    X = pd.DataFrame(index=df.index)
    nt = df.nt.values
    X['nt'] = (nt - 60) / 10
    X['nt2'] = X.nt ** 2
    X['reap'] = (~df.aplic).astype(float)
    tot = sum(df[f'a{i}'] for i in range(1, 8)).replace(0, np.nan)
    for i, mx in enumerate(areas_max, 1):
        # perfil de acertos entre as áreas (proporção do total de acertos), separado por aplicação
        share = (df[f'a{i}'] / tot).fillna(0)
        X[f'sh{i}'] = share * df.aplic
        X[f'shr{i}'] = share * (~df.aplic)
    X['enare'] = (df.IN_USO_ENARE == '1').astype(float)
    for c in RS:
        for v in 'ABCDE':
            X[f'{c}_{v}'] = (df[c] == v).astype(float)
    return X


def fit(X, y):
    m = LogisticRegression(C=1.0, max_iter=2000)
    m.fit(X.values, y)
    return m


def _offset(logits, k):
    """Deslocamento d tal que sum(sigmoid(logits + d)) == k (0 < k < n)."""
    lo, hi = -50.0, 50.0
    for _ in range(200):
        mid = (lo + hi) / 2
        s = (1 / (1 + np.exp(-(logits + mid)))).sum()
        if s < k:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def constrained(logits, nt, k_hi, k_lo):
    """Probabilidades de ser concluinte, com soma exata k_hi entre nota>=60 e k_lo entre nota<60."""
    p = np.zeros(len(nt))
    for mask, k in [(nt >= PROF_CUT, k_hi), (nt < PROF_CUT, k_lo)]:
        n = int(mask.sum())
        assert 0 <= k <= n, (k, n)
        if k == 0:
            p[mask] = 0.0
        elif k == n:
            p[mask] = 1.0
        else:
            lg = logits[mask]
            p[mask] = 1 / (1 + np.exp(-(lg + _offset(lg, k))))
    return p


def wmean(x, w):
    return float((x * w).sum() / w.sum()) if w.sum() > 0 else None


def wquant(x, w, q):
    if w.sum() <= 0:
        return None
    o = np.argsort(x)
    x, w = x[o], w[o]
    cw = np.cumsum(w) / w.sum()
    return float(x[np.searchsorted(cw, q)])


def bounds(nt, k_hi, k_lo):
    """Menor e maior média possível dos concluintes, dadas as contagens exatas."""
    hi = np.sort(nt[nt >= PROF_CUT]); lo = np.sort(nt[nt < PROF_CUT])
    n = k_hi + k_lo
    if n == 0:
        return None, None
    mn = (hi[:k_hi].sum() + lo[:k_lo].sum()) / n
    mx = (hi[len(hi) - k_hi:].sum() + lo[len(lo) - k_lo:].sum()) / n
    return float(mn), float(mx)


def cv_report(df, areas_max, y, folds=5, hide_enare=False):
    """Validação cruzada por curso: erro da média estimada de concluintes e quartanistas em cursos de resposta conhecida.
    hide_enare=True apaga a opção pelo Enare nos cursos de teste (cenário pessimista)."""
    from sklearn.model_selection import GroupKFold
    X = features(df, areas_max)
    g = df.CO_CURSO.values
    lg = np.zeros(len(df))
    Xt = X.copy()
    if hide_enare:
        Xt['enare'] = 0.0
    for tr, te in GroupKFold(folds).split(X, y, g):
        m = fit(X.iloc[tr], y[tr])
        lg[te] = m.decision_function(Xt.iloc[te].values)
    ec, eq = [], []
    nt_all = df.nt.values
    for cid in np.unique(g):
        mk = g == cid
        nt, yy = nt_all[mk], y[mk]
        if yy.sum() < 5 or (1 - yy).sum() < 5:
            continue
        p = constrained(lg[mk], nt, int(((nt >= PROF_CUT) & (yy == 1)).sum()), int(((nt < PROF_CUT) & (yy == 1)).sum()))
        ec.append(abs(wmean(nt, p) - nt[yy == 1].mean()))
        eq.append(abs(wmean(nt, 1 - p) - nt[yy == 0].mean()))
    ec, eq = np.array(ec), np.array(eq)
    r = lambda v: round(float(v), 2)
    return {'cursos': int(len(ec)),
            'conc': {'mae': r(ec.mean()), 'p90': r(np.quantile(ec, .9)), 'max': r(ec.max())},
            'quart': {'mae': r(eq.mean()), 'p90': r(np.quantile(eq, .9)), 'max': r(eq.max())}}
