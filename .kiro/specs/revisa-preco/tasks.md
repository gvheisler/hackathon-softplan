# Implementation Plan: Revisa Preço

> Os títulos principais e os marcadores de rastreabilidade (`_Requirements:_`, `**Property N:**` e `**Validates: Requirements**`) ficam em inglês para a validação do spec. O conteúdo está em português.

## Overview

A implementação segue as 4 fases do design (Requisito 26), em Python 3.12, com todo o código em `revisa-preco/` na raiz do workspace. Cada fase termina com uma tarefa de checkpoint em que a implementação **para**, mostra o resultado ao usuário e só continua depois de aprovação explícita.

- **Fase 1 (tarefas 1 a 7):** `dados.py` (normalização) e `baixar_dados.py` (cliente PNCP, filtros, extração por lista fechada de campos, verificação de privacidade, CSV e metadados), seguidos de uma execução rápida com `--max-compras` e do download completo.
- **Fase 2 (tarefas 8 a 14):** `ferramentas.py` (4 ferramentas e `revisar_lote`), `app.py` com a aba "Revisão em lote" funcionando sem LLM e calibração do `LIMIAR_SCORE` na base real.
- **Fase 3 (tarefas 15 a 18):** `agente.py` (tool calling, despachante com ids permitidos, limite de payload e `verificar_numeros`), `.env.example` e a aba "Chat".
- **Fase 4 (tarefas 19 a 22):** rodapé, `base_legal.md`, `exemplos/edital_exemplo.csv`, `README.md` e, se houver tempo, o rascunho da justificativa.
- **Fase 3A, pivô (tarefas 23 a 27):** o usuário forneceu `data/notebooks_pncp.csv` e `data/normas_api.py`. As tarefas 4 a 7 (download do PNCP) ficam **pausadas**. Antes da fase 2 entram `gerar_normas.py` (`data/kb/base_normas.json` com a Lei 14.133/2021 e a IN SEGES/ME 65/2021), `limpar_notebooks.py` (`data/notebooks_limpo.csv` sem dados de fornecedor), `busca.py` (`buscar_precos` com prioridade SC e `buscar_normas`) e `agente.py` com linha de comando. Essas tarefas dependem só das tarefas 1.1, 2.1 e 2.4, já concluídas.

Os testes usam pytest e Hypothesis (`@settings(max_examples=100, deadline=None)`) e rodam sem rede e sem chave de LLM. A sessão HTTP falsa, a base sintética e o cliente Anthropic falso ficam em `tests/conftest.py`.

## Tasks

- [x] 1. Fase 1: preparar a estrutura do projeto
  - [x] 1.1 Criar a pasta `revisa-preco/`, `requirements.txt`, `.gitignore` e `tests/conftest.py`
    - Criar `revisa-preco/`, `revisa-preco/data/` e `revisa-preco/tests/`
    - `requirements.txt` com requests, pandas, numpy, scikit-learn, streamlit, plotly, anthropic, python-dotenv, pytest e hypothesis
    - `.gitignore` com `.env`, `data/_cache/`, `__pycache__/`, `.venv/`, `.pytest_cache/` e `.hypothesis/`, sem nenhuma regra que ignore `data/itens_homologados.csv`
    - `tests/conftest.py` que põe `revisa-preco/` no `sys.path` e registra um perfil do Hypothesis com `max_examples=100` e `deadline=None`
    - Criar o `.venv` e instalar as dependências
    - _Requirements: 5.5, 5.8, 19.2, 24.2, 26.1_

  - [ ]* 1.2 Escrever testes do `.gitignore`
    - Em `tests/test_artefatos.py`: `.env` e `data/_cache/` listados; `git check-ignore` ignora um arquivo dentro de `data/_cache/` e não ignora `data/itens_homologados.csv`
    - _Requirements: 5.5, 5.8, 19.2_

- [x] 2. Fase 1: implementar a normalização em `dados.py`
  - [x] 2.1 Implementar `normalizar_descricao` e `normalizar_unidade`
    - Seguir o algoritmo do design: minúsculas, sem acentos, vírgula entre dígitos vira ponto, alfabeto `[a-z0-9. ]`, ponto só entre dígitos, espaços colapsados e sem espaços nas pontas
    - Unificar número + sufixo de medida que forma palavra inteira (`_SUFIXOS`, `_NUM_SUFIXO`), inclusive as aspas de polegada `"`, `''`, `“` e `”`
    - Mapear os aliases de unidade (`_UNIDADES`, `_ALIAS`), inclusive "metro quadrado"; unidade desconhecida fica com o próprio texto normalizado
    - `None`, texto vazio ou só pontuação produzem `""`
    - Conferir os exemplos dos requisitos: "Monitor LED, Tela 21,5 (Resolução Full-HD)" produz "monitor led tela 21.5 resolucao full hd", "1 Gbps" produz "1 gbps" e "Caixa c/ 10" produz "caixa c 10"
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 8.7, 8.8_

  - [ ]* 2.2 Escrever teste de propriedade da normalização
    - **Property 1: Normalização é idempotente e tem alfabeto restrito**
    - **Validates: Requirements 8.2, 8.3**
    - Em `tests/test_dados.py`, com `st.text()` incluindo acentos e pontuação, para `normalizar_descricao` e `normalizar_unidade`

  - [ ]* 2.3 Escrever teste de propriedade de números e unidades de medida
    - **Property 2: Equivalência de números e unidades de medida**
    - **Validates: Requirements 8.4, 8.5**
    - Gerar `x` inteiro ou com 1 casa decimal, grafias do mesmo sufixo, com ou sem espaço e com vírgula ou ponto; gerar aliases de unidade com maiúsculas e acentos aleatórios

  - [x] 2.4 Implementar `carregar_dados` e `carregar_metadados`
    - `CAMINHO_CSV` e `CAMINHO_META` relativos a `Path(__file__).parent`
    - Ler o CSV com tipos explícitos: `id`, `id_compra`, `codigo_catalogo`, `catalogo` e `ncm` como texto (vazio vira `""`), valores como float
    - Descartar linhas com `valor_unitario_homologado` vazio, não numérico ou menor ou igual a zero (`pd.to_numeric(errors="coerce")`)
    - Acrescentar `descricao_norm` e `unidade_norm` só em memória, sem regravar o CSV
    - `carregar_metadados` devolve `{}` quando o arquivo não existe ou não é JSON válido
    - _Requirements: 8.1, 8.6, 8.7, 22.5_

  - [ ]* 2.5 Escrever testes unitários de `dados.py`
    - Exemplos fixos: "UNID.", "peça", "Resma", `15,6"`, "15.6 polegadas", "8 Giga" e "8 GB"
    - `carregar_dados` com CSV temporário: linhas com valor vazio, "abc", 0 e negativo descartadas; descrição vazia não interrompe o carregamento; arquivo com o mesmo hash antes e depois
    - _Requirements: 8.1, 8.2, 8.4, 8.5, 8.6, 8.7, 8.8_

- [x] 3. Fase 1: implementar o cliente HTTP do PNCP em `baixar_dados.py`
  - [x] 3.1 Implementar `FalhaPNCP`, `calcular_espera` e `ClientePNCP.get_json`
    - `RETRY_STATUS = {429, 500, 502, 503, 504}`, timeout `(10, 60)` e cabeçalho `User-Agent: revisa-preco-hackathon/0.1`
    - Intervalo mínimo entre os inícios de duas requisições de rede (`time.monotonic`), inclusive novas tentativas; `n_requisicoes` conta só requisições de rede
    - Backoff `min(60, 2·2^(n−1))` com jitter de 0,8 a 1,2 e `Retry-After` numérico como piso; `Retry-After` não numérico é ignorado; no máximo 5 tentativas e `FalhaPNCP(url)` ao esgotar, sem esperar depois da última tentativa
    - 4xx diferente de 429: log com código e URL e retorno `None`, sem nova tentativa
    - Cache em `data/_cache/<sha1(url + params ordenados)>.json` só para 200 e 204; leitura do cache sem rede, sem espera e sem somar ao contador; `cache_dir=None` desliga leitura e gravação
    - Permitir injetar `sessao`, `rng` e a função de espera, para testes rápidos
    - Acrescentar a `tests/conftest.py` uma `SessaoFalsa` com respostas roteirizadas (200, 204, 4xx, 429/5xx com ou sem `Retry-After`, timeout e erro de conexão) que registra cada chamada
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11_

  - [ ]* 3.2 Escrever teste de propriedade do backoff
    - **Property 16: Backoff limitado e respeitando Retry-After**
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.5**
    - Em `tests/test_baixar_dados.py`; inclui a `SessaoFalsa` que só devolve 429/5xx: exatamente 5 requisições e `FalhaPNCP`

  - [x] 3.3 Implementar `listar_contratacoes`, `listar_itens` e `listar_resultados`
    - E1 com `tamanhoPagina=50` a partir de `pagina=1`; parar em 204, `data` vazio ou ausente, `paginasRestantes` menor ou igual a zero ou ausente, ou `pagina >= totalPaginas` (ausente vale a página corrente)
    - E2 com páginas de 50, pedindo a seguinte só quando a página corrente vem com exatamente 50 itens
    - E3 sem paginação; 4xx (`None`) vira lista vazia e encerra a listagem mantendo o que já foi entregue
    - `FalhaPNCP` é propagada; em `listar_itens`, sem devolver a lista parcial
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [ ]* 3.4 Escrever teste de propriedade da paginação
    - **Property 15: Paginação completa e sem repetição**
    - **Validates: Requirements 3.1, 3.2, 3.3**
    - `totalPaginas` de 0 a 30, tamanhos de página variados, respostas 204 e páginas vazias simulados pela `SessaoFalsa`

  - [ ]* 3.5 Escrever testes unitários do cliente
    - Intervalo mínimo respeitado; 4xx sem nova tentativa e sem cache; 200 e 204 gravados no cache; segunda chamada lida do cache sem rede e sem somar ao contador; `cache_dir=None` não lê nem grava; `FalhaPNCP` não grava cache
    - `listar_itens`: página com 50 itens pede a seguinte e página com menos de 50 encerra; `FalhaPNCP` na 2ª página propaga sem lista parcial; 4xx encerra a listagem
    - _Requirements: 3.4, 3.5, 3.6, 3.7, 4.1, 4.6, 4.7, 4.8, 4.9, 4.11_

