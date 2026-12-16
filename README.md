# ENAMED 2026: infográfico interativo

Um site estático com os resultados oficiais e os microdados do ENAMED 2026 (Inep). Ele permite buscar por faculdade, sigla, cidade, estado, rede, conceito e nota.

## O que tem no site

| Página | Conteúdo |
|---|---|
| Início | Busca, números do Brasil e um ponto por curso (% de proficientes × conceito) com destaque por estado, rede ou nome |
| Cursos | Tabela com filtros (texto, região/UF, cidade, rede, organização, conceito, faixa de % proficientes, faixa de nota média), ordenação, seleção para comparar e exportação em CSV |
| Curso | Resultado oficial, posição (Brasil, UF e rede), notas de concluintes e quartanistas, histograma, acerto por área, questão a questão, avaliação do curso pelos estudantes, perfil e percepção da prova |
| Instituições | IES com os cursos somados |
| Estados e cidades | Mapa em quadrados por UF, região, rede e lista de cidades |
| Comparar | Até 4 cursos lado a lado |
| Nacional | Concluintes × quartanistas × graduados; áreas; resultados por rede e organização |
| Perfil | Questionários (estudantes e graduados), avaliação dos cursos e percepção da prova |
| Prova | As 100 questões: gabarito, parâmetros da TRI, % de acerto e distribuição das respostas; tabela acertos → nota |
| Minha nota | Percentil de uma nota em cada público |
| Metodologia | Fontes, definições, limitações e diferenças entre as publicações do Inep |

## Hospedar

**Cloudflare Pages:** conecte este repositório, sem comando de build, com diretório de saída `site`.

A pasta `site/` é o site inteiro: HTML, CSS, JS e JSON, sem dependências externas nem etapa de build. Copie essa pasta para qualquer servidor de arquivos estáticos: GitHub Pages, Netlify, Cloudflare Pages, Vercel, Apache, Nginx, S3 etc.

Para testar localmente:

```powershell
python -m http.server 8000 --directory site
```

Depois abra http://localhost:8000. O site precisa ser servido por HTTP. Aberto direto do disco (`file://`), o navegador bloqueia a leitura dos JSON.

Ao publicar uma versão nova de `app.js` ou `app.css`, aumente o `?v=` nos links de `site/index.html`. Assim os visitantes não ficam com a cópia antiga em cache.

## Regenerar os dados

Os microdados brutos não estão no repositório. Baixe o arquivo [microdados_enamed_2026.zip](https://download.inep.gov.br/microdados/microdados_enamed_2026.zip) do Inep e extraia as pastas `DADOS/` e `1. LEIA-ME/` na raiz do projeto.

Os scripts estão em `scripts/` e precisam de Python 3 com `pandas`, `numpy`, `openpyxl` e `scikit-learn`.

```powershell
python scripts/build_data.py
```

```powershell
python scripts/validate.py
```

- `build_data.py` lê `DADOS/`, `1. LEIA-ME/` (dicionário) e `fontes_inep/` (planilha do conceito e `ies_extra.json`) e grava `site/data/`.
- `validate.py` confere os JSON contra os números oficiais: conceitos por faixa, inscritos curso a curso, cursos sem quartanistas reproduzindo participantes e proficientes, contagem de questões válidas, anuladas e excluídas, totais etc. Termina com `TUDO CERTO` ou lista as falhas.

## Fontes

- Microdados do Enamed 2026, Inep (`DADOS/`, `1. LEIA-ME/`)
- Planilha Conceito Enamed 2026, Inep, 16/12/2026 (`fontes_inep/conceito_enamed_2026.xlsx`)
- Censo da Educação Superior 2024, Inep: nomes de 25 IES cujos 28 cursos só tiveram quartanistas (`fontes_inep/ies_extra.json`, extraído de `fontes_inep/censo_es_2024/MICRODADOS_ED_SUP_IES_2024.CSV`)
- Apresentação dos resultados do Enamed 2026, Inep/MEC: só para conferência

## Limitações importantes

- **Concluintes × quartanistas.** O arquivo de notas não traz o tipo de inscrição, e o Inep embaralha cada arquivo em outra ordem, então não dá para separar os grupos aluno a aluno. Os números oficiais (conceito, % de proficientes, posição) vêm da planilha do Inep. Nos microdados, cada curso cai num de três casos:
  - **exata pela data** (336 cursos): conclusão prevista até 2027/1 = concluinte; reproduz exatamente os números oficiais;
  - **exata por dedução** (7 cursos): uma conta fecha a resposta, por exemplo um curso sem quartanistas;
  - **estimada** (45 cursos, como a UNIFESP, marcados com ≈ no site): as contagens por grupo e os % de nota ≥ 60 continuam exatos, e a média dos concluintes tem limites exatos; médias, distribuições e acertos de cada grupo vêm de uma regressão logística (`scripts/estimate.py`) treinada nos cursos de separação exata e ajustada às contagens oficiais. Na validação cruzada, o erro da média dos concluintes foi de 0,1 ponto em média (0,4 no cenário pessimista, sem a opção pelo Enare). O `build_data.py` recalcula esse teste e grava o resultado em `meta.json`.
  - O modelo usa `scikit-learn`.
- O perfil e os questionários de cada curso misturam concluintes e quartanistas. Distribuições com menos de 5 respostas ficam ocultas.
- O site é independente e não tem vínculo com o Inep nem com o MEC.
