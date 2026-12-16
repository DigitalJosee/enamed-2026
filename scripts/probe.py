import pandas as pd
B='C:/Users/josep/Desktop/microdados_enamed_2026/DADOS/'
def rd(p): return pd.read_csv(B+p,sep=';',encoding='utf-8-sig',dtype=str,keep_default_na=False)
a1=rd('Enade/MICRODADOS_ENADE_2026_ARQ1.txt'); a3=rd('Enade/MICRODADOS_ENADE_2026_ARQ3.txt')
of=pd.read_excel('C:/Users/josep/Desktop/microdados_enamed_2026/fontes_inep/conceito_enamed_2026.xlsx',dtype=str).dropna(subset=['Código do Curso'])
of=of[of['Ano']=='2026']
print(len(of), of.columns.tolist())
for c in ['Nº de Concluintes Inscritos','Nº  de Concluintes Participantes','Total de Concluinte  Igual ou Acima do Padrão']: of[c]=pd.to_numeric(of[c])
print(of[['Nº de Concluintes Inscritos','Nº  de Concluintes Participantes','Total de Concluinte  Igual ou Acima do Padrão']].sum())
print(of['Conceito Enade (Faixa)'].value_counts())
c1=a1[a1.TP_INSCRICAO=='1'].groupby('CO_CURSO').size()
o=of.set_index('Código do Curso')
j=o.join(c1.rename('arq1_conc'),how='outer')
print('ins==arq1', (j['Nº de Concluintes Inscritos']==j.arq1_conc).sum(), 'of', len(j)); print(j[j['Nº de Concluintes Inscritos']!=j.arq1_conc][['Nº de Concluintes Inscritos','arq1_conc','Conceito Enade (Faixa)']].head(40))
a3['nt']=pd.to_numeric(a3.NT_GER.str.replace(',','.'),errors='coerce')
a3['ac']=a3.NU_ANO_CURSO.astype(int)*10+a3.IN_SEMESTRE_CURSO.astype(int)
for lim in [20262,20271,20272]:
  s=a3[(a3.ac<=lim)]
  g=s.groupby('CO_CURSO').agg(n=('TP_PRES','size'),p=('TP_PRES',lambda x:(x=='555').sum()),prof=('nt',lambda x:(x>=60).sum()))
  k=o.join(g)
  print(lim,'ins',(k.n==k['Nº de Concluintes Inscritos']).sum(),'part',(k.p==k['Nº  de Concluintes Participantes']).sum(),'prof',(k.prof==k['Total de Concluinte  Igual ou Acima do Padrão']).sum())
print('---')
q1=a1[a1.TP_INSCRICAO=='3'].groupby('CO_CURSO').size()
print('cursos com quartanista',len(q1),'com concluinte',len(c1),'ambos',len(set(q1.index)&set(c1.index)), 'so conc', len(set(c1.index)-set(q1.index)))
s=a3[a3.ac<=20271]; print('n ac<=20271',len(s))
g=s.groupby('CO_CURSO').agg(n=('TP_PRES','size'),p=('TP_PRES',lambda x:(x=='555').sum()),prof=('nt',lambda x:(x>=60).sum()))
k=o.join(g); k['quart']=q1; k['d']=k.n-k['Nº de Concluintes Inscritos']
print(k[k.d!=0][['Nº de Concluintes Inscritos','n','quart','d']].head(30)); print(k.d.describe())
# courses with no quartanistas: check exact
only=list(set(c1.index)-set(q1.index))
g2=a3[a3.CO_CURSO.isin(only)].groupby('CO_CURSO').agg(n=('TP_PRES','size'),p=('TP_PRES',lambda x:(x=='555').sum()),prof=('nt',lambda x:(x>=60).sum()))
k2=o.loc[only].join(g2)
print('only-conc courses: part match',(k2.p==k2['Nº  de Concluintes Participantes'].fillna(0)).sum(),'/',len(k2),' prof match',(k2.prof==k2['Total de Concluinte  Igual ou Acima do Padrão'].fillna(0)).sum())
print(k2[k2.prof!=k2['Total de Concluinte  Igual ou Acima do Padrão'].fillna(0)][['Nº de Concluintes Inscritos','n','Nº  de Concluintes Participantes','p','Total de Concluinte  Igual ou Acima do Padrão','prof']])
print('=== detail')
pd.set_option('display.width',250)
k2.columns=['ins','n','part','p','prof_of','prof']+list(k2.columns[6:]) if False else k2.columns
print(k2[['Nº de Concluintes Inscritos','n','Nº  de Concluintes Participantes','p','Total de Concluinte  Igual ou Acima do Padrão','prof','Conceito Enade (Faixa)']].to_string())
k['pm']=(k.p==k['Nº  de Concluintes Participantes'].fillna(0)); k['prm']=(k.prof==k['Total de Concluinte  Igual ou Acima do Padrão'].fillna(0)); k['nm']=k.d==0
print('all3',(k.pm&k.prm&k.nm).sum(), 'p&prof',(k.pm&k.prm).sum())
# national with valid
v=a3[a3.TP_PRES=='555']; print('valid all',len(v),'mean',v.nt.mean(),'prof%',(v.nt>=60).mean())
s5=s[s.TP_PRES=='555']; print('proxy valid',len(s5),'prof',(s5.nt>=60).sum())