- [ ] 4. Fase 1: implementar filtros, extração e verificação de privacidade em `baixar_dados.py`
  - [ ] 4.1 Implementar o filtro de categoria e a elegibilidade do item
    - Constantes `TERMOS_OBJETO`, `TERMOS_ITEM`, `NCM_PREFIXOS` (tupla) e `TERMOS_EXCLUSAO` no topo do arquivo, com os valores do design
    - `termo_presente` com o regex do design sobre texto normalizado por `dados.normalizar_descricao`
    - `objeto_e_informatica`; `item_e_informatica`, em que a exclusão vence o NCM e os termos e o NCM é comparado só com dígitos; `item_elegivel` (situação 2, material "M" e `temResultado` verdadeiro)
    - _Requirements: 1.5, 2.1, 2.2, 2.3, 2.4_

  - [ ] 4.2 Implementar `escolher_resultado`, `link_publico` e `extrair_linha`
    - `COLUNAS_CSV` com as 17 colunas na ordem do requisito e `CAMPOS_PROIBIDOS`
    - `escolher_resultado`: só resultados com situação 1 e valor maior que zero; menor `ordemClassificacaoSrp` (ausente vale 1), com empate pelo menor `sequencialResultado`
    - CNPJ só com dígitos (14) e ano, sequencial e número do item como inteiros sem zeros à esquerda no `id` e no `link`
    - Ler do resultado só `valorUnitarioHomologado`, `dataResultado` e `dataInclusao`; devolver `None` quando não há data de homologação
    - Código de catálogo gravado como texto sem alteração; catálogo e NCM ausentes viram `""`; valor estimado vazio (`None`) para orçamento sigiloso com valor ausente ou 0
    - _Requirements: 1.6, 1.7, 1.10, 5.2, 5.3, 5.4, 5.6, 5.7, 7.1, 7.4_

  - [ ] 4.3 Implementar `verificar_sem_dados_pessoais`
    - Conferências: (a) colunas iguais a `COLUNAS_CSV`, na ordem; (b) nenhum nome de coluna com `fornecedor`, `cpf`, `ni_`, `razao_social_fornecedor`, `porte` ou `natureza_juridica`, sem distinção de maiúsculas; (c) nenhum texto com `\d{3}\.\d{3}\.\d{3}-\d{2}`
    - `ValueError` com mensagem que diz qual conferência falhou e cita as colunas ausentes, extras ou proibidas, ou o `id` da linha e a coluna do CPF, sem o valor encontrado
    - _Requirements: 7.2, 7.3, 7.5_

  - [ ]* 4.4 Escrever teste de propriedade do link público
    - **Property 19: Link público determinístico**
    - **Validates: Requirements 5.6**

  - [ ]* 4.5 Escrever teste de propriedade de privacidade
    - **Property 12: Nenhum dado pessoal de fornecedor chega ao CSV**
    - **Validates: Requirements 7.1, 7.2, 7.3**
    - Campos de fornecedor preenchidos com `st.uuids()`; DataFrames com coluna fora de `COLUNAS_CSV` ou com texto no formato de CPF levantam `ValueError`

  - [ ]* 4.6 Escrever testes unitários de filtros e extração
    - "Aquisição de COMPUTADORES" contém "computador"; "HD externo capacidade 1 TB" não contém "capa"; NCM "8471.30.12" é aceito; "Cartucho de tinta para impressora" com NCM "8471.30.12" é rejeitado; `objetoCompra` ausente é rejeitado
    - `escolher_resultado` com empates e sem resultado válido; `extrair_linha` com uma resposta real anonimizada da API (orçamento sigiloso, catálogo nulo, `dataResultado` nulo); mensagem de `verificar_sem_dados_pessoais` sem o valor do CPF
    - _Requirements: 1.6, 1.10, 2.1, 2.2, 2.3, 2.4, 5.2, 5.3, 5.4, 5.7, 7.4, 7.5_

- [ ] 5. Fase 1: implementar o pipeline do download em `baixar_dados.py`
  - [ ] 5.1 Implementar `parse_args` e `janelas`
    - Parâmetros `--meses 12`, `--margem-dias 60`, `--uf SC`, `--modalidades 6` (lista), `--max-compras`, `--intervalo 0.25` e `--sem-cache`
    - Validar UF com 2 letras, modalidades inteiras positivas, `--max-compras` maior ou igual a 1 e `--intervalo` maior ou igual a 0; parâmetro inválido encerra com código diferente de zero e mensagem do parâmetro, antes de qualquer requisição e sem tocar nos arquivos de `data/`
    - `janelas(inicio, fim, 30)`: janelas consecutivas de até 30 dias, sem lacuna nem sobreposição, de (hoje − 365 − 60 dias) até hoje
    - _Requirements: 1.1, 1.2, 1.3, 1.8, 1.9, 1.11, 4.1_

  - [ ] 5.2 Implementar `salvar_metadados` e `imprimir_resumo`
    - Campos do Modelo 2 do design, com UF e modalidades efetivas, período em AAAA-MM-DD, `max_compras` nulo quando não informado e as 4 listas de filtros
    - `data_download` com `datetime.now().astimezone().isoformat(timespec="seconds")`
    - Contagens de linhas, compras (`id_compra` distintos), órgãos e municípios tiradas do DataFrame gravado; requisições e falhas tiradas da execução
    - Resumo no terminal com as mesmas contagens, período e data do download em DD/MM/AAAA e as 5 primeiras linhas do CSV
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ] 5.3 Implementar `main` e `processar_compra`
    - Laço de modalidades × janelas; descartar compra com `situacaoCompraId` diferente de 1 ou objeto fora de informática sem pedir itens; `--max-compras` conta só compras aceitas e, ao atingir o limite, encerra todas as listagens
    - Itens rejeitados não pedem resultados; linhas guardadas em dicionário por `id` (sem duplicatas); só entram datas dentro do período de homologação, inclusive
    - `FalhaPNCP`: log com a URL ou a janela, soma em `n_falhas` e segue para o próximo item, compra ou janela
    - Montar o DataFrame com `COLUNAS_CSV`, chamar `verificar_sem_dados_pessoais` e, só se passar, gravar o CSV (UTF-8, vírgula, cabeçalho mesmo com 0 linhas, `numero_item` inteiro, vazios como campo vazio) em arquivo temporário que substitui o anterior no fim; depois gravar os metadados e imprimir o resumo
    - Falha na verificação: mensagem no stderr e código diferente de zero, sem alterar CSV e metadados; falhas de rede não impedem o código de saída 0
    - _Requirements: 1.1, 1.4, 1.7, 1.8, 1.10, 2.5, 2.6, 4.10, 4.12, 5.1, 5.9, 6.6, 7.2, 7.3_

  - [ ]* 5.4 Escrever testes do pipeline com a `SessaoFalsa`
    - `janelas` sem lacunas e com no máximo 30 dias; parâmetros inválidos saem com código diferente de zero sem nenhuma requisição
    - `main` em `tmp_path` (caminhos substituídos por `monkeypatch`): cabeçalho e formatos do CSV, sem "None" nem "nan"; ids únicos com item lido duas vezes; `--max-compras` respeitado; metadados iguais ao CSV e ao resumo; `FalhaPNCP` soma uma falha e o código de saída é 0; linha com CPF faz sair com código diferente de zero e deixa CSV e metadados anteriores intactos
    - _Requirements: 1.8, 1.9, 1.11, 4.10, 4.12, 5.1, 5.2, 5.9, 6.1, 6.3, 6.4, 6.5, 6.6, 7.3_

- [ ] 6. Fase 1: gerar a base real do PNCP
  - [ ] 6.1 Rodar o download rápido com `--max-compras 200` e ajustar os filtros
    - Rodar `python baixar_dados.py --max-compras 200` em `revisa-preco/` e anotar tempo, `n_requisicoes` e `n_falhas`
    - Em 5 compras, comparar o total de `listar_itens` com `GET .../compras/{ano}/{sequencial}/itens/quantidade`; se divergir, corrigir a paginação de itens
    - Conferir que todo `link` casa com `^https://pncp\.gov\.br/app/editais/\d{14}/\d+/\d+$` e separar 3 links ao acaso para o usuário abrir no navegador no checkpoint
    - Ler 20 descrições aceitas e 20 rejeitadas e ajustar `TERMOS_*` se houver falsos positivos ou negativos evidentes (o cache evita baixar de novo)
    - _Requirements: 1.8, 2.1, 2.2, 2.3, 3.4, 5.6, 6.3_

  - [ ] 6.2 Rodar o download completo e validar a base gravada
    - Rodar `python baixar_dados.py` (estimativa de 15 a 45 minutos) em segundo plano ou pedir ao usuário que rode no terminal; se a execução cair, rodar de novo para retomar pelo cache
    - Confirmar o código de saída 0 e anotar `n_falhas`; ler o CSV gravado com `pd.read_csv(dtype=str)` e rodar `verificar_sem_dados_pessoais`; confirmar que `dados.carregar_dados` carrega a base
    - Confirmar que as contagens de `data/metadados.json` batem com o CSV e que `git check-ignore` não ignora `data/itens_homologados.csv`
    - _Requirements: 1.1, 1.7, 4.12, 5.1, 5.8, 6.4, 7.2, 26.2_

- [ ] 7. Checkpoint da fase 1: parar e aguardar aprovação do usuário
  - Garantir que todos os testes passem (`pytest -q` em `revisa-preco/`) e perguntar ao usuário se surgirem dúvidas.
  - Apresentar, com os valores de `data/metadados.json`: nº de linhas, compras, órgãos e municípios, período de homologação, data do download, 5 linhas de exemplo e o resultado da verificação (colunas iguais a `COLUNAS_CSV` e nenhum texto no formato de CPF)
  - Mostrar os 3 links separados na tarefa 6.1 para o usuário abrir no navegador e conferir os preços
  - Não iniciar a fase 2 sem aprovação explícita; se algo for recusado, corrigir na fase 1 e apresentar o checkpoint de novo
  - _Requirements: 26.2, 26.6, 26.7_

- [x] 23. Fase 3A (pivô): gerar a base de normas em `data/kb/base_normas.json`
  - [x] 23.1 Implementar `gerar_normas.py` e gerar a base com a Lei 14.133/2021 e a IN SEGES/ME 65/2021
    - Constantes do Componente 6 do design: `CAMINHO_NORMAS_API`, `CAMINHO_BASE_NORMAS`, `FONTE_LEI`, `FONTE_IN65`, `URL_IN65`, `FIM_IN65`, `DIVISAO_ARTIGO` e `EXIGIDOS`
    - `carregar_normas_api()` com `importlib.util.spec_from_file_location` e `lru_cache`, sem alterar `data/normas_api.py`
    - `trechos_in65(na)` com `baixar`, `html_para_texto` e `partir` do módulo: texto do "Art. 1" até antes do aviso do DOU, fonte "IN SEGES/ME 65/2021", tipo "normativa", referência "art. N" e " (parte i)" a partir do 2º pedaço
    - `montar_base(na)` com `trechos_lei()`, `trechos_in65(na)` e `trechos_docs()`, cada norma em um `try` próprio para a mensagem dizer qual falhou; ids de 0 a N−1; `validar_base` confere os artigos de `EXIGIDOS`, as 6 chaves e o texto não vazio
    - `gravar` cria `data/kb/` com `mkdir(parents=True, exist_ok=True)`, grava em arquivo temporário e faz `os.replace`; `main()` imprime as contagens por fonte e o total; qualquer falha sai com código 1, mensagem no stderr e o JSON anterior intacto
    - Rodar `python gerar_normas.py` em `revisa-preco/` (precisa de rede), reportar o nº de trechos por fonte e o total e conferir que `normas_api.carregar()` lê o arquivo gerado
    - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5, 27.6, 27.7_

  - [ ]* 23.2 Escrever testes de `gerar_normas.py`
    - Em `tests/test_gerar_normas.py`, sem rede: `baixar` do módulo carregado substituído por `monkeypatch` com HTML falso da Lei e da IN (Art. 1º, Art. 5º, Art. 6º, Art. 10. e o aviso do DOU)
    - Texto depois do aviso fica fora da base; ids sequenciais; referências "art. N (parte 2)" em artigo longo; falha no download da IN ou base sem "art. 6" sai com código 1 e não cria nem altera o JSON em `tmp_path`
    - _Requirements: 27.3, 27.4, 27.5, 27.7_

  - [x] 23.3 Incluir os documentos .txt de `data/kb/` na base de normas
    - Em `gerar_normas.py`, conforme o trecho "Documentos `.txt` de `data/kb/`" do Componente 6 do design: `PASTA_KB`, `URL_IN58`, `URL_IN81`, `DOCS_KB`, `ARQUIVOS_IGNORADOS`, `dividir_por_artigo`, `dividir_por_pagina` e `trechos_kb(na, pasta=PASTA_KB)`; `montar_base` junta `lei + in65 + trechos_kb(na) + docs`, com `trechos_kb` em `try` próprio e mensagem com o nome do arquivo que falhou
    - Ler os `.txt` no próprio lugar, só para leitura, sem mover nem alterar; pular `IN_SEGES_65_2021_Pesquisa_de_Precos.txt`; fonte, tipo e url pela tabela do design; "art. N" e " (parte i)" quando o texto tem linhas "Art. N", senão "p. N" ou "trecho N"; manter as 6 chaves, os ids sequenciais e `validar_base` exigindo Lei art. 23 e IN 65 arts. 5 e 6
    - Rodar `python gerar_normas.py` em `revisa-preco/` (precisa de rede), reportar o nº de trechos por fonte e o total e conferir que o SHA-256 dos 5 `.txt` de `data/kb/` é o mesmo antes e depois
    - Em um processo Python novo (`busca.obter_indice_normas` usa `lru_cache`), conferir que `busca.buscar_normas("estudo técnico preliminar elementos")` devolve trechos da fonte "IN SEGES/ME 58/2022" e `busca.buscar_normas("termo de referência")` devolve trechos da fonte "IN SEGES/ME 81/2022", e reportar fonte e referência dos trechos devolvidos
    - _Requirements: 27.5, 27.6, 27.7, 27.8, 27.9, 27.10, 27.11, 27.12, 27.13, 27.14_

- [x] 24. Fase 3A (pivô): gerar a cópia limpa da base de notebooks e o carregador em `busca.py`
  - [x] 24.1 Implementar `limpar_notebooks.py` e gerar `data/notebooks_limpo.csv`
    - Constantes e funções do Componente 7 do design: `ler`, `limpar`, `verificar_copia_limpa`, `sha256` e `main`
    - Remover só `fornecedor` e `cnpj_fornecedor`, mantendo linhas, ordem e demais valores; conferências (a), (b) e (c) antes de gravar; mensagem de erro com a conferência e a coluna ou o id da linha, sem o valor encontrado
    - Gravar em arquivo temporário e fazer `os.replace`; conferir que o hash SHA-256 de `data/notebooks_pncp.csv` não mudou
    - Rodar `python limpar_notebooks.py` em `revisa-preco/` e reportar linhas, linhas "valido", linhas "valido" de SC e o resultado das conferências
    - _Requirements: 28.1, 28.2, 28.3, 28.4, 28.5, 28.10_

  - [ ]* 24.2 Escrever teste de propriedade da cópia limpa
    - **Property 21: Cópia limpa sem dados de fornecedor**
    - **Validates: Requirements 28.1, 28.3, 28.4, 28.10**
    - Em `tests/test_limpar_notebooks.py`, com `fornecedor` e `cnpj_fornecedor` preenchidos por `st.uuids()` e células sorteadas com texto no formato de CPF

  - [x] 24.3 Implementar o carregador da Base_Notebooks em `busca.py`
    - Constantes do Componente 8 do design; `data_valida`, `carregar_notebooks`, `familia_cpu`, `BaseNotebooks` (TF-IDF sobre `descricao_norm` calculada com `dados.normalizar_descricao` e atributos das linhas pré-calculados) e `obter_base_notebooks` com `lru_cache`
    - Ler só `data/notebooks_limpo.csv` e só `COLUNAS_BASE`; recusar arquivo com coluna que contém `fornecedor` ou `cpf`; `FileNotFoundError` citando `python limpar_notebooks.py`
    - Manter só linhas "valido" com data válida (de 2021-04-01 até a data do carregamento), valor finito maior que zero e link do PNCP válido
    - Função `serializavel`: NaN, ±inf e vazio viram `None`; tipos numpy viram tipos Python
    - Acrescentar a `tests/conftest.py` a base sintética de notebooks: cerca de 40 linhas com SC e outras UFs, atributos preenchidos e vazios, linhas "descartado" e as datas "0006-06-17" e "1858-11-17"
    - _Requirements: 28.6, 28.7, 28.8, 28.9_

  - [ ]* 24.4 Escrever testes unitários do carregador
    - Em `tests/test_busca_base.py`: datas malformadas, status "descartado", valor 0, valor "abc" e link inválido ficam fora; arquivo com coluna `fornecedor` é recusado com o nome da coluna na mensagem; arquivo ausente cita `python limpar_notebooks.py`; `data/notebooks_pncp.csv` nunca é aberto
    - _Requirements: 28.6, 28.7, 28.8, 28.9_

- [x] 25. Fase 3A (pivô): implementar `buscar_precos` e `buscar_normas` em `busca.py`
  - [x] 25.1 Implementar a extração de atributos, o score combinado, as estatísticas, a avaliação e `buscar_precos` com prioridade SC
    - `extrair_atributos` com as regras da tabela do design ("notebook i5 8GB SSD 256GB" produz cpu "i5", `ram_gb` 8 e `ssd_gb` 256) e a comparação por linha (tela com tolerância de 0,1; atributo ausente na linha conta como diferente)
    - `BaseNotebooks.scores`: só TF-IDF quando a consulta não tem atributos; `0,5·tfidf + 0,5·(iguais ÷ atributos da consulta)` quando tem
    - `calcular_estatisticas` e `avaliar` com as regras de `estatisticas_preco` e `avaliar_preco` do design: percentil linear, outliers decididos antes do arredondamento, 2 casas, `MENSAGENS` e `diferenca_mediana_pct` com 1 casa
    - `buscar_precos` como no design: validação de descrição, `k` e preço; `LIMIAR_PRECOS = 0.25`; Escopo "SC" com 3 ou mais similares de SC, senão "nacional"; ordenação estável por score; candidatos só com `CAMPOS_CANDIDATO_PRECOS` e descrição cortada em 300 caracteres; `fontes` sem repetição; aviso quando não há similares; saída passada por `serializavel`
    - _Requirements: 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7, 29.8, 29.9, 29.10, 29.11, 29.12, 29.13, 28.10_

  - [ ]* 25.2 Escrever teste de propriedade do escopo SC
    - **Property 22: Escopo SC se e somente se SC tem pelo menos 3 similares**
    - **Validates: Requirements 29.4, 29.5, 29.6**
    - Em `tests/test_busca_escopo.py`, com bases sintéticas montadas em memória e UFs sorteadas entre SC e outras

  - [ ]* 25.3 Escrever teste de propriedade dos limites e da rastreabilidade
    - **Property 23: Limites, campos e rastreabilidade de `buscar_precos`**
    - **Validates: Requirements 29.1, 29.3, 29.7, 29.8, 29.9, 29.11, 29.12**
    - Em `tests/test_busca_precos.py`, com `k` em `st.integers(-5, 100)` e preço ausente ou em `st.floats(min_value=0.01, max_value=1e5)`

  - [ ]* 25.4 Escrever testes unitários de `buscar_precos`
    - Em `tests/test_busca_precos.py`: extração dos exemplos da tabela do design; preço exatamente em Q1, em Q3 e nos limites do IQR; n = 2 dá "dados insuficientes"; preço 0, negativo, NaN, +∞ e "abc", descrição vazia e `k` igual a "x" devolvem erro sem candidatos; consulta sem similar devolve Escopo "nacional", lista vazia e o aviso; nenhuma chave `fornecedor` ou `cnpj_fornecedor` na saída
    - _Requirements: 29.2, 29.9, 29.10, 29.13, 28.10_

  - [x] 25.5 Implementar `buscar_normas`
    - `obter_indice_normas` com `lru_cache`, usando `gerar_normas.carregar_normas_api()` e `normas_api.Indice` sobre os trechos de `data/kb/base_normas.json`
    - `k` ajustado para `min(max(k, 1), 10)`, com padrão 5; artigo capturado por `normas_api.ARTIGO` repassado a `buscar`; trechos com fonte, referencia, url, texto cortado em 1500 caracteres e relevancia; `fontes` com as urls não vazias, sem repetição
    - Erro sem exceção para pergunta vazia, `k` inválido e base ausente ou inválida (mensagem com `python gerar_normas.py`); aviso quando nada é encontrado
    - _Requirements: 30.1, 30.2, 30.3, 30.4, 30.5, 30.6, 30.7_

  - [ ]* 25.6 Escrever teste de propriedade dos trechos de normas
    - **Property 24: Trechos de normas bem formados**
    - **Validates: Requirements 27.4, 27.5, 30.1, 30.3, 30.7**
    - Em `tests/test_busca_normas.py`, com índice sintético passado em `indice=` e `montar_base` alimentada por HTML falso

  - [ ]* 25.7 Escrever testes unitários de `buscar_normas`
    - Em `tests/test_busca_normas.py`: pergunta com "art. 23" traz à frente trecho com referência iniciada por "art. 23"; base ausente cita `python gerar_normas.py`; pergunta só com espaços devolve erro; pergunta sem relevância devolve lista vazia e o aviso; o arquivo da base tem o mesmo hash antes e depois da busca
    - _Requirements: 30.2, 30.4, 30.5, 30.6, 30.7_

- [x] 26. Fase 3A (pivô): implementar o agente de precificação em `agente.py`
  - [x] 26.1 Implementar a configuração, o `.env.example`, o prompt de sistema e `TOOLS`
    - `load_dotenv(Path(__file__).parent / ".env")` na importação, sem exceção quando o arquivo não existe e sem importar Streamlit
    - `configuracao()` com `LLM_API_KEY`, reserva em `ANTHROPIC_API_KEY` e `LLM_MODEL`, valores só com espaços tratados como ausentes, sem id de modelo fixo no código
    - `MAX_RODADAS = 8`, `MAX_TOKENS = 1500` e `TOOLS` com os esquemas de `buscar_precos` e `buscar_normas` do design
    - `SYSTEM_PROMPT` com as regras 1 a 8 do design e `system_prompt()` em `lru_cache`, preenchido com o nº de linhas, o nº de UFs e o período da Base_Notebooks ("não informado" se a base não carregar)
    - `MSG_NAO_CONFIGURADO`, `MSG_ERRO_LLM` e `MSG_LIMITE_RODADAS` em português, sem a chave
    - `revisa-preco/.env.example` com `LLM_API_KEY=coloque-sua-chave-aqui` e `LLM_MODEL=claude-sonnet-5-5`
    - _Requirements: 31.1, 31.2, 31.3, 31.4, 31.9, 19.1, 19.3, 19.4, 19.5, 19.6_

  - [x] 26.2 Implementar `despachar`, `montar_dashboard`, `verificar_numeros` e `responder`
    - `despachar` só com `buscar_precos` e `buscar_normas`; parâmetro obrigatório ausente e ferramenta desconhecida devolvem `{"ferramenta", "erro", "fontes": []}`
    - `responder(pergunta, historico=None, *, cliente=None)` como no design: sem configuração, devolve erro sem chamar a API; histórico só com papel e texto; no máximo 8 chamadas; todos os `tool_result` da rodada juntos, com `is_error`; limite atingido executa as ferramentas da 8ª chamada e devolve `MSG_LIMITE_RODADAS`; `anthropic.APIError` devolve `MSG_ERRO_LLM` com o nome do tipo
    - Resposta sempre com exatamente `texto`, `chamadas`, `dashboard`, `numeros_nao_verificados` e `erro`
    - `montar_dashboard` com a última saída de `buscar_precos` sem erro; `verificar_numeros` com as regras do design, contando como verificados os valores em R$ dos textos de `buscar_normas`
    - Acrescentar a `tests/conftest.py` o `ClienteLLMFalso`, com blocos `text` e `tool_use` roteirizados, registro de cada chamada e erros do SDK
    - _Requirements: 31.5, 31.6, 31.7, 31.8, 31.10, 31.11, 31.12, 18.1, 18.2, 18.4_

  - [ ]* 26.3 Escrever testes unitários do agente
    - Em `tests/test_agente_pivo.py`, com o `ClienteLLMFalso` e a base sintética: roteiro que sempre pede ferramentas faz exatamente 8 chamadas; o mesmo `system` vai em todas as chamadas; `tool_result` com erro continua o loop; erro do SDK devolve `erro` com o nome do tipo e sem a chave; sem chave ou sem modelo não há chamada; `ANTHROPIC_API_KEY` vale como reserva
    - O dashboard tem uma amostra por candidato; `verificar_numeros` aceita "R$ 4.500" e "R$ 4.500,00" e aponta um valor inventado; nenhum valor de fornecedor aparece no conteúdo enviado ao cliente falso
    - _Requirements: 31.2, 31.3, 31.6, 31.7, 31.10, 31.11, 31.12_

  - [x] 26.4 Implementar a linha de comando e fazer o teste rápido com a chave real
    - `main(argv)` como no design: `sys.stdout.reconfigure(encoding="utf-8")`, texto, seção "Fontes" sem repetição e aviso dos números não verificados; código 0 em sucesso, 2 sem mensagem e 1 com erro, mensagens de erro no stderr
    - Se `revisa-preco/.env` existir, rodar `python agente.py "notebook i5 8GB SSD 256GB, R$ 4.500"` e reportar o texto, o Escopo, as fontes e os números não verificados; se não existir, informar que o usuário precisa copiar `.env.example` para `.env` e preencher a chave
    - Não abrir o `.env` e nunca imprimir nem registrar o valor da chave
    - _Requirements: 31.13, 31.14, 19.5_

- [ ] 27. Checkpoint da Fase 3A (pivô): parar para o usuário testar a linha de comando
  - Garantir que todos os testes passem (`pytest -q` em `revisa-preco/`) e perguntar ao usuário se surgirem dúvidas.
  - Apresentar o nº de trechos por fonte de `data/kb/base_normas.json`, o resumo da cópia limpa (linhas, válidas, válidas de SC e conferências) e o resultado do teste rápido da tarefa 26.4
  - Pedir ao usuário que rode `python agente.py "notebook i5 8GB SSD 256GB, R$ 4.500"` no terminal e confira o texto terminando em "O que revisar", o Escopo informado, os links do PNCP e as citações de norma
  - Não retomar as tarefas 4 a 7 nem iniciar a fase 2 sem aprovação explícita
  - _Requirements: 31.15, 26.6, 26.7_

- [ ] 8. Fase 2: implementar a base em memória e as estatísticas em `ferramentas.py`
  - [ ] 8.1 Implementar constantes, `IndiceSimilaridade`, `BasePrecos` e `obter_base`
    - `K_MAX = 20`, `MIN_AMOSTRAS = 3`, `FATOR_IQR = 1.5`, `LIMIAR_SCORE = 0.25`, `STATUS` e `NIVEIS`
    - TF-IDF com `ngram_range=(1, 2)`, `sublinear_tf=True` e o `token_pattern` do design; cosseno por `linear_kernel`, limitado a [0, 1]
    - `BasePrecos.de_dataframe` (normaliza se faltar `descricao_norm` ou `unidade_norm`), `linhas_por_ids` e `obter_base` com `lru_cache`
    - Função auxiliar que torna as saídas serializáveis: NaN, ±inf e vazio viram `None`; tipos numpy viram tipos Python
    - Acrescentar a `tests/conftest.py` a base sintética: cerca de 30 linhas de informática com unidades e códigos de catálogo variados, pelo menos um código repetido 3 vezes na mesma unidade e links válidos
    - _Requirements: 9.7, 13.1, 13.2_

  - [ ] 8.2 Implementar `calcular_estatisticas` e `estatisticas_preco`
    - Ids sem repetição, na ordem da primeira ocorrência; `ids_nao_encontrados` na mesma ordem
    - Filtrar os valores finitos e maiores que zero antes de montar amostras e máscara, para que a máscara de outliers fique alinhada às amostras
    - Percentis 25, 50 e 75 com `numpy.percentile` linear; outliers decididos com quartis e limites antes do arredondamento; saída arredondada a 2 casas; `metodo_quartil = "numpy.percentile linear"`
    - Com n = 0: `n`, `outliers`, `amostras` e `fontes` vazias, sem as chaves de estatística
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 13.3, 13.5_

  - [ ]* 8.3 Escrever teste de propriedade da ordem das estatísticas
    - **Property 3: Ordem das estatísticas**
    - **Validates: Requirements 10.2**
    - Em `tests/test_ferramentas.py`, com `st.lists(st.floats(min_value=0.01, max_value=1e6, allow_nan=False), min_size=1, max_size=60)`

  - [ ]* 8.4 Escrever teste de propriedade de invariância a ordem e repetição
    - **Property 4: Estatísticas não dependem da ordem nem de repetições**
    - **Validates: Requirements 10.5**
    - Subconjuntos de ids da base sintética, permutados e com duplicatas

  - [ ]* 8.5 Escrever teste de propriedade dos outliers
    - **Property 5: Outliers seguem exatamente a regra do IQR**
    - **Validates: Requirements 10.4**

  - [ ]* 8.6 Escrever testes unitários de `estatisticas_preco`
    - Lista vazia; só ids inexistentes; mistura de ids existentes e inexistentes; arredondamento a 2 casas; valor igual a um limite não é outlier; fontes sem repetição
    - _Requirements: 10.3, 10.6, 10.7, 10.8, 10.9_

- [ ] 9. Fase 2: implementar `buscar_similares` em `ferramentas.py`
  - [ ] 9.1 Implementar `extrair_codigo_catalogo`, `candidato_de_linha` e `buscar_similares`
    - `extrair_codigo_catalogo`: reconhece "CATMAT" ou "CATSER" seguido do código na descrição normalizada; devolve `None` se não houver
    - `k` convertido para inteiro e ajustado para `min(max(k, 1), 20)`; filtro estrito por unidade normalizada
    - Método "catalogo" quando há pelo menos 3 linhas com o código e a unidade, sem limiar; senão "tfidf" com score maior ou igual a `LIMIAR_SCORE`
    - Score TF-IDF calculado nos dois métodos; ordenação estável por score decrescente; campos do candidato do Modelo 4; `fontes` sem repetição; aviso "nenhum similar encontrado no recorte" quando não há candidatos
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 13.2, 13.3, 13.5_

  - [ ]* 9.2 Escrever teste de propriedade dos limites da busca
    - **Property 9: Limites da busca de similares**
    - **Validates: Requirements 9.1, 9.2, 9.4, 9.5**
    - `k` com `st.integers(-5, 100)` sobre a base sintética

  - [ ]* 9.3 Escrever teste de propriedade da prioridade do catálogo
    - **Property 10: Prioridade do código de catálogo**
    - **Validates: Requirements 9.3**

  - [ ]* 9.4 Escrever testes unitários de `buscar_similares`
    - Candidato com id, descrição, órgão, município, data, valor homologado, score e link; consulta sem similar devolve lista vazia, `n_candidatos = 0`, `fontes = []` e o aviso; código com só 2 linhas cai para "tfidf"; código extraído da descrição
    - _Requirements: 9.3, 9.4, 9.6, 9.8_

- [ ] 10. Fase 2: implementar `avaliar_preco` e `comparar_especificacao` em `ferramentas.py`
  - [ ] 10.1 Implementar `avaliar_preco`
    - Conversão do preço protegida: valor não numérico, menor ou igual a zero, NaN ou ±inf devolve `{"ferramenta", "erro", "fontes": []}`, sem exceção e sem status
    - Com n < 3: "dados insuficientes", nível `None`, `n` e mensagem com o nº encontrado e o mínimo de 3, sem mediana, faixa, limites nem diferença percentual
    - Com n ≥ 3: tabela de classificação do design, comparando com Q1, Q3 e os limites recebidos, sem recalcular; mediana, faixa, limites, `diferenca_mediana_pct` com 1 casa (nula se a mediana não é maior que zero) e `MENSAGENS` por (status, nível)
    - `fontes` iguais às recebidas, na mesma ordem
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 13.4_

  - [ ]* 10.2 Escrever teste de propriedade dos limiares de avaliação
    - **Property 6: Limiares de avaliação de preço**
    - **Validates: Requirements 11.3, 11.4, 11.5, 11.6, 11.7**

  - [ ]* 10.3 Escrever teste de propriedade de dados insuficientes
    - **Property 7: Menos de 3 amostras dá "dados insuficientes"**
    - **Validates: Requirements 11.2**

  - [ ]* 10.4 Escrever teste de propriedade da monotonicidade
    - **Property 8: Monotonicidade da avaliação**
    - **Validates: Requirements 11.8**

  - [ ]* 10.5 Escrever testes unitários de `avaliar_preco`
    - Preço exatamente em Q1, em Q3 e em cada limite do IQR; n = 2 e n = 3; preço 0, negativo, NaN, +∞, −∞ e "abc"; mediana 0 com diferença nula
    - _Requirements: 11.1, 11.2, 11.9, 11.10_

  - [ ] 10.6 Implementar `extrair_atributos` e `comparar_especificacao`
    - `ATRIBUTOS` e `MARCAS` do design, com os atributos na ordem processador, geração, memória RAM, armazenamento, tela, resolução, sistema operacional, garantia e marca
    - Só os 20 primeiros similares; similar sem descrição conta como similar sem atributos; se algum similar analisado não tem link, devolver a saída de erro com `fontes = []` e sem `diferencas`
    - Valor mais comum com desempate pela primeira ocorrência; tipos "diverge", "so_no_item" e "ausente_no_item" (frequência de pelo menos 50%); até 3 links do valor mais comum; no máximo 1 diferença por atributo
    - `atributos_item`, `n_similares` e `fontes` com os links dos similares analisados, sem repetição
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 13.2, 13.3, 13.5_

  - [ ]* 10.7 Escrever testes unitários de `comparar_especificacao`
    - Exemplo do notebook Dell i7 contra similares i5 ("diverge" e "so_no_item"); empate no valor mais comum; 25 similares com 20 analisados; atributo ausente no item com 50% e com 49% de frequência; similar sem link gera erro
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9_

  - [ ]* 10.8 Escrever teste de propriedade das fontes rastreáveis
    - **Property 11: Toda saída de ferramenta carrega fontes rastreáveis**
    - **Validates: Requirements 13.1, 13.2, 13.3**
    - Cobre as 4 ferramentas sobre a base sintética, com `json.dumps(saida, allow_nan=False)`

- [ ] 11. Fase 2: implementar a revisão em lote em `ferramentas.py`
  - [ ] 11.1 Implementar `parse_preco`, `formatar_brl`, `ler_edital`, `revisar_item` e `revisar_lote`
    - `parse_preco`: número passa direto; texto sem "R$" e sem espaços; com vírgula, formato brasileiro (remove "." e troca "," por "."); arredonda a 2 casas; `ValueError` se não converter
    - `formatar_brl(x)` no formato "R$ 1.234,56", usado nos testes e no rascunho da justificativa
    - `ler_edital`: decodifica os bytes como UTF-8 com ou sem BOM e, se falhar, o arquivo inteiro como Latin-1; separador `,` ou `;` pela linha de cabeçalho; colunas lidas como texto, nomes sem espaços e em minúsculas; `colunas_ausentes(df)` lista as obrigatórias que faltam
    - `revisar_item` como no design; `revisar_lote` valida descrição, quantidade (maior que zero) e preço (finito e maior que zero) e marca "entrada inválida" com nível nulo, fontes vazias e mensagem que cita o campo inválido
    - Código de catálogo repassado só quando a coluna existe e o valor não é vazio após `strip`
    - Saída por linha: descrição, unidade, quantidade, preço convertido, status, nível, `n_amostras`, mediana e faixa Q1–Q3 (nulas com n = 0), `fonte_principal`, `fontes` e as 4 saídas em `revisao`; o índice TF-IDF é reutilizado entre as linhas
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9_

  - [ ]* 11.2 Escrever teste de propriedade da conversão de preço
    - **Property 18: Conversão de preço no formato brasileiro**
    - **Validates: Requirements 14.6**

  - [ ]* 11.3 Escrever teste de propriedade da revisão em lote
    - **Property 17: Revisão em lote preserva as linhas**
    - **Validates: Requirements 14.2, 14.3**
    - Editais gerados com linhas válidas e inválidas misturadas, sobre a base sintética

  - [ ]* 11.4 Escrever testes unitários de `ler_edital` e `revisar_lote`
    - O mesmo conteúdo com `,` e com `;` gera tabelas iguais; arquivo com BOM; "alimentação" gravado em Latin-1; cada tipo de linha inválida com a mensagem do campo e as demais linhas inalteradas; `codigo_catalogo` vazio não é repassado; 50 linhas sobre a base sintética em no máximo 10 s
    - _Requirements: 14.1, 14.4, 14.5, 14.7, 14.8, 14.9_

- [ ] 12. Fase 2: implementar `app.py` com a aba "Revisão em lote"
  - [ ] 12.1 Implementar o esqueleto da página e a verificação da base
    - `st.set_page_config(layout="wide")`; caminhos relativos a `Path(__file__).parent`, independentes do diretório de onde o Streamlit foi iniciado
    - Antes de qualquer recurso em cache, se `data/itens_homologados.csv` não existe: um único `st.error` com o caminho, o comando `python baixar_dados.py` e a orientação de recarregar a página, seguido de `st.stop()`, sem traceback
    - `carregar_recursos()` com `st.cache_resource` (base e metadados), chamado só depois da verificação, para que a página funcione ao recarregar sem reiniciar o processo
    - `st.tabs(["Chat", "Revisão em lote"])`, com aviso provisório na aba Chat até a fase 3; `main()` chamado sob `if __name__ == "__main__"` para o módulo poder ser importado nos testes
    - _Requirements: 21.1, 23.1, 23.2, 23.3, 23.4_

  - [ ] 12.2 Implementar `grafico_box`, `tabela_fontes` e `colorir_status`
    - `grafico_box` como no design: box plot horizontal dos valores homologados e, quando há preço de referência, marcador separado no mesmo eixo, com legenda "Seu preço (preço de referência)"
    - `tabela_fontes`: uma linha por amostra com órgão, município, data de homologação, valor homologado e link
    - `colorir_status`: uma cor por linha (`alerta_forte` vermelho, `revisar` amarelo, `ok` verde, "dados insuficientes" e "entrada inválida" cinza)
    - _Requirements: 20.2, 20.4, 21.3, 21.7_

  - [ ] 12.3 Implementar `render_lote` e ligá-la à aba
    - `st.file_uploader` (CSV) e botão "Usar exemplo da demo" com `exemplos/edital_exemplo.csv` (aviso enquanto o arquivo não existir, até a fase 4); resultado guardado em `st.session_state`
    - `validar_edital` (função pura): arquivo vazio ou só com cabeçalho gera o erro "o Edital não tem itens a revisar"; colunas obrigatórias ausentes geram erro com todas elas; nos dois casos, `st.error` sem chamar `revisar_lote` e sem tabela nem expanders
    - Tabela com descrição, status, mediana, faixa Q1–Q3, nº de amostras, link da primeira fonte (`st.column_config.LinkColumn`) e observação com o erro das linhas inválidas, colorida por `colorir_status`; células vazias quando há zero amostras ou entrada inválida
    - Um expander por linha, na ordem da tabela, rotulado com o nº e a descrição do item, com box plot (amostras completadas com órgão, município e data dos candidatos) ou mensagem de ausência de amostras, e a lista completa de fontes como links
    - Texto do PNCP exibido sem `unsafe_allow_html`; esta aba não importa `agente`
    - _Requirements: 14.5, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9_

  - [ ]* 12.4 Escrever testes de `app.py`
    - Em `tests/test_app.py`: `colorir_status` nos 5 casos; `tabela_fontes` com uma linha por amostra; `grafico_box` com e sem preço de referência; `validar_edital` com colunas ausentes, arquivo vazio e só cabeçalho
    - Com `streamlit.testing.v1.AppTest` sobre uma cópia de `app.py` em pasta temporária sem `data/`: só o `st.error` aparece, sem abas e sem traceback
    - _Requirements: 20.2, 20.4, 21.3, 21.4, 21.9, 23.1, 23.2, 23.3_

- [ ] 13. Fase 2: calibrar o `LIMIAR_SCORE` com a base real
  - [ ] 13.1 Escrever o script de calibração e o edital de teste da fase 2
    - `tests/calibrar_limiar.py` (fora da coleta do pytest): carrega a base real e, para cerca de 10 descrições típicas (notebook, monitor, teclado, mouse, impressora, nobreak, SSD, webcam, headset, roteador), imprime os 20 primeiros candidatos com score, sem aplicar o limiar
    - Escolher o limiar pelo score a partir do qual aparecem falsos similares e atualizar `LIMIAR_SCORE` em `ferramentas.py` com um comentário curto; se o valor ficar diferente de 0,25, levar a proposta ao checkpoint, porque o Requisito 9.4 cita 0,25
    - Criar `tests/dados/edital_fase2.csv` com 5 a 8 itens tirados da base real e uma linha com preço inválido, para a demonstração do checkpoint
    - _Requirements: 9.4, 14.4, 26.3_

- [ ] 14. Checkpoint da fase 2: parar e aguardar aprovação do usuário
  - Garantir que todos os testes passem (`pytest -q` em `revisa-preco/`) e perguntar ao usuário se surgirem dúvidas.
  - Confirmar que não existe `.env` em `revisa-preco/` e pedir ao usuário que rode `streamlit run app.py` no terminal
  - Mostrar o envio de `tests/dados/edital_fase2.csv` na aba "Revisão em lote": uma linha por item, status colorido, mediana, faixa Q1–Q3, nº de amostras, fontes clicáveis e nenhum erro exibido pela Interface
  - Apresentar o resultado da calibração do `LIMIAR_SCORE`
  - Não iniciar a fase 3 sem aprovação explícita; se algo for recusado, corrigir e apresentar o checkpoint de novo
  - _Requirements: 26.3, 26.6, 26.7_

- [ ] 15. Fase 3: implementar configuração, prompt e despachante em `agente.py`
  - [ ] 15.1 Implementar a configuração do LLM, o prompt de sistema e os esquemas das ferramentas
    - `load_dotenv(Path(__file__).parent / ".env")` na importação; `llm_configurado()` devolve falso, sem exceção, quando o `.env` não existe ou as variáveis estão ausentes, vazias ou só com espaços
    - `criar_cliente()` com `anthropic.Anthropic(api_key=...)`; modelo sempre lido de `LLM_MODEL`, sem id fixo no código; `MAX_RODADAS = 8` e `MAX_TOKENS = 1500`
    - `SYSTEM_PROMPT` com as regras 1 a 7 do design, preenchido uma vez por processo com o período e a data do download (`system_prompt()` em cache), para ser idêntico em todas as chamadas
    - `TOOLS` conforme o Modelo 5; `MSG_ERRO_LLM` e `MSG_LIMITE_RODADAS` em português, citando a aba "Revisão em lote"
    - `.env.example` com `LLM_API_KEY=coloque-sua-chave-aqui` e `LLM_MODEL` com o id de modelo do design, conferido na documentação da Anthropic
    - A chave nunca vai para log, mensagem de exceção ou texto de resposta
    - _Requirements: 15.1, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 19.1, 19.3, 19.4, 19.5, 19.6_

  - [ ] 15.2 Implementar `ContextoConversa`, `despachar` e `limitar_payload`
    - `buscar_similares`: `descricao` obrigatória e `k` convertido para inteiro; ids e candidatos devolvidos entram no contexto
    - Demais ferramentas: ids pedidos filtrados pelos permitidos, só os 20 primeiros repassados e `ids_descartados` apenas com os de fora do conjunto, na ordem pedida
    - `avaliar_preco` recalcula as estatísticas com `estatisticas_preco` e ignora estatísticas vindas do LLM; as estatísticas usadas ficam guardadas no contexto para o dashboard
    - `comparar_especificacao` monta os similares a partir de `ctx.candidatos`, ignorando descrições e preços enviados pelo LLM
    - Parâmetro obrigatório ausente, tipo incompatível ou ferramenta desconhecida devolvem `{"ferramenta", "erro", "fontes": []}`, sem exceção e sem alterar os ids permitidos
    - `limitar_payload`: até 20 candidatos e 20 amostras, na ordem da ferramenta, com candidatos só com os campos de `CAMPOS_CANDIDATO_LLM` e descrição cortada em 300 caracteres
    - _Requirements: 13.4, 13.6, 15.4, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7_

  - [ ]* 15.3 Escrever teste de propriedade dos ids inventados
    - **Property 14: Ids inventados pelo LLM são descartados**
    - **Validates: Requirements 17.1, 17.2**
    - Em `tests/test_agente.py`, com listas de ids arbitrários misturados a ids devolvidos pela busca na base sintética

  - [ ]* 15.4 Escrever testes unitários de `despachar`
    - Avaliação com estatísticas falsas na entrada dá o mesmo resultado da chamada direta; mais de 20 ids permitidos; descrição do Comparador vinda do LLM é ignorada; `descricao`, `preco_referencia` ou `descricao_item` ausentes, `k` e `preco_referencia` não numéricos e ferramenta desconhecida devolvem erro sem mudar os ids permitidos
    - _Requirements: 13.4, 13.6, 17.3, 17.5, 17.6, 17.7_

- [ ] 16. Fase 3: implementar dashboard, guarda de números e loop de tool calling em `agente.py`
  - [ ] 16.1 Implementar `montar_dashboard` e `verificar_numeros`
    - `montar_dashboard`: usa a última avaliação (ou, sem ela, a última `estatisticas_preco`), completa as amostras com órgão, município, data e descrição de `ctx.candidatos`, marca os outliers e traz o preço de referência; devolve `None` quando nenhuma ferramenta de preço foi chamada
    - `verificar_numeros`: extrai do texto só valores precedidos de "R$", com ou sem espaço, nos formatos `1.234,56` e `1234.56`; coleta recursivamente todos os números das saídas das ferramentas da resposta atual; devolve, como escritos no texto, na ordem e sem repetição, os valores que diferem mais de R$ 0,01 de todos; sem ferramentas executadas, todos entram
    - _Requirements: 15.6, 15.8, 18.1, 18.2, 18.4_

  - [ ]* 16.2 Escrever teste de propriedade da guarda de números
    - **Property 20: Guarda de números do texto do agente**
    - **Validates: Requirements 18.1, 18.2**
    - Saídas geradas com floats aleatórios e texto montado com `formatar_brl` e com o formato `1234.56`

  - [ ] 16.3 Implementar `responder`
    - Contexto novo a cada pergunta; histórico enviado só com papel e texto; pergunta atual como última mensagem do usuário
    - No máximo 8 chamadas; em cada resposta com `tool_use`, executar todas as ferramentas pelo `despachar`, registrar `ChamadaFerramenta` e enviar todos os `tool_result` juntos, com `is_error` quando a saída tem "erro"
    - Sem `tool_use`: texto concatenado dos blocos, chamadas, dashboard e `verificar_numeros`; se a 8ª chamada ainda pede ferramentas, executá-las, não fazer a 9ª e devolver `MSG_LIMITE_RODADAS` com o dashboard e lista vazia
    - Erro do SDK (`anthropic.APIError` e subclasses): `MSG_ERRO_LLM`, `erro` com o nome do tipo, chamadas já feitas, dashboard `None` e lista vazia, sem a chave
    - Acrescentar a `tests/conftest.py` um `ClienteLLMFalso` com respostas roteirizadas (blocos `text` e `tool_use` e `stop_reason`) que registra cada chamada e pode levantar erros do SDK
    - _Requirements: 15.1, 15.2, 15.3, 15.5, 15.6, 15.7, 15.8, 15.9, 16.6, 17.1, 19.4, 19.5_

  - [ ]* 16.4 Escrever teste de propriedade do limite de payload
    - **Property 13: Payload ao LLM limitado a 20 candidatos**
    - **Validates: Requirements 15.4, 17.4**
    - Cobre `limitar_payload` com qualquer número de candidatos e amostras e `responder` com roteiros do `ClienteLLMFalso`

  - [ ]* 16.5 Escrever testes unitários de `responder`
    - Roteiro que sempre pede ferramentas faz exatamente 8 chamadas; erro do SDK vira `erro` sem a chave no texto nem no campo; histórico vai só como texto; `tool_result` com erro continua o loop; o mesmo `system` vai em todas as chamadas; `llm_configurado` é falso sem `.env` e com valores só com espaços
    - _Requirements: 15.2, 15.3, 15.5, 15.6, 15.9, 16.6, 19.5, 19.6_

- [ ] 17. Fase 3: implementar a aba "Chat" em `app.py`
  - [ ] 17.1 Implementar `render_chat` e ligá-la à aba
    - Importar `agente` só dentro de `render_chat`
    - Sem LLM configurado: aviso que cita `LLM_API_KEY`, `LLM_MODEL`, o arquivo `.env`, a necessidade de reiniciar o Streamlit e a aba "Revisão em lote", sem `st.chat_input`
    - Com LLM: histórico em `st.session_state["mensagens"]` com texto, dashboard, números não verificados e erro de cada resposta, reexibido em ordem com `st.chat_message`; `st.chat_input` chama `responder` com o histórico em texto
    - Resposta com erro: `st.error` com a mensagem amigável, sem gráfico nem tabela, histórico preservado e `st.chat_input` disponível
    - Resposta normal: texto sem `unsafe_allow_html`, aviso dos números não verificados logo abaixo quando a lista não está vazia e, com pelo menos 1 amostra, `grafico_box` com o preço de referência e `tabela_fontes` com `LinkColumn`
    - _Requirements: 18.3, 18.5, 18.6, 19.5, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 21.6_

  - [ ]* 17.2 Escrever testes da aba Chat
    - Com `AppTest` e variáveis de ambiente vazias: aviso presente e nenhum `chat_input`
    - Com `agente.responder` substituído por função falsa: resposta com dashboard mostra gráfico e tabela; resposta sem amostras mostra só o texto; resposta com `erro` mostra `st.error`; números não verificados mostram o aviso junto com o texto
    - _Requirements: 18.3, 18.5, 18.6, 20.3, 20.5, 20.6_

- [ ] 18. Checkpoint da fase 3: parar e aguardar aprovação do usuário
  - Garantir que todos os testes passem (`pytest -q` em `revisa-preco/`) e perguntar ao usuário se surgirem dúvidas.
  - Pedir ao usuário que copie `.env.example` para `.env`, preencha `LLM_API_KEY` e `LLM_MODEL` (o agente não lê nem mostra a chave) e rode `streamlit run app.py`
  - Fazer 3 perguntas roteirizadas (um item coerente, um acima da mediana e um sem dados suficientes) e mostrar em cada uma o texto terminando em "O que revisar", o box plot com o preço do servidor marcado, a tabela de fontes com links clicáveis e a lista de números não verificados vazia
  - Confirmar que a aba "Revisão em lote" continua igual
  - Não iniciar a fase 4 sem aprovação explícita; se algo for recusado, corrigir e apresentar o checkpoint de novo
  - _Requirements: 26.4, 26.6, 26.7_

- [ ] 19. Fase 4: implementar o rodapé e a base legal
  - [ ] 19.1 Implementar `fmt_data`, `texto_rodape`, `render_rodape` e `render_base_legal` em `app.py`
    - `texto_rodape` como no design: "Fonte: PNCP, recorte informática, SC, DD/MM/AAAA a DD/MM/AAAA, baixado em DD/MM/AAAA." seguido do texto de limitação, com "não informado" no lugar de cada valor ausente
    - `render_base_legal`: bloco "Base legal" na barra lateral com o conteúdo de `base_legal.md`, ou aviso de arquivo não encontrado
    - Chamar a barra lateral antes das abas e o rodapé depois delas, sempre, inclusive quando a aba Chat mostra o aviso de LLM não configurado
    - _Requirements: 22.1, 22.2, 22.3, 22.5, 22.6_

  - [ ] 19.2 Escrever `base_legal.md` conferido nas fontes oficiais
    - Conferir o texto em planalto.gov.br (Lei 14.133/2021) e em gov.br/compras (IN SEGES/ME 65/2021) antes de escrever
    - Lei 14.133/2021, art. 23, caput e §1º, II; IN SEGES/ME 65/2021, art. 5º, II, e art. 6º (média, mediana ou menor valor sobre no mínimo 3 preços); nota sobre a aplicação a municípios (art. 187) e links das fontes oficiais
    - _Requirements: 22.4_

  - [ ]* 19.3 Escrever testes do rodapé e da base legal
    - `texto_rodape` com metadados completos, sem `periodo_inicio`, sem `data_download` e com `{}`; texto de limitação sempre presente; `render_base_legal` com arquivo ausente mostra o aviso
    - _Requirements: 22.2, 22.3, 22.5, 22.6_

- [ ] 20. Fase 4: criar o edital de exemplo e o README
  - [ ] 20.1 Montar `exemplos/edital_exemplo.csv` a partir da base real
    - Script descartável que testa descrições típicas com `revisar_item` e escolhe 5 itens com pelo menos 3 amostras cada
    - Preços de referência: a maioria perto da mediana e pelo menos 1 acima do limite superior do IQR ("acima" e "alerta_forte")
    - UTF-8, vírgula como separador, cabeçalho `descricao,unidade,quantidade,preco_referencia` e preço no formato `1234.56` (ou entre aspas, se usar `1.234,56`)
    - Rodar `revisar_lote(ler_edital(...))` e confirmar o resultado
    - _Requirements: 21.5, 24.1, 24.3, 24.4_

  - [ ]* 20.2 Escrever teste do edital de exemplo
    - Em `tests/test_artefatos.py`, pulado se a base real não existir: cabeçalho, 5 linhas válidas, cada item com pelo menos 3 amostras e status diferente de "dados insuficientes" e "entrada inválida", e pelo menos 1 item "acima" com nível "alerta_forte"
    - _Requirements: 24.1, 24.3, 24.4_

  - [ ] 20.3 Escrever `revisa-preco/README.md`
    - Seções de instalação, download dos dados, configuração do `.env`, execução, testes e limitações
    - Comandos `pip install -r requirements.txt`, `python baixar_dados.py --max-compras 200`, `python baixar_dados.py` e `streamlit run app.py`; instrução de copiar `.env.example` para `.env` e preencher `LLM_API_KEY` e `LLM_MODEL`, sem nenhum valor real de chave
    - Limitações do recorte fixo (informática, SC, últimos 12 meses), da cobertura incompleta de municípios pequenos, das descrições sem padrão e da variação do preço homologado com quantidade, região e data
    - Não alterar o `README.md` da raiz do workspace
    - _Requirements: 24.5_

  - [ ]* 20.4 Escrever teste de importação e dependências
    - Em `tests/test_artefatos.py`: os 5 módulos importam sem `ModuleNotFoundError` e cada pacote de terceiros importado por eles consta em `requirements.txt`
    - _Requirements: 24.2_

- [ ] 21. Fase 4 (opcional, só se houver tempo): implementar o rascunho da justificativa
  - [ ]* 21.1 Implementar `redigir_justificativa` e a guarda de divergência em `agente.py`
    - Uma única chamada ao LLM com o modelo preenchido e a instrução de reescrever só a prosa, mantendo os valores em R$, o nº de amostras, o período, os links e a citação da base legal
    - `divergencias_justificativa(modelo, reescrito)`: aponta valor em R$ do texto reescrito que difere mais de R$ 0,01 de todos os do modelo, e valor em R$, nº de amostras ou link do modelo ausente do texto reescrito
    - Erro do SDK devolve `None`, e a Interface usa o modelo preenchido
    - _Requirements: 25.2, 25.3, 25.5_

  - [ ]* 21.2 Implementar `montar_rascunho_justificativa` e o botão em `app.py`
    - Modelo fixo (`string.Template`) com descrição, unidade, nº de amostras, o período do rodapé, mediana, Q1, Q3, preço de referência, status, nível, todos os links de "fontes" e a citação da Lei 14.133/2021, art. 23, e da IN SEGES/ME 65/2021, com valores em `formatar_brl`
    - Botão "Gerar rascunho da justificativa" só nos expanders com status "acima", "abaixo" ou "coerente"
    - Sem LLM ou com erro: mostra o modelo; reescrita sem divergência: mostra a reescrita; com divergência: mostra o modelo e um aviso de que a reescrita foi descartada por divergência de números
    - _Requirements: 25.1, 25.3, 25.4, 25.5, 25.6_

  - [ ]* 21.3 Escrever testes do rascunho
    - `montar_rascunho_justificativa` com valores no formato R$ 1.234,56 e todos os links; `divergencias_justificativa` com valor alterado, link removido e texto fiel
    - _Requirements: 25.1, 25.5_

- [ ] 22. Checkpoint da fase 4: parar e aguardar aprovação final do usuário
  - Garantir que todos os testes passem (`pytest -q` em `revisa-preco/`) e perguntar ao usuário se surgirem dúvidas.
  - Mostrar o rodapé nas abas "Revisão em lote" e Chat (inclusive com o aviso de LLM não configurado) e o bloco "Base legal" na barra lateral
  - Processar `exemplos/edital_exemplo.csv` pelo botão "Usar exemplo da demo": 5 itens com 3 ou mais amostras cada e pelo menos 1 item "acima"
  - Apresentar o `README.md` e, se implementado, o rascunho da justificativa
  - Se algo for recusado, corrigir na fase 4 e apresentar o checkpoint de novo
  - _Requirements: 26.5, 26.6, 26.7_

## Notes

- Sub-tarefas marcadas com `*` são opcionais e podem ser puladas para chegar mais rápido à demo: todos os testes e a tarefa 21 (rascunho da justificativa), que o usuário pediu só se houver tempo. Se a tarefa 21 for pulada, o Requisito 25 fica sem implementação, e o checkpoint 22 não depende dela.
- **Tarefas 4 a 7 pausadas:** o download do PNCP (filtros, pipeline, geração da base e checkpoint da fase 1) está pausado porque o usuário forneceu os dados em `data/notebooks_pncp.csv`. As tarefas continuam no plano e só serão retomadas com aprovação explícita do usuário.
- **Fase 3A (tarefas 23 a 27):** depende só das tarefas 1.1, 2.1 e 2.4, já concluídas, e pode começar agora. Não altera `data/normas_api.py`, `data/notebooks_pncp.csv`, `app.py` nem `ferramentas.py` (o app Streamlit é feito em paralelo e usa `agente.responder`).
- As tarefas 15 e 16 previam um `agente.py` sobre as 4 ferramentas de `ferramentas.py`. Como a tarefa 26 cria `agente.py`, essas tarefas devem ser revistas antes de começar, para estender o agente do pivô em vez de recriá-lo.
- Cada checkpoint (tarefas 7, 14, 18, 22 e 27) **para** a implementação. A fase seguinte só começa com aprovação explícita do usuário (Requisito 26.6).
- Comandos demorados (download completo e `streamlit run app.py`) devem ser rodados pelo usuário no terminal quando o agente não puder mantê-los em execução.
- Testes do Hypothesis que usam a base sintética devem montá-la em nível de módulo ou usar `suppress_health_check=[HealthCheck.function_scoped_fixture]`.
- Os testes de propriedade e unitários usam a base sintética e as sessões falsas, nunca a rede nem a chave real. Só as tarefas 6.1, 6.2, 13.1 e 20.1 usam a API ou a base real. No pivô, a tarefa 23.1 baixa as normas (rede), a 24.1 lê a base fornecida e a 26.4 usa a chave real, só se `revisa-preco/.env` existir.
- Uma mudança do `LIMIAR_SCORE` em relação a 0,25 precisa de aprovação no checkpoint da fase 2, porque o Requisito 9.4 e o glossário citam esse valor.
- Cada tarefa cita os critérios de aceite que implementa, e cada teste de propriedade cita a propriedade do design e os critérios que valida.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "2.4", "3.2", "3.3"] },
    { "id": 3, "tasks": ["2.3", "3.4", "23.1", "24.1", "24.3"] },
    { "id": 4, "tasks": ["2.5", "3.5", "23.2", "24.2", "24.4", "25.1"] },
    { "id": 5, "tasks": ["25.2", "25.3", "25.5"] },
    { "id": 6, "tasks": ["25.4", "25.6", "26.1"] },
    { "id": 7, "tasks": ["25.7", "26.2"] },
    { "id": 8, "tasks": ["26.3", "26.4", "23.3"] },
    { "id": 9, "tasks": ["4.1"] },
    { "id": 10, "tasks": ["4.2"] },
    { "id": 11, "tasks": ["4.3", "4.4"] },
    { "id": 12, "tasks": ["5.1", "4.5"] },
    { "id": 13, "tasks": ["5.2", "4.6"] },
    { "id": 14, "tasks": ["5.3"] },
    { "id": 15, "tasks": ["5.4"] },
    { "id": 16, "tasks": ["6.1"] },
    { "id": 17, "tasks": ["6.2"] },
    { "id": 18, "tasks": ["8.1"] },
    { "id": 19, "tasks": ["8.2", "12.1"] },
    { "id": 20, "tasks": ["9.1", "8.3", "12.2"] },
    { "id": 21, "tasks": ["10.1", "8.4"] },
    { "id": 22, "tasks": ["10.6", "8.5"] },
    { "id": 23, "tasks": ["11.1", "8.6"] },
    { "id": 24, "tasks": ["12.3", "9.2"] },
    { "id": 25, "tasks": ["13.1", "9.3", "12.4"] },
    { "id": 26, "tasks": ["9.4"] },
    { "id": 27, "tasks": ["10.2"] },
    { "id": 28, "tasks": ["10.3"] },
    { "id": 29, "tasks": ["10.4"] },
    { "id": 30, "tasks": ["10.5"] },
    { "id": 31, "tasks": ["10.7"] },
    { "id": 32, "tasks": ["10.8"] },
    { "id": 33, "tasks": ["11.2"] },
    { "id": 34, "tasks": ["11.3"] },
    { "id": 35, "tasks": ["11.4"] },
    { "id": 36, "tasks": ["15.1"] },
    { "id": 37, "tasks": ["15.2"] },
    { "id": 38, "tasks": ["16.1", "15.3"] },
    { "id": 39, "tasks": ["16.3", "15.4"] },
    { "id": 40, "tasks": ["17.1", "16.2"] },
    { "id": 41, "tasks": ["16.4", "17.2"] },
    { "id": 42, "tasks": ["16.5"] },
    { "id": 43, "tasks": ["19.1", "19.2", "20.1", "20.3", "21.1"] },
    { "id": 44, "tasks": ["19.3", "20.2", "21.2"] },
    { "id": 45, "tasks": ["20.4", "21.3"] }
  ]
}
```
