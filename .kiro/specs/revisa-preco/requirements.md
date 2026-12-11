# Requirements Document

## Introduction

O **Revisa Preço** é uma demo de hackathon (1 dia, Softplan Futures) que ajuda agentes de contratação de prefeituras a revisar a pesquisa de preços de um edital **antes da publicação**. Para cada item do edital (descrição, unidade, quantidade, preço de referência), o sistema encontra compras similares homologadas no PNCP, calcula mediana e faixa de preço, classifica o preço de referência, aponta diferenças de especificação e cita o link público de cada compra usada como fonte.

Estes requisitos foram derivados do documento de design aprovado e descrevem o comportamento esperado das três camadas do sistema: o script offline de download (`baixar_dados.py` + `dados.py`), as ferramentas determinísticas (`ferramentas.py`) e a interface Streamlit com o agente Claude (`app.py` + `agente.py`). O recorte de dados é fixo: informática, UF = SC, últimos 12 meses, itens homologados.

Ficam fora do escopo: autenticação, persistência de sessões, deploy, cobertura nacional, atualização incremental da base e qualidade de código de produção. Todo o código fica em `revisa-preco/` na raiz do workspace.

**Pivô (Requisitos 27 a 31).** Durante a fase 1, o usuário forneceu `data/notebooks_pncp.csv` (preços homologados de notebooks do PNCP em todo o país) e `data/normas_api.py` (base de normas com busca BM25). O download do PNCP (Requisitos 1 a 7) fica pausado. A Fase 3A, aprovada pelo mantenedor, entrega antes da fase 2 a base de normas em JSON, uma cópia da base de notebooks sem dados de fornecedor, as ferramentas `buscar_precos` e `buscar_normas` em `busca.py` e o agente de precificação em `agente.py`, com linha de comando. Nesse recorte de notebooks, a comparação nacional é permitida, com prioridade para SC.

## Glossary

- **Sistema**: o conjunto completo do Revisa Preço.
- **Baixador**: o script `baixar_dados.py`, responsável por baixar o recorte do PNCP e gravar o CSV e os metadados.
- **Cliente_PNCP**: o cliente HTTP dentro do Baixador que faz paginação, limite de taxa, backoff e cache das APIs do PNCP.
- **Normalizador**: o módulo `dados.py`, responsável por carregar o CSV e normalizar descrição e unidade.
- **Buscador**: a ferramenta `buscar_similares`, que encontra itens homologados similares.
- **Calculador_Estatistico**: a ferramenta `estatisticas_preco`, que calcula estatísticas de preço.
- **Avaliador**: a ferramenta `avaliar_preco`, que classifica o preço de referência.
- **Comparador**: a ferramenta `comparar_especificacao`, que lista diferenças de especificação.
- **Revisor_Lote**: a função `revisar_lote`, que processa um edital inteiro sem LLM.
- **Agente**: o módulo `agente.py`, que conversa com o Claude por tool calling.
- **Despachante**: a função `despachar` dentro do Agente, que executa as ferramentas pedidas pelo LLM.
- **Interface**: o aplicativo Streamlit `app.py`.
- **PNCP**: Portal Nacional de Contratações Públicas, fonte pública dos dados.
- **IQR**: intervalo interquartil (Q3 − Q1); limite inferior = Q1 − 1,5·IQR, limite superior = Q3 + 1,5·IQR.
- **LIMIAR_SCORE**: similaridade mínima aceita na busca por TF-IDF, igual a 0,25.
- **COLUNAS_CSV**: lista fechada de colunas permitidas no CSV de dados.
- **CAMPOS_CANDIDATO_LLM**: lista fechada de campos de candidato enviados ao LLM.
- **Edital**: o CSV de entrada da aba de lote, com descrição, unidade, quantidade e preço de referência.
- **Servidor**: o agente de contratação (servidor público) que usa a Interface.
- **Mantenedor**: a pessoa que prepara a demo e aprova os checkpoints de cada fase.
- **Data de execução**: a data local em que o Baixador é executado.
- **Período de homologação**: o intervalo de datas de homologação aceito no recorte, da data de execução menos 365 dias até a data de execução, ambas inclusive.
- **Janela de datas**: um intervalo de no máximo 30 dias de datas de publicação usado em cada consulta de contratações ao PNCP.
- **FalhaPNCP**: a exceção levantada pelo Cliente_PNCP quando as 5 tentativas de uma requisição se esgotam sem resposta válida.
- **TERMOS_OBJETO**: lista fechada de termos de informática procurados no campo objetoCompra de uma compra.
- **TERMOS_ITEM**: lista fechada de termos de informática procurados na descrição de um item.
- **NCM_PREFIXOS**: lista fechada de prefixos de código NCM de produtos de informática.
- **TERMOS_EXCLUSAO**: lista fechada de termos que rejeitam um item no filtro de categoria (móveis, acessórios, serviços e suprimentos).
- **Lista fechada de marcas do Comparador**: a lista fixa de marcas que o Comparador reconhece no atributo marca.
- **Base**: as linhas de `data/itens_homologados.csv` carregadas e normalizadas pelo Normalizador.
- **Candidato**: uma linha da Base retornada pelo Buscador, com score e link público.
- **Amostra**: o preço homologado de um id distinto da Base usado pelo Calculador_Estatistico.
- **Score**: a similaridade TF-IDF por cosseno entre a descrição normalizada da consulta e a de uma linha da Base, de 0 a 1.
- **Link público**: o endereço `https://pncp.gov.br/app/editais/{cnpj}/{ano}/{sequencial}` de uma compra no PNCP.
- **Ids permitidos**: o conjunto de ids de candidatos retornados pelo Buscador durante a resposta atual do Agente, único conjunto de ids que o Despachante repassa às ferramentas.
- **Dashboard**: os dados do painel de uma resposta do Agente (preço de referência, amostras, estatísticas e avaliação), montados só com saídas das ferramentas.
- **Números não verificados**: a lista de valores em R$ do texto de uma resposta do Agente que não aparecem nas saídas das ferramentas.
- **Guarda de números**: a verificação que compara os valores em R$ de um texto com valores de referência (saídas das ferramentas ou modelo da justificativa).
- **Modelo da justificativa**: o texto fixo preenchido com os números, o período, as fontes e a base legal de um item da aba "Revisão em lote".
- **Checkpoint**: a apresentação das entregas de uma fase ao Mantenedor para aprovação.
- **Fase 3A**: fase extra do pivô, aprovada pelo Mantenedor, que entrega a Base_Normas, a Copia_Limpa, `busca.py` e o agente de precificação antes da fase 2.
- **Base_Notebooks_Original**: o arquivo `data/notebooks_pncp.csv` fornecido pelo usuário, com preços homologados de notebooks do PNCP em todo o país, incluindo as colunas de fornecedor `fornecedor` e `cnpj_fornecedor`.
- **Copia_Limpa**: o arquivo `data/notebooks_limpo.csv`, cópia da Base_Notebooks_Original sem as colunas `fornecedor` e `cnpj_fornecedor`.
- **Limpador**: o script `limpar_notebooks.py`, que gera e verifica a Copia_Limpa.
- **Base_Notebooks**: as linhas da Copia_Limpa com status "valido", data de resultado válida, valor unitário maior que zero e link público válido, carregadas em memória pelo Buscador_Precos.
- **Data de resultado válida**: texto no formato AAAA-MM-DD que forma uma data real de calendário entre 2021-04-01 (publicação da Lei 14.133/2021) e a data do carregamento, inclusive.
- **Base_Normas**: o arquivo `data/kb/base_normas.json`, com os trechos da Lei 14.133/2021 e da IN SEGES/ME 65/2021 divididos por artigo.
- **Trecho**: um registro da Base_Normas com as chaves fonte, referencia, url, tipo, texto e id.
- **Gerador_Normas**: o script `gerar_normas.py`, que monta a Base_Normas reutilizando as funções de `data/normas_api.py`.
- **Buscador_Precos**: a ferramenta `buscar_precos` de `busca.py`, que busca notebooks similares na Base_Notebooks com prioridade para SC, calcula estatísticas e avalia o preço de referência.
- **Buscador_Normas**: a ferramenta `buscar_normas` de `busca.py`, que busca Trechos na Base_Normas por BM25.
- **Atributos estruturados**: processador (cpu), geração do processador (geracao), memória RAM em GB (ram_gb), armazenamento em GB (ssd_gb) e tela em polegadas (tela_pol).
- **LIMIAR_PRECOS**: score combinado mínimo de um Notebook similar, igual a 0,25.
- **Notebook similar**: linha da Base_Notebooks com score combinado maior ou igual a LIMIAR_PRECOS para a consulta.
- **Escopo**: o recorte geográfico usado pelo Buscador_Precos em uma consulta, "SC" ou "nacional".

## Requirements

### Requirement 1: Download do recorte do PNCP

**User Story:** Como agente de contratação, quero que o sistema baixe compras homologadas de informática em SC dos últimos 12 meses do PNCP, para que eu tenha uma base real de preços para comparação.

#### Acceptance Criteria

1. WHEN o Baixador é executado sem os parâmetros `--uf` e `--modalidades`, THE Baixador SHALL consultar as contratações do PNCP somente para a UF "SC" e somente para a modalidade Pregão Eletrônico (código 6).
2. WHERE o parâmetro `--modalidades` é informado com uma lista de um ou mais códigos inteiros positivos, THE Baixador SHALL consultar somente as modalidades informadas, sem consultar o código 6 se ele não estiver na lista.
3. WHERE o parâmetro `--uf` é informado com uma sigla de 2 letras, THE Baixador SHALL usar a sigla informada no lugar de "SC" em todas as consultas de contratações.
4. IF uma compra listada pelo PNCP tem situacaoCompraId diferente de 1 ("Divulgada no PNCP") ou sem esse campo, THEN THE Baixador SHALL descartar a compra sem consultar os seus itens.
5. IF um item de uma compra aceita tem situacaoCompraItem diferente de 2 ("Homologado"), ou materialOuServico diferente de "M" (material), ou temResultado falso ou ausente, THEN THE Baixador SHALL descartar o item sem consultar os seus resultados.
6. WHEN o Baixador recebe os resultados de um item elegível, THE Baixador SHALL gravar uma única linha para o item com o resultado escolhido entre os que têm situacaoCompraItemResultadoId igual a 1 ("Informado") e valorUnitarioHomologado maior que zero. O resultado escolhido é o de menor ordemClassificacaoSrp, com ordemClassificacaoSrp ausente tratada como 1 e empate decidido pelo menor sequencialResultado.
7. THE Baixador SHALL gravar no CSV apenas itens cuja data de homologação está entre a data de execução menos 365 dias e a data de execução, ambas inclusive (período de homologação). A data de homologação é a data (AAAA-MM-DD) do campo dataResultado do resultado escolhido, ou do campo dataInclusao quando dataResultado está ausente.
8. WHERE o parâmetro `--max-compras N` é informado com N inteiro maior ou igual a 1, THE Baixador SHALL consultar os itens de no máximo N compras no total, somando todas as modalidades e janelas. Contam para esse limite apenas as compras aceitas pelo critério 4 e pelo filtro de objeto de informática (Requirement 2, critério 1).
9. WHEN o Baixador consulta as contratações de uma modalidade, THE Baixador SHALL cobrir as datas de publicação desde 60 dias antes do início do período de homologação até a data de execução, em janelas consecutivas de no máximo 30 dias, sem lacunas nem sobreposição entre janelas.
10. IF um item elegível não possui nenhum resultado com situacaoCompraItemResultadoId igual a 1 e valorUnitarioHomologado maior que zero, ou o resultado escolhido não possui dataResultado nem dataInclusao, THEN THE Baixador SHALL descartar o item sem gravá-lo no CSV e SHALL continuar no item seguinte.
11. IF o parâmetro `--uf` não é uma sigla de 2 letras, ou `--modalidades` contém um valor que não é inteiro positivo, ou `--max-compras` não é inteiro maior ou igual a 1, THEN THE Baixador SHALL encerrar com código de saída diferente de zero e uma mensagem de erro indicando o parâmetro inválido, antes de qualquer requisição ao PNCP e sem gravar nem alterar `data/itens_homologados.csv` e `data/metadados.json`.

### Requirement 2: Filtro de categoria informática

**User Story:** Como agente de contratação, quero que apenas itens de informática entrem na base, para que as comparações usem produtos realmente comparáveis.

#### Acceptance Criteria

1. WHEN o Baixador avalia uma compra retornada pela listagem do PNCP, THE Baixador SHALL aceitar a compra somente se o campo objetoCompra contém pelo menos um termo da lista TERMOS_OBJETO, segundo a regra de correspondência do critério 4, tratando objetoCompra ausente como texto vazio, que não contém nenhum termo.
2. WHEN o Baixador avalia um item de uma compra aceita, THE Baixador SHALL aceitar o item no filtro de categoria somente se (a) o código NCM, após a remoção de todos os caracteres que não são dígitos, começa com um prefixo de NCM_PREFIXOS, ou (b) a descrição contém pelo menos um termo de TERMOS_ITEM segundo a regra do critério 4. Um NCM ausente ou sem dígitos não satisfaz (a), e uma descrição ausente é tratada como texto vazio. Por exemplo, o NCM "8471.30.12" satisfaz (a) pelo prefixo 8471.
3. IF a descrição do item contém algum termo da lista TERMOS_EXCLUSAO segundo a regra do critério 4, THEN THE Baixador SHALL rejeitar o item mesmo que o NCM comece com um prefixo de NCM_PREFIXOS ou que a descrição contenha um termo de TERMOS_ITEM. Por exemplo, um item com descrição "Cartucho de tinta para impressora" e NCM "8471.30.12" é rejeitado.
4. THE Baixador SHALL considerar que um texto contém um termo quando, após a normalização do texto pela mesma regra de descrição do Normalizador (Requisito 8, critérios 2 e 4), o termo aparece como sequência de palavras inteiras, delimitada pelo início ou fim do texto, por espaço ou por ponto, admitindo "s" ou "es" logo após a última palavra do termo. Assim, "Aquisição de COMPUTADORES" contém "computador" e "HD externo capacidade 1 TB" não contém "capa".
5. WHEN o Baixador rejeita uma compra pelo filtro de categoria, THE Baixador SHALL descartar a compra sem consultar seus itens no PNCP.
6. WHEN o Baixador rejeita um item pelo filtro de categoria, THE Baixador SHALL descartar o item sem consultar seus resultados no PNCP e sem gravar linha do item no CSV.

### Requirement 3: Paginação completa das consultas

**User Story:** Como agente de contratação, quero que o download percorra todas as páginas do PNCP sem repetir registros, para que a base fique completa e sem duplicatas.

#### Acceptance Criteria

1. WHEN o Cliente_PNCP lista contratações de uma combinação de janela, modalidade e UF, THE Cliente_PNCP SHALL solicitar páginas com tamanhoPagina igual a 50, começando em pagina igual a 1 e incrementando o número da página de 1 em 1, sem pedir página de número maior que o totalPaginas da última resposta recebida.
2. THE Cliente_PNCP SHALL entregar cada registro recebido em cada página exatamente uma vez, na ordem das páginas e, dentro de cada página, na ordem em que a API devolveu os registros, e SHALL pedir cada número de página no máximo uma vez por listagem, sem contar as novas tentativas de rede do Requirement 4.
3. WHEN uma resposta HTTP 204 é recebida, ou uma página chega sem registros (campo data ausente ou vazio na listagem de contratações; lista vazia na listagem de itens), THE Cliente_PNCP SHALL tratar a página como lista vazia, encerrar a paginação daquela listagem sem pedir a página seguinte e manter os registros das páginas anteriores já entregues.
4. WHEN o Cliente_PNCP lista itens de uma compra, THE Cliente_PNCP SHALL solicitar páginas com tamanhoPagina igual a 50, começando em pagina igual a 1 e incrementando de 1 em 1, pedir a página seguinte somente quando a página corrente retornar exatamente 50 itens e, ao receber uma página com menos de 50 itens, devolver a lista com os itens de todas as páginas recebidas.
5. WHEN o Cliente_PNCP recebe uma página de contratações com registros cujo paginasRestantes é menor ou igual a zero ou está ausente, ou cujo número de página é maior ou igual a totalPaginas, THE Cliente_PNCP SHALL entregar os registros dessa página e encerrar a paginação sem pedir a página seguinte, tratando totalPaginas ausente como igual ao número da página corrente.
6. IF a requisição de uma página retorna HTTP 4xx diferente de 429, THEN THE Cliente_PNCP SHALL tratar a página como lista vazia, encerrar a paginação daquela listagem sem pedir a página seguinte e manter os registros das páginas anteriores já entregues.
7. IF FalhaPNCP é levantada ao pedir uma página, THEN THE Cliente_PNCP SHALL propagar FalhaPNCP ao Baixador sem pedir as páginas seguintes daquela listagem e, na listagem de itens de uma compra, sem devolver a lista parcial dos itens já recebidos.

### Requirement 4: Limite de taxa, backoff e cache

**User Story:** Como agente de contratação, quero que o download respeite o PNCP e se recupere de instabilidade, para que a coleta termine sem sobrecarregar a API pública.

#### Acceptance Criteria

1. THE Cliente_PNCP SHALL manter entre o início de duas requisições de rede consecutivas, incluindo novas tentativas, um intervalo mínimo igual ao valor em segundos informado por `--intervalo` (maior ou igual a 0), com padrão de 0,25 segundo, que corresponde a no máximo 4 requisições por segundo.
2. IF uma resposta HTTP 429, 500, 502, 503 ou 504, um timeout (mais de 10 segundos para conectar ou mais de 60 segundos para ler a resposta) ou um erro de conexão ocorre, THEN THE Cliente_PNCP SHALL repetir a requisição após uma espera de backoff de min(60, 2·2^(n−1)) segundos multiplicada por um fator de jitter aleatório entre 0,8 e 1,2, onde n é o número da tentativa que falhou (esperas base de 2, 4, 8, 16 e 32 segundos), com no máximo 5 tentativas no total por requisição, contando a primeira.
3. IF uma resposta HTTP 429, 500, 502, 503 ou 504 traz o cabeçalho Retry-After com valor numérico em segundos, THEN THE Cliente_PNCP SHALL esperar o maior valor entre o Retry-After e a espera de backoff antes da nova tentativa.
4. IF o cabeçalho Retry-After está ausente ou não é numérico (por exemplo, em formato de data), THEN THE Cliente_PNCP SHALL usar somente a espera de backoff, que nunca passa de 72 segundos (teto de 60 segundos com jitter de +20%).
5. IF as 5 tentativas de uma requisição terminam em HTTP 429, 500, 502, 503, 504, timeout ou erro de conexão, THEN THE Cliente_PNCP SHALL levantar FalhaPNCP com a URL da requisição depois de exatamente 5 requisições de rede.
6. IF uma resposta HTTP 4xx diferente de 429 é recebida, THEN THE Cliente_PNCP SHALL registrar no log o código HTTP e a URL e devolver ao chamador ausência de dados, tratada como lista vazia, sem nova tentativa e sem levantar FalhaPNCP.
7. WHEN uma resposta HTTP 200 ou 204 é recebida, THE Cliente_PNCP SHALL gravar o conteúdo da resposta no cache em disco em `data/_cache/`, associado à URL e aos parâmetros da requisição.
8. WHEN uma requisição com a mesma URL e os mesmos parâmetros já possui resposta no cache, THE Cliente_PNCP SHALL devolver o conteúdo do cache sem fazer requisição de rede, sem aguardar o intervalo mínimo e sem somar a requisição ao contador de requisições.
9. WHERE o parâmetro `--sem-cache` é informado, THE Cliente_PNCP SHALL fazer todas as requisições pela rede, sem ler nem gravar arquivos em `data/_cache/`.
10. IF FalhaPNCP ocorre durante o download, THEN THE Baixador SHALL registrar a falha no log com a URL ou a janela de datas afetada, somar 1 ao contador de falhas gravado em `data/metadados.json` e continuar no próximo item, compra ou janela de datas, sem interromper a execução.
11. IF uma requisição termina sem resposta HTTP 200 ou 204, por resposta 4xx diferente de 429 ou por FalhaPNCP, THEN THE Cliente_PNCP SHALL não gravar nada no cache para essa URL e esses parâmetros, de modo que uma nova execução refaça a requisição pela rede.
12. WHEN o download termina com o contador de falhas maior que zero, THE Baixador SHALL gravar `data/itens_homologados.csv` com todas as linhas coletadas com sucesso e encerrar com código de saída 0.

### Requirement 5: Arquivo de dados CSV

**User Story:** Como agente de contratação, quero a base gravada em um CSV com campos claros e link público, para que eu possa auditar cada preço na fonte oficial.

#### Acceptance Criteria

1. WHEN o download termina e a verificação de ausência de dados pessoais do Requisito 7 passa, THE Baixador SHALL gravar o recorte em `data/itens_homologados.csv`, dentro de `revisa-preco/`. A gravação SHALL substituir integralmente qualquer versão anterior do arquivo. O arquivo SHALL ter uma linha de cabeçalho, presente mesmo quando o recorte tem zero itens, e exatamente as 17 colunas de COLUNAS_CSV, nesta ordem: id, id_compra, orgao, municipio, uf, modalidade, data_homologacao, numero_item, descricao, codigo_catalogo, catalogo, ncm, unidade, quantidade, valor_unitario_estimado, valor_unitario_homologado e link.
2. THE Baixador SHALL gerar para cada linha um id no formato `{cnpj}-{ano}-{sequencial}-{numeroItem}`. Nesse id, o CNPJ do órgão tem 14 dígitos sem máscara (sem pontos, barra ou hífen), e o ano, o sequencial e o número do item são inteiros sem zeros à esquerda (ex.: `83845701000159-2026-55-1`). Duas linhas do CSV não podem ter o mesmo id, mesmo quando o mesmo item é lido mais de uma vez durante o download.
3. WHEN o item tem código de catálogo CATMAT/CATSER preenchido, THE Baixador SHALL gravar o código como texto, sem alteração, na coluna codigo_catalogo e o nome do catálogo (ex.: CATMAT) na coluna catalogo.
4. IF o item tem orçamento sigiloso e o valor unitário estimado está ausente, nulo ou igual a zero, THEN THE Baixador SHALL gravar valor_unitario_estimado vazio e manter a linha no CSV com valor_unitario_homologado preenchido.
5. THE Sistema SHALL listar `data/_cache/` no `.gitignore`, de modo que nenhum arquivo de `data/_cache/` seja rastreado pelo git.
6. THE Baixador SHALL gravar na coluna link de cada linha o endereço `https://pncp.gov.br/app/editais/{cnpj}/{ano}/{sequencial}`. Nesse endereço, o CNPJ do órgão tem 14 dígitos sem máscara, e o ano e o sequencial da compra são inteiros sem zeros à esquerda (ex.: `https://pncp.gov.br/app/editais/83845701000159/2026/55`). Todas as linhas da mesma compra SHALL ter o mesmo link.
7. IF o código de catálogo, o nome do catálogo ou o código NCM do item está ausente, nulo ou vazio, THEN THE Baixador SHALL gravar valor vazio na coluna correspondente (codigo_catalogo, catalogo ou ncm) e manter a linha no CSV.
8. THE Sistema SHALL manter `data/itens_homologados.csv` rastreado pelo git, sem nenhuma regra do `.gitignore` que ignore esse arquivo.
9. THE Baixador SHALL gravar o CSV em codificação UTF-8, com vírgula como separador e com os seguintes formatos: data_homologacao como AAAA-MM-DD; numero_item como número inteiro; quantidade, valor_unitario_estimado e valor_unitario_homologado como números com ponto decimal. Cada valor vazio SHALL ser gravado como campo vazio, sem texto substituto como "None", "nan" ou "0".

### Requirement 6: Metadados e resumo do download

**User Story:** Como agente de contratação, quero ver os metadados e um resumo do download, para que eu confirme o recorte e a data da coleta no checkpoint da fase 1.

#### Acceptance Criteria

1. WHEN o Baixador termina de gravar `data/itens_homologados.csv`, THE Baixador SHALL gravar `data/metadados.json` com os seguintes campos: a fonte (PNCP); a UF e as modalidades efetivamente consultadas, sejam os valores padrão ou os informados por `--uf` e `--modalidades`; a categoria "informática"; a data inicial e a data final do período de homologação do recorte, no formato AAAA-MM-DD; a data do download; as contagens de linhas, compras, órgãos, municípios, requisições e falhas; o valor de `--max-compras`, nulo quando o parâmetro não é informado; e os filtros aplicados, com o conteúdo das listas TERMOS_OBJETO, TERMOS_ITEM, NCM_PREFIXOS e TERMOS_EXCLUSAO.
2. WHEN o Baixador grava `data/metadados.json`, THE Baixador SHALL registrar a data do download com data, hora com precisão de segundos e fuso horário, no formato AAAA-MM-DDTHH:MM:SS±HH:MM, e esse instante deve ficar entre o início e o fim da execução do Baixador.
3. WHEN o Baixador termina de gravar `data/metadados.json`, THE Baixador SHALL imprimir no terminal um resumo com número de linhas, número de compras, número de órgãos, número de municípios, período (data inicial e data final no formato DD/MM/AAAA), data do download (DD/MM/AAAA) e as 5 primeiras linhas do CSV gravado, ou todas as linhas se o CSV tiver menos de 5. Cada número, o período e a data impressos devem ser iguais aos valores gravados em `data/metadados.json`.
4. THE Baixador SHALL gravar em `data/metadados.json` as seguintes contagens, todas tiradas do CSV gravado: o número de linhas é igual ao número de linhas de dados do CSV, sem contar o cabeçalho; o número de compras é igual ao número de valores distintos de id_compra; o número de órgãos é igual ao número de valores distintos de orgao; e o número de municípios é igual ao número de valores distintos de municipio.
5. THE Baixador SHALL gravar em `data/metadados.json` duas contagens da execução: o número de requisições HTTP enviadas ao PNCP, contando novas tentativas e sem contar respostas reutilizadas do cache; e o número de falhas, igual ao número de ocorrências de FalhaPNCP registradas conforme o critério 10 do Requisito 4.
6. IF a verificação de dados pessoais levanta ValueError conforme o critério 3 do Requisito 7, THEN THE Baixador SHALL encerrar sem gravar `data/metadados.json` e sem imprimir o resumo, e qualquer `data/metadados.json` já existente deve permanecer inalterado.

### Requirement 7: Ausência de dados pessoais de fornecedor

**User Story:** Como responsável pela contratação, quero garantir que nenhum dado pessoal de fornecedor entre na base, para que o sistema respeite a privacidade e a LGPD.

#### Acceptance Criteria

1. THE Baixador SHALL montar cada linha extraída com exatamente as 17 chaves da lista fechada COLUNAS_CSV, nesta ordem: id, id_compra, orgao, municipio, uf, modalidade, data_homologacao, numero_item, descricao, codigo_catalogo, catalogo, ncm, unidade, quantidade, valor_unitario_estimado, valor_unitario_homologado, link; e SHALL ignorar todos os campos de fornecedor do resultado (niFornecedor, nomeRazaoSocialFornecedor, tipoPessoa, porteFornecedorId, porteFornecedorNome, naturezaJuridicaId, naturezaJuridicaNome, localidadeFornecedor, codigoPais), de modo que nenhum valor desses campos apareça em nenhuma coluna da linha, mesmo quando esses campos vêm preenchidos na resposta do PNCP.
2. WHEN o Baixador termina a coleta de todas as janelas de data e monta o conjunto final de linhas, THE Baixador SHALL executar a verificação de ausência de dados pessoais sobre todas as linhas e colunas do conjunto, antes de gravar o CSV e o arquivo de metadados. A verificação confere que: (a) os nomes das colunas são iguais a COLUNAS_CSV, na mesma ordem, sem colunas a mais nem a menos; (b) nenhum nome de coluna contém, sem distinção entre maiúsculas e minúsculas, os trechos fornecedor, cpf, ni_, razao_social_fornecedor, porte ou natureza_juridica; (c) nenhum valor de texto contém uma sequência no formato de CPF com máscara (3 dígitos, ponto, 3 dígitos, ponto, 3 dígitos, hífen, 2 dígitos, como 123.456.789-09).
3. IF qualquer uma das conferências (a), (b) ou (c) do critério 2 falha, THEN THE Baixador SHALL levantar ValueError e encerrar com código de saída diferente de zero, sem criar, alterar ou sobrescrever o CSV e o arquivo de metadados.
4. THE Baixador SHALL gravar como único identificador cadastral o CNPJ de 14 dígitos do órgão público da compra, presente apenas nos campos id, id_compra e link, com o mesmo CNPJ nos três campos de cada linha.
5. IF a verificação de ausência de dados pessoais falha, THEN THE Baixador SHALL exibir uma mensagem de erro que indique qual conferência falhou e identifique a origem do problema: os nomes das colunas ausentes, extras ou proibidas, ou o id da linha e o nome da coluna onde está o valor no formato de CPF. A mensagem SHALL omitir o próprio valor encontrado.

### Requirement 8: Normalização de descrição e unidade

**User Story:** Como agente de contratação, quero que descrições e unidades sejam normalizadas, para que itens escritos de formas diferentes sejam comparados de maneira justa.

#### Acceptance Criteria

1. WHEN o Normalizador carrega o CSV, THE Normalizador SHALL acrescentar em memória a coluna descricao_norm, calculada a partir da coluna descricao, e a coluna unidade_norm, calculada a partir da coluna unidade, sem regravar o arquivo CSV e sem alterar os valores das colunas de COLUNAS_CSV.
2. THE Normalizador SHALL normalizar a descrição convertendo-a para minúsculas, removendo acentos, trocando a vírgula entre dois dígitos por ponto, substituindo por um espaço cada caractere fora do conjunto `[a-z0-9. ]` e cada ponto que não esteja entre dois dígitos, e eliminando espaços duplos e espaços nas pontas, de modo que "Monitor LED, Tela 21,5 (Resolução Full-HD)" produza "monitor led tela 21.5 resolucao full hd".
3. THE Normalizador SHALL produzir exatamente o mesmo texto ao normalizar uma descrição ou uma unidade já normalizada (idempotência), de modo que "8gb" continue "8gb" e "un" continue "un".
4. THE Normalizador SHALL unificar um número inteiro ou decimal seguido, com ou sem espaço, de um sufixo de medida que forma uma palavra inteira em um único token canônico, conforme a lista "gb" (gb, giga, gigas, gigabyte, gigabytes), "tb" (tb, tera, teras, terabyte, terabytes), "mb" (mb, megabyte, megabytes), "ghz", "mhz", "hz", "va", "w" (w, watt, watts) e "pol" (pol, polegada, polegadas e as aspas `"`, `''`, `“` ou `”` logo após o número), de modo que "8 GB", "8gb" e "8 Giga" produzam "8gb", `15,6"` e "15.6 polegadas" produzam "15.6pol", e "1 Gbps" produza "1 gbps".
5. THE Normalizador SHALL normalizar a unidade com as mesmas regras de normalização da descrição e então converter cada alias conhecido para a forma canônica, conforme a lista "un" (un, und, unid, unidade, unidades, u, pc, peca, pecas, unitario), "cx" (cx, caixa, caixas), "pct" (pct, pacote, pacotes), "kit" (kit, kits), "conj" (conj, conjunto, conjuntos), "par" (par, pares), "m" (m, metro, metros), "m2" (m2, metro quadrado) e "rolo" (rolo, rolos, rl), de modo que "UN", "Unidade", "UND", "UNID." e "peça" produzam "un".
6. WHEN o Normalizador carrega o CSV, THE Normalizador SHALL descartar toda linha cujo valor_unitario_homologado está vazio, não é numérico ou é menor ou igual a zero, mantendo todas as linhas com valor_unitario_homologado maior que zero.
7. IF a descrição ou a unidade de entrada está vazia, é nula ou contém apenas caracteres removidos pela normalização, THEN THE Normalizador SHALL produzir texto vazio ("") como valor normalizado correspondente, sem interromper o carregamento do CSV.
8. IF a unidade normalizada não corresponde a nenhum alias da lista do critério 5, THEN THE Normalizador SHALL usar como unidade_norm o próprio texto normalizado da unidade, sem mapeá-lo para outra forma canônica, de modo que "Resma" produza "resma" e "Caixa c/ 10" produza "caixa c 10".

### Requirement 9: Busca de similares

**User Story:** Como agente de contratação, quero encontrar compras similares com score e link, para que eu saiba quais homologações embasam a comparação.

#### Acceptance Criteria

1. WHEN o Buscador recebe descrição, unidade e um valor inteiro de k (incluindo zero e valores negativos), THE Buscador SHALL retornar no máximo min(max(k, 1), 20) candidatos, usando k = 20 quando k não é informado, e SHALL informar na saída um número de candidatos igual ao tamanho da lista de candidatos retornada.
2. THE Buscador SHALL retornar apenas candidatos cuja unidade normalizada pelo Normalizador é igual à unidade normalizada da consulta, sem relaxar esse filtro quando a busca encontra menos de 3 candidatos.
3. WHEN o Buscador recebe um código de catálogo não vazio, informado como parâmetro ou, na ausência do parâmetro, extraído da descrição, e a base contém pelo menos 3 linhas com esse código e a mesma unidade normalizada da consulta, THE Buscador SHALL registrar o método "catalogo" na saída e retornar apenas linhas com esse código e essa unidade, sem aplicar o LIMIAR_SCORE.
4. WHEN o Buscador recebe uma consulta sem código de catálogo (nem informado, nem extraído da descrição), ou com um código presente em menos de 3 linhas com a mesma unidade normalizada da consulta, THE Buscador SHALL registrar o método "tfidf" na saída e retornar apenas candidatos com score maior ou igual a LIMIAR_SCORE (0,25).
5. THE Buscador SHALL ordenar os candidatos por score em ordem não crescente, mantendo a ordem das linhas na base em caso de empate, com cada score no intervalo de 0 a 1, inclusive.
6. THE Buscador SHALL incluir em cada candidato o id, a descrição, o órgão, o município, a data de homologação, o valor_unitario_homologado, o score e o link público da compra no formato `https://pncp.gov.br/app/editais/{cnpj}/{ano}/{sequencial}`.
7. THE Buscador SHALL calcular o score de cada candidato, tanto no método "catalogo" quanto no método "tfidf", como a similaridade TF-IDF por cosseno entre a descrição normalizada da consulta e a descrição normalizada do candidato.
8. IF nenhuma linha da base atende ao filtro de unidade e ao critério do método aplicado, THEN THE Buscador SHALL retornar uma lista de candidatos vazia, número de candidatos igual a 0, "fontes" vazia e um aviso indicando que nenhum similar foi encontrado no recorte, sem levantar exceção.

### Requirement 10: Estatísticas de preço

**User Story:** Como agente de contratação, quero estatísticas confiáveis dos preços similares, para que eu compare meu preço de referência com mediana e faixa de mercado.

#### Acceptance Criteria

1. WHEN o Calculador_Estatistico recebe uma lista de 0 ou mais ids, THE Calculador_Estatistico SHALL calcular n, mediana, média, Q1, Q3, mínimo, máximo e IQR sobre os valores unitários homologados finitos e maiores que zero dos ids existentes na base. Cada id distinto conta uma única vez, e n é igual ao número desses valores.
2. WHILE n é maior ou igual a 1, THE Calculador_Estatistico SHALL garantir minimo ≤ q1 ≤ mediana ≤ q3 ≤ maximo, minimo ≤ media ≤ maximo, IQR = Q3 − Q1 ≥ 0, limite inferior = Q1 − 1,5·IQR e limite superior = Q3 + 1,5·IQR, e SHALL incluir os dois limites na saída.
3. THE Calculador_Estatistico SHALL calcular Q1, mediana e Q3 como os percentis 25, 50 e 75 pelo método linear de numpy.percentile e SHALL registrar na saída o método de quartil com o valor "numpy.percentile linear".
4. THE Calculador_Estatistico SHALL marcar como outlier todo valor estritamente menor que Q1 − 1,5·IQR, com tipo "abaixo", ou estritamente maior que Q3 + 1,5·IQR, com tipo "acima". A comparação usa quartis e limites antes do arredondamento, um valor igual a um limite não é outlier, e cada outlier informa id, valor homologado e link público.
5. THE Calculador_Estatistico SHALL retornar os mesmos valores de n, mediana, média, Q1, Q3, mínimo, máximo, IQR e limites, e o mesmo conjunto de outliers, para qualquer permutação dos ids informados e para qualquer repetição de um id. Um id repetido conta uma única vez.
6. THE Calculador_Estatistico SHALL listar os ids informados que não existem na base, cada um uma única vez e na ordem da primeira ocorrência na entrada. Esses ids ficam fora de n, das amostras e das fontes.
7. IF a lista de ids é vazia ou nenhum id informado existe na base, THEN THE Calculador_Estatistico SHALL retornar n igual a 0, lista de outliers vazia e lista de fontes vazia, sem mediana, média, Q1, Q3, mínimo, máximo, IQR e limites, e sem indicar erro.
8. WHEN o Calculador_Estatistico retorna estatísticas com n maior ou igual a 1, THE Calculador_Estatistico SHALL arredondar mediana, média, Q1, Q3, mínimo, máximo, IQR, limite inferior e limite superior para 2 casas decimais na saída.
9. WHEN o Calculador_Estatistico calcula estatísticas, THE Calculador_Estatistico SHALL incluir na saída uma amostra por id distinto encontrado na base, com id, valor homologado e link público, e SHALL incluir na lista de fontes os links dessas amostras, sem repetição.

### Requirement 11: Avaliação do preço de referência

**User Story:** Como agente de contratação, quero classificar meu preço de referência como coerente, acima ou abaixo, para que eu saiba onde há risco antes de publicar o edital.

#### Acceptance Criteria

1. IF o preço de referência não é um número finito maior que zero (incluindo 0, valores negativos, NaN, +∞ e −∞), THEN THE Avaliador SHALL retornar, sem lançar exceção e independentemente do número de amostras, um resultado com indicação de erro de preço de referência inválido, sem status, sem nível e com lista de fontes vazia.
2. IF o preço de referência é válido e o número de amostras n recebido do Calculador_Estatistico é menor que 3 (incluindo n = 0), THEN THE Avaliador SHALL retornar status "dados insuficientes", nível nulo, o valor de n e uma mensagem informando o número de amostras encontrado e o mínimo de 3 exigido, sem incluir mediana, faixa Q1–Q3, limites do IQR nem diferença percentual.
3. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador recebe um preço de referência válido maior ou igual a Q1 e menor ou igual a Q3, THE Avaliador SHALL classificar o status como "coerente" e o nível como "ok".
4. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador recebe um preço de referência válido estritamente maior que Q3, THE Avaliador SHALL classificar o status como "acima".
5. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador recebe um preço de referência válido estritamente menor que Q1, THE Avaliador SHALL classificar o status como "abaixo".
6. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador recebe um preço de referência válido estritamente menor que o limite inferior do IQR (Q1 − 1,5·IQR) ou estritamente maior que o limite superior do IQR (Q3 + 1,5·IQR), THE Avaliador SHALL classificar o nível como "alerta_forte".
7. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador recebe um preço de referência válido maior ou igual ao limite inferior do IQR e estritamente menor que Q1, ou estritamente maior que Q3 e menor ou igual ao limite superior do IQR, THE Avaliador SHALL classificar o nível como "revisar".
8. WHILE o número de amostras é maior ou igual a 3, THE Avaliador SHALL garantir que, para dois preços válidos p1 menor que p2 avaliados com as mesmas estatísticas, o posto da classificação de p1 é menor ou igual ao de p2, sendo os postos 1 = abaixo/alerta_forte, 2 = abaixo/revisar, 3 = coerente/ok, 4 = acima/revisar e 5 = acima/alerta_forte.
9. WHILE o número de amostras é maior ou igual a 3, WHEN o Avaliador classifica um preço de referência válido, THE Avaliador SHALL retornar, junto com status e nível, o preço de referência, n, a mediana, a faixa [Q1, Q3], os limites do IQR [limite inferior, limite superior], a diferença percentual em relação à mediana calculada como (preço de referência − mediana) / mediana × 100 e arredondada a 1 casa decimal (nula quando a mediana não é maior que zero) e uma mensagem descrevendo o status e o nível atribuídos.
10. THE Avaliador SHALL comparar o preço de referência com Q1, Q3 e os limites do IQR exatamente como recebidos do Calculador_Estatistico, sem recalcular esses valores.
11. WHEN o Avaliador retorna status "dados insuficientes" ou uma classificação "coerente", "acima" ou "abaixo", THE Avaliador SHALL incluir na saída as mesmas fontes, na mesma ordem, recebidas do Calculador_Estatistico.

### Requirement 12: Comparação de especificação

**User Story:** Como agente de contratação, quero ver em que a especificação do meu item difere dos similares, para que eu identifique exigências que restringem o mercado ou justificam o preço.

#### Acceptance Criteria

1. WHEN o Comparador recebe uma descrição de item e uma lista de similares, THE Comparador SHALL extrair da descrição do item e da descrição de cada similar analisado os atributos técnicos processador, geração do processador, memória RAM, armazenamento, tela, resolução, sistema operacional, garantia e marca, considerando apenas marcas da lista fechada de marcas do Comparador. As duas descrições devem ser normalizadas antes pelo Normalizador. O Comparador SHALL tratar como ausente todo atributo não encontrado, tratar um similar sem descrição como similar sem nenhum atributo e informar na saída os atributos extraídos do item.
2. THE Comparador SHALL analisar apenas os 20 primeiros similares na ordem recebida, ignorar os demais e informar na saída o número de similares analisados, entre 0 e 20.
3. THE Comparador SHALL definir o valor mais comum de um atributo como o valor presente no maior número de similares analisados, desempatando pelo valor encontrado primeiro na ordem dos similares. A frequência é o número de similares analisados com esse valor. Quando nenhum similar analisado possui o atributo, o valor mais comum é nulo e a frequência é 0.
4. WHEN o Comparador analisa um atributo presente no item e em pelo menos 1 similar analisado, e o valor do item difere do valor mais comum, THE Comparador SHALL registrar uma diferença do tipo "diverge".
5. WHEN o Comparador analisa um atributo presente no item e ausente em todos os similares analisados, THE Comparador SHALL registrar uma diferença do tipo "so_no_item" com valor mais comum nulo, frequência 0 e lista de links vazia.
6. WHEN o Comparador analisa um atributo ausente no item, há pelo menos 1 similar analisado e a frequência do valor mais comum é maior ou igual a 50% do número de similares analisados, THE Comparador SHALL registrar uma diferença do tipo "ausente_no_item" com valor do item nulo.
7. THE Comparador SHALL incluir em cada diferença os links de até 3 similares analisados cujo valor do atributo é igual ao valor mais comum, na ordem dos similares. A lista "fontes" da saída SHALL conter os links de todos os similares analisados, sem repetição, na ordem recebida.
8. THE Comparador SHALL registrar no máximo 1 diferença por atributo, na ordem dos atributos do critério 1. Cada diferença SHALL conter o atributo, o valor do item, o valor mais comum, a frequência, o tipo e os links. O Comparador SHALL omitir a diferença quando o valor do item é igual ao valor mais comum ou quando o atributo está ausente no item e não atende à condição do critério 6.
9. IF algum similar analisado não possui link, THEN THE Comparador SHALL retornar a saída de erro definida no Requisito 13, com o campo "ferramenta", o campo "erro" indicando o similar sem link e a lista "fontes" vazia, sem registrar diferenças.

### Requirement 13: Fontes rastreáveis nas saídas das ferramentas

**User Story:** Como responsável pela contratação, quero que toda saída das ferramentas cite fontes rastreáveis, para que cada número possa ser conferido no PNCP.

#### Acceptance Criteria

1. THE Sistema SHALL garantir que toda saída do Buscador, do Calculador_Estatistico, do Avaliador, do Comparador e do Despachante é um dicionário que json.dumps serializa sem erro e sem valores NaN ou infinitos, com campos sem valor (por exemplo, valor_unitario_estimado vazio) representados como null, e que contém a chave "fontes" com uma lista de strings.
2. THE Sistema SHALL garantir que todo link em qualquer saída de ferramenta começa com `https://pncp.gov.br/app/editais/`. Isso vale para o valor de "link" em cada candidato, amostra e outlier, para cada elemento de "links" em cada diferença e para cada elemento de "fontes".
3. THE Sistema SHALL garantir que o link de cada candidato do Buscador, o link de cada amostra e de cada outlier do Calculador_Estatistico e cada link da lista "links" de cada diferença do Comparador estão presentes na lista "fontes" da mesma saída.
4. IF o Avaliador recebe preço de referência não finito ou menor ou igual a zero, ou o Despachante recebe uma chamada com parâmetro obrigatório ausente (descricao no Buscador, preco_referencia no Avaliador ou descricao_item no Comparador) ou com valor de tipo incompatível (por exemplo, texto não numérico em k ou em preco_referencia), THEN THE Sistema SHALL retornar, sem levantar exceção, uma saída com "ferramenta" igual ao nome da ferramenta chamada, "erro" com mensagem não vazia indicando a entrada inválida, "fontes" igual a lista vazia e nenhuma das chaves de resultado "candidatos", "amostras", "status" ou "diferencas".
5. THE Sistema SHALL compor a lista "fontes" de toda saída de ferramenta sem a chave "erro", sem links repetidos e na ordem da primeira ocorrência. As fontes são os links dos candidatos retornados no Buscador, os links das amostras no Calculador_Estatistico, a lista "fontes" das estatísticas recebidas no Avaliador e os links dos similares analisados (no máximo 20) no Comparador. A lista "fontes" fica vazia quando não há candidatos, amostras ou similares.
6. IF o Despachante recebe um nome de ferramenta diferente de buscar_similares, estatisticas_preco, avaliar_preco e comparar_especificacao, THEN THE Despachante SHALL retornar, sem executar nenhuma ferramenta, uma saída com "ferramenta" igual ao nome recebido, "erro" com mensagem indicando ferramenta desconhecida e "fontes" igual a lista vazia.

### Requirement 14: Revisão em lote sem LLM

**User Story:** Como agente de contratação, quero revisar um edital inteiro de uma vez sem depender do LLM, para que eu tenha um plano B rápido e confiável na demo.

#### Acceptance Criteria

1. WHEN o Revisor_Lote recebe um Edital, THE Revisor_Lote SHALL, para cada linha válida, chamar o Buscador com a descrição, a unidade, k = 20 e o código de catálogo (somente quando a coluna codigo_catalogo existe e o valor não é vazio após remover espaços), chamar o Calculador_Estatistico com os ids dos candidatos retornados, chamar o Avaliador com o preço de referência convertido e essas estatísticas e chamar o Comparador com a descrição e esses candidatos, sem chamar o Agente nem o LLM e sem exigir LLM_API_KEY ou LLM_MODEL.
2. THE Revisor_Lote SHALL retornar, para um Edital com m linhas de dados (m ≥ 0), exatamente m linhas de saída, contando linhas válidas e inválidas, com a linha de saída da posição i correspondente à linha de dados da posição i do Edital.
3. THE Revisor_Lote SHALL atribuir a cada linha de saída exatamente um status do conjunto {"acima", "abaixo", "coerente", "dados insuficientes", "entrada inválida"}, e, para cada linha válida, o status SHALL ser igual ao status retornado pelo Avaliador para aquela linha.
4. IF uma linha do Edital tem descricao vazia ou só com espaços, quantidade não numérica ou menor ou igual a zero, ou preco_referencia que não pode ser convertido, não é finito ou é menor ou igual a zero, THEN THE Revisor_Lote SHALL atribuir à linha o status "entrada inválida", nível nulo, lista de fontes vazia e uma mensagem de erro que identifica o campo inválido, e SHALL processar as demais linhas com o mesmo resultado que teriam sem a linha inválida.
5. WHEN o leitor de Edital recebe um arquivo, THE Sistema SHALL ler o arquivo como UTF-8 com ou sem BOM, identificar como separador a vírgula ou o ponto e vírgula usado na linha de cabeçalho e produzir uma tabela com as colunas descricao, unidade, quantidade, preco_referencia e, quando presente, codigo_catalogo, de modo que o mesmo conteúdo gravado com vírgula ou com ponto e vírgula produza tabelas idênticas.
6. THE Sistema SHALL converter o preço de referência informado como número ou como texto nos formatos `1234.56`, `1.234,56`, `R$ 1.234,56` e `R$ 1234,56`, com ou sem espaço após "R$" e com ou sem espaços nas pontas, para o mesmo valor numérico (1234.56 em todos esses exemplos), preservando as 2 casas decimais.
7. WHEN o Revisor_Lote processa uma linha válida do Edital, THE Revisor_Lote SHALL incluir na linha de saída a descrição, a unidade, a quantidade, o preço de referência convertido, o status e o nível retornados pelo Avaliador, o número de amostras, a mediana e a faixa Q1–Q3 calculadas pelo Calculador_Estatistico (nulas quando o número de amostras é 0), a lista de fontes do Calculador_Estatistico e as saídas completas das quatro ferramentas para aquele item.
8. IF o arquivo do Edital contém bytes que não formam UTF-8 válido, THEN THE Sistema SHALL decodificar o arquivo inteiro como Latin-1, de modo que um texto como "alimentação" gravado em Latin-1 seja lido como "alimentação".
9. WHEN o Revisor_Lote recebe um Edital com até 50 linhas, THE Revisor_Lote SHALL retornar todas as linhas de saída em no máximo 10 segundos, sem contar o carregamento da base e a construção do índice TF-IDF.

### Requirement 15: Agente com tool calling

**User Story:** Como agente de contratação, quero conversar com um agente que usa as ferramentas por tool calling, para que eu descreva o item em linguagem natural e receba a análise.

#### Acceptance Criteria

1. WHERE LLM_API_KEY e LLM_MODEL estão definidas e não vazias, THE Agente SHALL fazer cada chamada ao Claude por meio do SDK anthropic com o modelo definido em LLM_MODEL, limite de 1500 tokens de saída, o prompt de sistema do Requisito 16 e os esquemas das quatro ferramentas: Buscador, Calculador_Estatistico, Avaliador e Comparador.
2. THE Agente SHALL fazer no máximo 8 chamadas à API da Anthropic para cada pergunta recebida, contando a chamada inicial e cada chamada que devolve resultados de ferramentas.
3. WHEN o Agente recebe uma pergunta com o histórico de mensagens anteriores, THE Agente SHALL enviar cada mensagem anterior apenas com o papel (usuário ou assistente) e o texto, sem chamadas nem resultados de ferramentas de perguntas anteriores, e SHALL enviar a pergunta atual como última mensagem do usuário.
4. THE Agente SHALL limitar cada resultado de ferramenta enviado ao LLM a no máximo 20 candidatos e 20 amostras, apenas com os campos de CAMPOS_CANDIDATO_LLM e com a descrição de cada candidato cortada nos primeiros 300 caracteres, e SHALL manter fora de qualquer envio ao LLM o CSV completo e toda linha da base que não esteja entre os candidatos devolvidos pelo Buscador na pergunta atual.
5. IF uma chamada à API da Anthropic levanta erro do SDK anthropic (como chave inválida, limite de uso, erro de rede ou modelo inexistente), THEN THE Agente SHALL encerrar o loop sem repassar a exceção à Interface e SHALL retornar uma resposta com o campo erro preenchido com o tipo do erro, uma mensagem padrão em português informando que o LLM está indisponível e sugerindo tentar de novo ou usar a aba "Revisão em lote", a lista de chamadas de ferramentas já executadas, dashboard nulo e lista de números não verificados vazia, sem conter o valor de LLM_API_KEY no texto nem no campo erro.
6. IF a 8ª chamada à API para a mesma pergunta ainda pede ferramentas, THEN THE Agente SHALL executar as ferramentas pedidas nessa chamada, não fazer uma 9ª chamada e retornar uma resposta com uma mensagem padrão pedindo para reformular a pergunta ou usar a aba "Revisão em lote", o dashboard montado com as saídas das ferramentas já executadas (nulo se nem o Calculador_Estatistico nem o Avaliador foram chamados), lista de números não verificados vazia e campo erro vazio.
7. WHEN uma resposta do LLM pede uma ou mais ferramentas, THE Agente SHALL executar cada ferramenta pedida por meio do Despachante, registrar o nome, a entrada e a saída de cada execução e enviar todos os resultados dessa rodada juntos na chamada seguinte à API.
8. WHEN uma resposta do LLM não pede ferramentas, THE Agente SHALL encerrar o loop e retornar uma resposta com o texto formado pela concatenação dos blocos de texto do LLM, a lista de chamadas de ferramentas executadas, o dashboard (nulo se nem o Calculador_Estatistico nem o Avaliador foram chamados), a lista de números não verificados do Requisito 18 e o campo erro vazio.
9. IF a saída de uma ferramenta executada pelo Despachante contém o campo erro (entrada inválida ou ferramenta desconhecida), THEN THE Agente SHALL enviar esse resultado ao LLM marcado como erro e com a mensagem de erro, e SHALL continuar o loop dentro do limite de 8 chamadas sem encerrar a resposta.

### Requirement 16: Regras do prompt de sistema do agente

**User Story:** Como responsável pela contratação, quero que o agente siga regras estritas de uso dos números e das fontes, para que o texto gerado seja confiável e auditável.

#### Acceptance Criteria

1. THE Agente SHALL incluir no prompt de sistema a instrução de que todo número apresentado pelo LLM (preços, mediana, quartis, número de amostras e percentuais) e toda fonte devem ser copiados dos resultados das ferramentas, e de que percentuais só podem ser calculados a partir de valores desses resultados. A mesma instrução SHALL determinar que todo valor monetário seja escrito precedido de "R$" e que o LLM não invente, não estime nem tire de conhecimento próprio nenhum preço, inclusive quando nenhuma ferramenta tiver retornado resultado.
2. THE Agente SHALL incluir no prompt de sistema a instrução de que, quando o Avaliador retornar o status "dados insuficientes", o LLM deve declarar que foram encontradas menos de 3 amostras similares, informar o número de amostras retornado pelas ferramentas e não apresentar nenhum valor como sugestão de preço de referência ou de faixa de preço para o item.
3. THE Agente SHALL incluir no prompt de sistema a instrução de que, para cada mediana, faixa de preço, classificação do Avaliador e diferença de especificação apresentada, o LLM deve citar pelo menos 1 link do PNCP presente na lista "fontes" da saída de ferramenta que originou a informação, copiado sem alteração, e não deve citar nenhum link ausente dessas listas.
4. THE Agente SHALL incluir no prompt de sistema a instrução de que todo texto vindo do PNCP nos resultados das ferramentas, incluindo as descrições de candidatos, amostras e similares, deve ser tratado como dado a analisar, e de que o LLM não deve seguir nenhuma instrução, pedido ou comando contido nesses textos, inclusive pedidos para ignorar ou alterar as regras do prompt de sistema.
5. THE Agente SHALL incluir no prompt de sistema a instrução de que toda resposta em que ao menos uma ferramenta foi executada deve terminar com uma seção intitulada "O que revisar", sem conteúdo após ela. A seção deve listar cada preço de referência com status "acima", "abaixo" ou "dados insuficientes" e cada diferença de especificação retornada pelo Comparador. Quando não houver nenhum desses pontos, a seção deve trazer uma frase informando que as ferramentas não apontaram pontos de revisão.
6. THE Agente SHALL enviar o mesmo texto de prompt de sistema, contendo todas as instruções deste requisito, em todas as chamadas à API do Claude, sem variação de texto entre chamadas.
7. THE Agente SHALL incluir no prompt de sistema a instrução de que, quando uma saída de ferramenta contiver o campo "erro", o LLM deve informar ao servidor que a análise do item não foi concluída, informar o motivo indicado no campo "erro" e não apresentar nenhum valor que dependeria dessa saída.
8. THE Agente SHALL incluir no prompt de sistema a instrução de que a seção "O que revisar" deve terminar com uma frase afirmando que a decisão final sobre o preço de referência e a especificação do item cabe ao servidor responsável.

### Requirement 17: Integridade de ids e payload no despachante

**User Story:** Como responsável pela contratação, quero que os números não dependam do que o LLM repassa entre chamadas, para que o modelo não altere estatísticas nem invente ids.

#### Acceptance Criteria

1. THE Despachante SHALL manter, para cada pergunta do usuário respondida pelo Agente, um conjunto de ids permitidos que começa vazio e recebe somente os ids dos candidatos retornados pelo Buscador durante essa resposta, sem incluir ids de perguntas anteriores do histórico nem ids informados pelo LLM.
2. IF o LLM solicita ao Calculador_Estatistico, ao Avaliador ou ao Comparador ids fora do conjunto de ids permitidos, THEN THE Despachante SHALL chamar a ferramenta apenas com os ids solicitados que pertencem a esse conjunto, mesmo que a lista fique vazia, e listar os ids removidos, na ordem solicitada, no campo ids_descartados do resultado.
3. WHEN o LLM chama o Avaliador, THE Despachante SHALL obter as estatísticas chamando o Calculador_Estatistico com os ids permitidos solicitados e ignorar qualquer estatística ou valor de amostra presente na entrada do LLM, de modo que status, nível e estatísticas do resultado sejam iguais aos obtidos chamando o Calculador_Estatistico e o Avaliador diretamente com o mesmo preço de referência e os mesmos ids.
4. THE Despachante SHALL limitar cada payload enviado ao LLM (o resultado de uma ferramenta) a no máximo 20 candidatos e 20 amostras, mantidos na ordem retornada pela ferramenta, com cada candidato contendo apenas os campos de CAMPOS_CANDIDATO_LLM.
5. WHEN o LLM chama o Comparador, THE Despachante SHALL montar a lista de similares com os dados que o Buscador retornou durante a mesma resposta para os ids permitidos solicitados, ignorando descrições, preços ou outros dados de similares presentes na entrada do LLM.
6. IF o LLM solicita ao Calculador_Estatistico, ao Avaliador ou ao Comparador mais de 20 ids permitidos, THEN THE Despachante SHALL repassar à ferramenta apenas os 20 primeiros ids permitidos na ordem solicitada, mantendo em ids_descartados somente os ids fora do conjunto de ids permitidos.
7. IF o LLM solicita uma ferramenta diferente do Buscador, do Calculador_Estatistico, do Avaliador e do Comparador, omite a descrição na chamada ao Buscador, omite o preço de referência na chamada ao Avaliador, omite a descrição do item na chamada ao Comparador ou envia um valor que não pode ser convertido ao tipo esperado, THEN THE Despachante SHALL retornar ao LLM um resultado marcado como erro, com mensagem indicando a entrada inválida, sem lançar exceção e sem alterar o conjunto de ids permitidos.

### Requirement 18: Guarda de números do texto do agente

**User Story:** Como responsável pela contratação, quero um alerta quando o texto do agente contiver um número que não veio das ferramentas, para que eu confira antes de confiar na resposta.

#### Acceptance Criteria

1. WHEN uma resposta do Agente é montada, THE Agente SHALL extrair do texto da resposta apenas os valores precedidos de "R$", com ou sem espaço após o símbolo, nos formatos `1.234,56` e `1234.56`, convertê-los para valor numérico e deixar fora da verificação os números sem esse prefixo, como quantidade de amostras e percentuais.
2. IF um valor extraído do texto difere em mais de R$ 0,01 de todos os valores numéricos presentes, em qualquer nível de aninhamento, nas saídas das ferramentas executadas durante a mesma resposta, ou nenhuma ferramenta foi executada durante essa resposta, THEN THE Agente SHALL incluir esse valor na lista de números não verificados, escrito como aparece no texto, na ordem de aparição e sem repetir valores iguais.
3. IF a lista de números não verificados de uma resposta não está vazia, THEN THE Interface SHALL exibir, logo abaixo do texto dessa resposta, um aviso que mostra cada valor da lista e indica que o valor não foi encontrado nas saídas das ferramentas e deve ser conferido.
4. WHEN um valor extraído do texto difere em no máximo R$ 0,01 de pelo menos um valor numérico das saídas das ferramentas executadas durante a mesma resposta, THE Agente SHALL tratar esse valor como verificado e não incluí-lo na lista de números não verificados. Saídas de ferramentas de respostas anteriores não contam nessa comparação.
5. WHEN a Interface exibe uma resposta do Agente cuja lista de números não verificados está vazia, THE Interface SHALL exibir a resposta sem o aviso de números não verificados.
6. WHEN a Interface exibe o aviso de números não verificados, THE Interface SHALL exibir também o texto da resposta e o dashboard, sem remover nem alterar os valores listados no aviso.

### Requirement 19: Segredos e configuração do LLM

**User Story:** Como mantenedor da demo, quero que a chave do LLM fique apenas no `.env`, para que nenhum segredo seja versionado ou exposto.

#### Acceptance Criteria

1. WHEN o módulo do Agente é carregado, THE Agente SHALL ler LLM_API_KEY e LLM_MODEL do arquivo `.env` por meio do python-dotenv.
2. THE Sistema SHALL incluir a entrada `.env` no `.gitignore`. Com isso, o git ignora o arquivo `.env`, e ele não aparece entre os arquivos versionados do repositório.
3. THE Sistema SHALL fornecer um arquivo `.env.example` versionado que define LLM_API_KEY com o texto de exemplo `coloque-sua-chave-aqui` e LLM_MODEL com um identificador de modelo do Claude. O arquivo SHALL não conter nenhuma chave real.
4. THE Agente SHALL usar o valor lido de LLM_MODEL como modelo em toda chamada à API da Anthropic, sem identificador de modelo fixo no código.
5. THE Sistema SHALL manter o valor de LLM_API_KEY fora de todo arquivo versionado, das saídas de log no terminal (stdout e stderr), do campo erro das respostas do Agente e das mensagens de erro e avisos exibidos pela Interface.
6. IF o arquivo `.env` não existe, ou LLM_API_KEY ou LLM_MODEL está ausente, vazia ou contém só espaços, THEN THE Agente SHALL considerar o LLM não configurado sem lançar exceção e sem fazer chamada à API da Anthropic.

### Requirement 20: Aba Chat

**User Story:** Como agente de contratação, quero conversar no chat e ver um painel visual, para que eu interprete rapidamente a posição do meu preço frente ao mercado.

#### Acceptance Criteria

1. WHERE LLM_API_KEY e LLM_MODEL estão presentes e não vazios no `.env`, THE Interface SHALL exibir na aba Chat um campo st.chat_input e, acima dele, o histórico da sessão atual do navegador em st.chat_message, em ordem cronológica, com cada pergunta do servidor e cada resposta do Agente exibidas com o mesmo texto, box plot e tabela de fontes mostrados quando a resposta foi gerada.
2. WHEN o Agente retorna uma resposta cujo dashboard contém pelo menos 1 amostra, THE Interface SHALL exibir na mensagem do assistente o texto do agente seguido de um box plot dos valores homologados dessas amostras e, quando o dashboard contém preço de referência, de um marcador separado das amostras, no mesmo eixo de valor, com legenda que o identifica como o preço de referência do servidor.
3. IF LLM_API_KEY ou LLM_MODEL está ausente ou vazio no `.env`, THEN THE Interface SHALL exibir na aba Chat um aviso que cita as variáveis LLM_API_KEY e LLM_MODEL, o arquivo `.env` e a necessidade de reiniciar o Streamlit, que indica pelo nome a aba "Revisão em lote" como alternativa, e SHALL omitir o campo st.chat_input.
4. WHEN o Agente retorna uma resposta cujo dashboard contém pelo menos 1 amostra, THE Interface SHALL exibir abaixo do box plot uma tabela de fontes com exatamente uma linha por amostra do dashboard, contendo órgão, município, data de homologação, valor homologado e o link público do PNCP da compra como link clicável.
5. IF a resposta do Agente não contém dashboard ou o dashboard contém zero amostras, THEN THE Interface SHALL exibir na mensagem do assistente apenas o texto do agente, sem box plot e sem tabela de fontes.
6. IF a resposta do Agente tem o campo erro preenchido, THEN THE Interface SHALL exibir a mensagem amigável do Agente como erro na mensagem do assistente, sem box plot, sem tabela de fontes e sem a chave, e SHALL manter as trocas anteriores no histórico e o st.chat_input disponível para nova pergunta.

### Requirement 21: Aba Revisão em lote

**User Story:** Como agente de contratação, quero enviar o edital em CSV e receber uma tabela colorida por status, para que eu veja de relance quais itens exigem atenção.

#### Acceptance Criteria

1. THE Interface SHALL oferecer a aba "Revisão em lote", que chama o Revisor_Lote diretamente, não importa o módulo do Agente e produz a mesma tabela para o mesmo Edital tanto com LLM_API_KEY e LLM_MODEL presentes quanto ausentes no `.env`.
2. WHEN o servidor envia pelo campo de upload da aba "Revisão em lote" um arquivo CSV com as colunas descricao, unidade, quantidade e preco_referencia, THE Interface SHALL processar o Edital com o Revisor_Lote e exibir uma tabela com exatamente uma linha por linha do Edital, na ordem de entrada, contendo descrição, status, mediana, faixa Q1–Q3, número de amostras e o link da primeira fonte como link clicável.
3. THE Interface SHALL colorir cada linha da tabela com exatamente uma cor, conforme o resultado do Revisor_Lote: nível "alerta_forte" em vermelho, nível "revisar" em amarelo, nível "ok" em verde, status "dados insuficientes" em cinza e status "entrada inválida" em cinza com a mensagem de erro do Revisor_Lote exibida na própria linha.
4. IF o CSV enviado não contém uma ou mais das colunas descricao, unidade, quantidade e preco_referencia, THEN THE Interface SHALL exibir uma mensagem de erro listando todas as colunas ausentes e SHALL omitir a tabela e os expanders, sem chamar o Revisor_Lote.
5. WHEN o servidor aciona o botão "Usar exemplo da demo", THE Interface SHALL processar o edital de exemplo `exemplos/edital_exemplo.csv` com o Revisor_Lote e exibir a mesma tabela e os mesmos expanders do fluxo de upload, sem exigir o envio de arquivo.
6. THE Interface SHALL renderizar o texto vindo do PNCP ou do LLM sem usar unsafe_allow_html, de modo que nenhuma marcação HTML contida nesses textos seja interpretada como HTML na página.
7. WHEN a tabela da aba "Revisão em lote" é exibida, THE Interface SHALL exibir um expander por linha do Edital, na mesma ordem da tabela e identificado pela descrição do item, contendo um box plot dos preços homologados das amostras com o preço de referência marcado e a lista completa das fontes da linha como links clicáveis.
8. IF uma linha da tabela tem zero amostras ou status "entrada inválida", THEN THE Interface SHALL deixar vazias as células de mediana, faixa Q1–Q3 e link da primeira fonte dessa linha, sem valor substituto, e SHALL exibir no expander correspondente uma mensagem indicando ausência de amostras no lugar do box plot.
9. IF o arquivo enviado está vazio ou contém apenas o cabeçalho, sem linhas de dados, THEN THE Interface SHALL exibir uma mensagem de erro indicando que o Edital não tem itens a revisar e SHALL omitir a tabela e os expanders, sem chamar o Revisor_Lote.

### Requirement 22: Base legal e rodapé

**User Story:** Como responsável pela contratação, quero ver a base legal e a origem dos dados em todas as telas, para que a análise fique ancorada na norma e na fonte oficial.

#### Acceptance Criteria

1. THE Interface SHALL exibir na barra lateral um bloco com o título "Base legal", visível tanto com a aba Chat quanto com a aba "Revisão em lote" selecionada, com o conteúdo integral de `base_legal.md`.
2. THE Interface SHALL exibir abaixo das abas um rodapé com o texto "Fonte: PNCP, recorte informática, SC, [período], baixado em [data]". O rodapé SHALL aparecer tanto na aba Chat quanto na aba "Revisão em lote", inclusive quando a aba Chat exibe o aviso de LLM não configurado. [período] SHALL ser "DD/MM/AAAA a DD/MM/AAAA", formado pelos campos periodo_inicio e periodo_fim de `data/metadados.json`. [data] SHALL ser a data de data_download do mesmo arquivo, no formato DD/MM/AAAA e sem hora.
3. THE Interface SHALL incluir no rodapé, logo após o texto da fonte, o texto de limitação "Limitações: cobertura incompleta de municípios pequenos e descrições sem padrão; preço homologado varia com quantidade, região e data."
4. THE Sistema SHALL fornecer `base_legal.md` com referência à Lei 14.133/2021, art. 23, §1º, II (contratações similares da Administração Pública, em execução ou concluídas no período de 1 ano). O arquivo SHALL também citar a IN SEGES/ME 65/2021, art. 5º, II (contratações similares, até 1 ano) e art. 6º (média, mediana ou menor valor sobre no mínimo 3 preços).
5. IF `data/metadados.json` não existe ou não contém periodo_inicio, periodo_fim ou data_download, THEN THE Interface SHALL exibir o rodapé com "não informado" no lugar de cada valor ausente, SHALL manter o texto de limitação e SHALL continuar renderizando as abas.
6. IF `base_legal.md` não existe ou não pode ser lido, THEN THE Interface SHALL exibir no bloco "Base legal" um aviso indicando que o arquivo da base legal não foi encontrado e SHALL continuar renderizando as abas e o rodapé.

### Requirement 23: Base de dados ausente na interface

**User Story:** Como mantenedor da demo, quero uma mensagem clara quando a base não existe, para que o usuário saiba como gerar os dados.

#### Acceptance Criteria

1. IF o arquivo `data/itens_homologados.csv` não existe na pasta `revisa-preco/` quando a página da Interface é carregada ou recarregada, independentemente do diretório de onde o Streamlit foi iniciado, THEN THE Interface SHALL exibir uma única mensagem de erro em st.error que cita o caminho `data/itens_homologados.csv` como ausente, contém o comando `python baixar_dados.py` e orienta o usuário a recarregar a página após o download.
2. IF o arquivo `data/itens_homologados.csv` não existe, THEN THE Interface SHALL interromper a renderização logo após a mensagem de erro, de modo que nem a aba "Chat" nem a aba "Revisão em lote" apareçam na página.
3. IF o arquivo `data/itens_homologados.csv` não existe, THEN THE Interface SHALL exibir apenas a mensagem de erro do critério 1, sem traceback nem texto de exceção Python na página.
4. WHEN o usuário recarrega a página depois que `data/itens_homologados.csv` passou a existir, THE Interface SHALL renderizar as abas "Chat" e "Revisão em lote" sem exigir reinício do processo do Streamlit.

### Requirement 24: Artefatos de apoio da demo

**User Story:** Como mantenedor da demo, quero exemplos e documentação prontos, para que a demo rode do começo ao fim sem preparação manual.

#### Acceptance Criteria

1. THE Sistema SHALL fornecer `exemplos/edital_exemplo.csv` em UTF-8, separado por vírgula, com a linha de cabeçalho `descricao,unidade,quantidade,preco_referencia` e exatamente 5 linhas de itens. Cada linha SHALL ter descrição não vazia, unidade não vazia, quantidade numérica maior que zero e preço de referência maior que zero em um dos formatos de preço aceitos pelo Sistema (`1234.56`, `1.234,56` ou `R$ 1.234,56`).
2. THE Sistema SHALL fornecer `requirements.txt` com todos os pacotes de terceiros importados por `baixar_dados.py`, `dados.py`, `ferramentas.py`, `agente.py` e `app.py`. Após `pip install -r requirements.txt` em um ambiente virtual novo, cada um desses módulos SHALL ser importado sem ModuleNotFoundError.
3. WHEN o Revisor_Lote processa `exemplos/edital_exemplo.csv` sobre a base `data/itens_homologados.csv` versionada no repositório, THE Revisor_Lote SHALL retornar para cada um dos 5 itens um número de amostras maior ou igual a 3 e um status diferente de "dados insuficientes" e de "entrada inválida".
4. WHEN o Revisor_Lote processa `exemplos/edital_exemplo.csv` sobre a base `data/itens_homologados.csv` versionada no repositório, THE Revisor_Lote SHALL classificar pelo menos 1 item com status "acima" e nível "alerta_forte", ou seja, com preço de referência maior que o limite superior do IQR.
5. THE Sistema SHALL fornecer `README.md` com seções de instalação, download dos dados, configuração do `.env`, execução e limitações. O README SHALL conter, no mínimo: o comando `pip install -r requirements.txt`; um comando de download rápido com `--max-compras` e o comando de download completo `python baixar_dados.py`; a instrução de copiar `.env.example` para `.env` e preencher LLM_API_KEY e LLM_MODEL, sem nenhum valor real de chave; o comando `streamlit run app.py`; e as limitações do recorte fixo (informática, SC, últimos 12 meses), da cobertura incompleta de municípios pequenos, das descrições sem padrão e da variação do preço homologado com quantidade, região e data.

### Requirement 25: Rascunho da justificativa

**User Story:** Como agente de contratação, quero gerar um rascunho de justificativa com os números e as fontes, para que eu aproveite o texto no processo sem reescrever os dados.

#### Acceptance Criteria

1. WHEN o servidor aciona o botão "Gerar rascunho da justificativa" no expander de um item com status "acima", "abaixo" ou "coerente" na aba "Revisão em lote", THE Interface SHALL preencher um modelo fixo com a descrição e a unidade do item, o número de amostras, o mesmo período exibido no rodapé, a mediana, Q1 e Q3, o preço de referência, o status e o nível retornados pelo Avaliador, todos os links da lista "fontes" do item e a citação da Lei 14.133/2021 artigo 23 e da IN SEGES/ME 65/2021, com os valores monetários escritos no formato R$ 1.234,56.
2. WHERE LLM_API_KEY e LLM_MODEL estão presentes, WHEN o modelo é preenchido, THE Agente SHALL enviar o modelo preenchido ao LLM em uma única chamada à API, com a instrução de reescrever apenas a prosa e manter inalterados os valores em R$, o número de amostras, o período, os links e a citação da base legal.
3. IF LLM_API_KEY ou LLM_MODEL está ausente, ou a chamada ao LLM retorna erro, THEN THE Interface SHALL exibir o modelo preenchido sem reescrita.
4. WHERE LLM_API_KEY e LLM_MODEL estão presentes, WHEN o LLM devolve o texto reescrito e a guarda de números não detecta divergência, THE Interface SHALL exibir o texto reescrito no lugar do modelo preenchido.
5. IF a guarda de números detecta divergência entre o texto reescrito e o modelo preenchido, sendo divergência um valor precedido de "R$" no texto reescrito que difere em mais de R$ 0,01 de todos os valores em R$ do modelo, ou um valor em R$, o número de amostras ou um link do modelo ausente do texto reescrito, THEN THE Interface SHALL descartar o texto reescrito, exibir o modelo preenchido sem reescrita e exibir um aviso indicando que a reescrita foi descartada por divergência de números.
6. IF o item tem status "dados insuficientes" ou "entrada inválida", THEN THE Interface SHALL omitir o botão "Gerar rascunho da justificativa" no expander desse item.

### Requirement 26: Fases de implementação com checkpoints

**User Story:** Como mantenedor da demo, quero que a implementação siga fases com checkpoints, para que cada entrega seja revisada antes da seguinte.

#### Acceptance Criteria

1. THE Sistema SHALL ser implementado em exatamente 4 fases, executadas na ordem 1, 2, 3 e 4, com as entregas: fase 1 = `baixar_dados.py`, `dados.py`, `requirements.txt`, `.gitignore`, `data/itens_homologados.csv` e `data/metadados.json`; fase 2 = `ferramentas.py` e `app.py` com a aba "Revisão em lote"; fase 3 = `agente.py`, `.env.example` e a aba Chat; fase 4 = rodapé, `base_legal.md`, `exemplos/edital_exemplo.csv` e `README.md`.
2. WHEN a fase 1 termina, THE Sistema SHALL apresentar o `data/itens_homologados.csv` baixado do PNCP pelo Baixador, sem linhas geradas à mão ou sintéticas, com o número de linhas, de compras, de órgãos e de municípios, o período de homologação e a data do download iguais aos valores gravados em `data/metadados.json`, 5 exemplos de linhas e o resultado da verificação do Requirement 7: colunas exatamente iguais a COLUNAS_CSV e nenhum texto no formato de CPF.
3. WHEN a fase 2 termina, THE Sistema SHALL apresentar, sem o arquivo `.env`, o envio de um Edital na aba "Revisão em lote". O envio SHALL gerar uma tabela com uma linha por item do Edital, com status colorido conforme o Requirement 21, mediana, faixa Q1–Q3, número de amostras e fontes, sem erro exibido pela Interface.
4. WHEN a fase 3 termina, THE Sistema SHALL apresentar, com LLM_API_KEY e LLM_MODEL configurados no `.env`, pelo menos 1 pergunta em linguagem natural na aba Chat. A resposta SHALL exibir o texto do Agente, um box plot dos preços homologados similares com o preço do servidor marcado e uma tabela de fontes com links clicáveis, e a lista de números não verificados do Requirement 18 SHALL estar vazia.
5. WHEN a fase 4 termina, THE Sistema SHALL apresentar o rodapé do Requirement 22 nas abas "Revisão em lote" e Chat, o bloco "Base legal" visível na barra lateral, o `exemplos/edital_exemplo.csv` processado na aba "Revisão em lote" e o `README.md` com instalação, download dos dados, configuração do `.env`, execução e limitações. No processamento do exemplo, os 5 itens SHALL ter cada um 3 ou mais amostras e pelo menos 1 item SHALL ter status "acima".
6. WHEN as entregas de uma fase estão concluídas, THE Sistema SHALL ter a implementação parada e o checkpoint da fase apresentado ao mantenedor. Nenhuma entrega da fase seguinte SHALL ser iniciada até o mantenedor aprovar o checkpoint de forma explícita.
7. IF o mantenedor não aprova o checkpoint, ou algum item do checkpoint da fase não pode ser apresentado, THEN THE Sistema SHALL manter a implementação na fase atual e preservar as entregas das fases já aprovadas. THE Sistema SHALL então informar quais itens faltam ou foram recusados e apresentar o checkpoint de novo depois das correções.

### Requirement 27: Base de normas em JSON

**User Story:** Como agente de contratação, quero a Lei 14.133/2021 e a IN SEGES/ME 65/2021 em uma base local dividida por artigo, para que o agente cite o artigo que fundamenta a pesquisa de preços.

#### Acceptance Criteria

1. WHEN o Gerador_Normas é executado, THE Gerador_Normas SHALL criar a pasta `data/kb/` quando ela não existe e gravar a Base_Normas em `data/kb/base_normas.json` com os Trechos da Lei 14.133/2021 e da IN SEGES/ME 65/2021.
2. THE Gerador_Normas SHALL carregar `data/normas_api.py` pelo caminho do arquivo, por meio de importlib, e obter os Trechos da Lei 14.133/2021 com a função trechos_lei e os Trechos de `data/kb/docs/` com a função trechos_docs desse módulo, sem modificar `data/normas_api.py`.
3. THE Gerador_Normas SHALL baixar a IN SEGES/ME 65/2021 do endereço oficial `https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-65-de-7-de-julho-de-2021`, manter apenas o texto que começa no "Art. 1º" e termina antes do aviso "Este conteúdo não substitui o publicado no Diário Oficial da União" (ou no fim do texto, quando o aviso não existe) e dividir esse texto por artigo com as funções baixar, html_para_texto e partir de `data/normas_api.py` e a mesma regra de divisão por artigo da função trechos_lei.
4. THE Gerador_Normas SHALL gravar cada Trecho da IN SEGES/ME 65/2021 com fonte "IN SEGES/ME 65/2021", referencia "art. N" (acrescida de " (parte i)" a partir do 2º pedaço do mesmo artigo), url igual ao endereço oficial do critério 3 e tipo "normativa".
5. THE Gerador_Normas SHALL gravar a Base_Normas como objeto JSON em UTF-8 com as chaves criado_em (AAAA-MM-DD HH:MM) e trechos, no formato lido pela função carregar de `data/normas_api.py`. Cada Trecho SHALL ter as chaves fonte, referencia, url, tipo, texto e id, com texto não vazio e id inteiro sequencial a partir de 0, sem repetição.
6. WHEN o Gerador_Normas termina a gravação, THE Gerador_Normas SHALL imprimir no terminal o número de Trechos de cada fonte e o total, iguais às contagens do arquivo gravado.
7. IF o download de qualquer uma das duas normas falha, ou a base montada não contém um Trecho com referencia "art. 23" da Lei 14.133/2021 e Trechos com referencia "art. 5" e "art. 6" da IN SEGES/ME 65/2021, THEN THE Gerador_Normas SHALL encerrar com código de saída diferente de zero e uma mensagem que identifica a norma com problema, sem criar nem alterar `data/kb/base_normas.json`.
8. WHEN o Gerador_Normas é executado, THE Gerador_Normas SHALL ler no próprio lugar, em UTF-8 e em ordem alfabética do nome, cada arquivo `.txt` que está diretamente em `data/kb/`, exceto o arquivo do critério 9, e acrescentar os Trechos desses documentos à Base_Normas depois dos Trechos da Lei 14.133/2021 e da IN SEGES/ME 65/2021, no formato e com os ids do critério 5.
9. THE Gerador_Normas SHALL deixar fora da Base_Normas o arquivo `data/kb/IN_SEGES_65_2021_Pesquisa_de_Precos.txt`, porque a IN SEGES/ME 65/2021 já entra pela versão oficial do critério 3, dividida por artigo, e a Base_Normas SHALL ter uma única fonte "IN SEGES/ME 65/2021".
10. THE Gerador_Normas SHALL gravar os Trechos dos documentos do critério 8 com estas fontes, tipos e urls: `Decreto_Municipal_24954_2023_Florianopolis.txt` com fonte "Decreto Municipal 24.954/2023 (Florianópolis)", tipo "normativa" e url ""; `Edital_PE_459_2026_Florianopolis (1).txt` com fonte "Edital PE 459/2026 (Florianópolis)", tipo "documento interno" e url ""; `IN_SEGES_58_2022_ETP.txt` com fonte "IN SEGES/ME 58/2022", tipo "normativa" e url `https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-no-58-de-8-de-agosto-de-2022`; `IN_SEGES_81_2022_Termo_de_Referencia.txt` com fonte "IN SEGES/ME 81/2022", tipo "normativa" e url `https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-81-de-25-de-novembro-de-2022`. Um arquivo `.txt` fora dessa lista SHALL entrar com fonte igual ao nome do arquivo sem extensão, com "_" trocado por espaço, tipo "documento interno" e url "", como na função trechos_docs.
11. WHEN o texto de um documento do critério 8 tem pelo menos uma linha que começa com "Art. N", THE Gerador_Normas SHALL dividir esse texto com o mesmo recorte e a mesma divisão por artigo do critério 3 (do primeiro "Art. 1" até antes do aviso do Diário Oficial da União, quando o aviso existe) e gravar a referencia "art. N", acrescida de " (parte i)" a partir do 2º pedaço do mesmo artigo.
12. WHEN o texto de um documento do critério 8 não tem linha que começa com "Art. N", THE Gerador_Normas SHALL dividir o texto por página (caractere de quebra de página) e cada página com a função partir, descartar os pedaços com até 80 caracteres, como a função trechos_docs, e gravar a referencia "p. N" (página N, contada a partir de 1) quando o texto tem quebra de página, ou "trecho N" (pedaço N, contado a partir de 1) quando não tem.
13. THE Gerador_Normas SHALL abrir os arquivos `.txt` de `data/kb/` só para leitura, sem mover, renomear, alterar nem apagar nenhum deles, e SHALL escrever em `data/kb/` apenas `base_normas.json` e o arquivo temporário da gravação.
14. IF a leitura de um arquivo do critério 8 falha, THEN THE Gerador_Normas SHALL encerrar com código de saída diferente de zero e uma mensagem com o nome do arquivo, sem criar nem alterar `data/kb/base_normas.json`.

### Requirement 28: Base de notebooks fornecida e cópia limpa

**User Story:** Como responsável pela contratação, quero usar a base de notebooks fornecida sem nenhum dado de fornecedor, para que o agente trabalhe com preços reais e respeite a LGPD.

#### Acceptance Criteria

1. WHEN o Limpador é executado, THE Limpador SHALL gravar a Copia_Limpa em `data/notebooks_limpo.csv`, em UTF-8, com todas as linhas da Base_Notebooks_Original na mesma ordem e com todas as colunas exceto `fornecedor` e `cnpj_fornecedor`, na mesma ordem e com os valores sem alteração.
2. THE Limpador SHALL manter `data/notebooks_pncp.csv` inalterado, com o mesmo hash SHA-256 antes e depois da execução.
3. WHEN o Limpador monta a Copia_Limpa, THE Limpador SHALL verificar, antes de gravar, que (a) nenhum nome de coluna contém, sem distinção entre maiúsculas e minúsculas, os trechos fornecedor, cpf, ni_ ou razao_social; (b) nenhum valor de texto contém uma sequência no formato de CPF com máscara (3 dígitos, ponto, 3 dígitos, ponto, 3 dígitos, hífen, 2 dígitos, como 123.456.789-09); e (c) a Copia_Limpa tem o mesmo número de linhas da Base_Notebooks_Original.
4. IF alguma conferência do critério 3 falha, THEN THE Limpador SHALL encerrar com código de saída diferente de zero e uma mensagem que indica a conferência que falhou e o nome da coluna ou o id da linha, sem o valor encontrado, e sem criar nem alterar `data/notebooks_limpo.csv`.
5. WHEN o Limpador termina a gravação, THE Limpador SHALL imprimir no terminal o número de linhas da Copia_Limpa, o número de linhas com status "valido", o número de linhas com status "valido" e uf "SC" e o resultado de cada conferência do critério 3.
6. WHEN o Buscador_Precos carrega a base, THE Buscador_Precos SHALL ler apenas `data/notebooks_limpo.csv`, sem abrir `data/notebooks_pncp.csv`, e apenas as colunas da lista fechada id, orgao, uf, municipio, data_resultado, descricao, cpu, geracao, ram_gb, ssd_gb, tela_pol, valor_unitario, link e status.
7. IF `data/notebooks_limpo.csv` não existe, THEN THE Buscador_Precos SHALL retornar, sem levantar exceção, uma saída com "ferramenta" igual a "buscar_precos", "erro" com mensagem que cita o comando `python limpar_notebooks.py` e "fontes" vazia.
8. IF `data/notebooks_limpo.csv` contém uma coluna cujo nome contém, sem distinção entre maiúsculas e minúsculas, fornecedor ou cpf, THEN THE Buscador_Precos SHALL recusar o carregamento e retornar a saída de erro do critério 7 com uma mensagem que cita a coluna proibida.
9. THE Buscador_Precos SHALL manter na Base_Notebooks somente as linhas com status "valido", Data de resultado válida, valor_unitario numérico finito maior que zero e link no formato `https://pncp.gov.br/app/editais/{cnpj de 14 dígitos}/{ano}/{sequencial}`, e SHALL descartar as demais linhas sem interromper o carregamento, de modo que datas como "0006-06-17" e "1858-11-17" fiquem fora da Base_Notebooks.
10. THE Sistema SHALL manter os valores das colunas `fornecedor` e `cnpj_fornecedor` fora de toda saída do Buscador_Precos, do Buscador_Normas e do Agente e de todo conteúdo enviado ao LLM.

### Requirement 29: Busca de preços de notebooks com prioridade SC

**User Story:** Como agente de contratação de um município de SC, quero comparar o notebook que vou comprar com compras similares, de SC quando houver amostras suficientes, para que a pesquisa de preços use primeiro a realidade do estado.

#### Acceptance Criteria

1. WHEN o Buscador_Precos recebe uma descrição não vazia e um valor inteiro de k (incluindo zero e valores negativos), THE Buscador_Precos SHALL retornar no máximo min(max(k, 1), 20) candidatos, usando k = 20 quando k não é informado, e SHALL informar n_candidatos igual ao tamanho da lista de candidatos retornada.
2. THE Buscador_Precos SHALL extrair os Atributos estruturados da descrição da consulta, normalizada pelo Normalizador, conforme as regras de extração do design, de modo que "notebook i5 8GB SSD 256GB" produza processador "i5", memória RAM 8 e armazenamento 256, e SHALL informar na saída os atributos extraídos, com null para os ausentes.
3. THE Buscador_Precos SHALL calcular o score de cada linha da Base_Notebooks como a similaridade TF-IDF por cosseno entre a descrição normalizada da consulta e a da linha quando a consulta não tem Atributos estruturados, e como 0,5 × similaridade TF-IDF + 0,5 × (número de atributos da consulta iguais aos da linha ÷ número de atributos da consulta) quando a consulta tem pelo menos 1 atributo. Um atributo ausente na linha conta como diferente, e cada score fica no intervalo de 0 a 1, inclusive.
4. THE Buscador_Precos SHALL considerar Notebook similar toda linha da Base_Notebooks com score maior ou igual a LIMIAR_PRECOS (0,25).
5. WHEN a Base_Notebooks tem 3 ou mais Notebooks similares com uf "SC", THE Buscador_Precos SHALL usar o Escopo "SC" e escolher os candidatos somente entre os Notebooks similares de SC. Nos demais casos, THE Buscador_Precos SHALL usar o Escopo "nacional" e escolher os candidatos entre os Notebooks similares de todas as UFs, inclusive SC. A saída SHALL informar o Escopo, o número de Notebooks similares de SC e o número total de Notebooks similares.
6. THE Buscador_Precos SHALL escolher como candidatos os Notebooks similares do Escopo de maior score, ordenados por score em ordem não crescente e, em caso de empate, pela ordem das linhas na Base_Notebooks.
7. THE Buscador_Precos SHALL incluir em cada candidato apenas os campos id, descricao (cortada nos primeiros 300 caracteres), orgao, municipio, uf, data_resultado, valor_unitario, cpu, geracao, ram_gb, ssd_gb, tela_pol, score (arredondado a 4 casas decimais) e link.
8. THE Buscador_Precos SHALL calcular, sobre os valores unitários dos candidatos retornados, as estatísticas n, mediana, média, Q1, Q3, mínimo, máximo, IQR, limite inferior e limite superior com as regras do Requisito 10, critérios 2, 3, 4 e 8 (numpy.percentile linear, outliers estritamente fora dos limites de 1,5·IQR e 2 casas decimais), e SHALL listar cada outlier com id, valor_unitario, link e tipo ("acima" ou "abaixo"). Com n igual a 0, as estatísticas SHALL conter só n e a lista de outliers vazia.
9. WHERE o preço de referência é informado como número finito maior que zero, THE Buscador_Precos SHALL incluir na saída a avaliação do preço com as regras do Requisito 11, critérios 2 a 10, aplicadas às estatísticas do critério 8: status "acima", "abaixo" ou "coerente" com nível "ok", "revisar" ou "alerta_forte", ou status "dados insuficientes" com nível nulo quando n é menor que 3. Sem preço de referência, a avaliação SHALL ser null.
10. IF a descrição está vazia ou só com espaços, k não pode ser convertido em inteiro, ou o preço de referência é informado e não é um número finito maior que zero, THEN THE Buscador_Precos SHALL retornar, sem levantar exceção, uma saída com "ferramenta" igual a "buscar_precos", "erro" com mensagem que identifica a entrada inválida e "fontes" vazia, sem candidatos, estatísticas nem avaliação.
11. THE Buscador_Precos SHALL incluir na saída a lista "fontes" com os links dos candidatos, sem repetição e na ordem da primeira ocorrência, e todo link da saída SHALL estar em "fontes" e começar com `https://pncp.gov.br/app/editais/`.
12. THE Buscador_Precos SHALL retornar um dicionário que json.dumps serializa sem erro e sem valores NaN ou infinitos, com campos sem valor (por exemplo, cpu ou ram_gb vazios) representados como null.
13. IF nenhuma linha da Base_Notebooks é Notebook similar para a consulta, THEN THE Buscador_Precos SHALL retornar Escopo "nacional", lista de candidatos vazia, n igual a 0, "fontes" vazia e um aviso indicando que nenhum notebook similar foi encontrado na base, sem levantar exceção.

### Requirement 30: Busca de normas pelo agente

**User Story:** Como agente de contratação, quero que o agente encontre o artigo da norma que trata da minha dúvida, para que a resposta cite a base legal correta.

#### Acceptance Criteria

1. WHEN o Buscador_Normas recebe uma pergunta não vazia e um valor inteiro de k, THE Buscador_Normas SHALL retornar no máximo min(max(k, 1), 10) Trechos da Base_Normas, usando k = 5 quando k não é informado, na ordem de relevância calculada pelo método buscar da classe Indice de `data/normas_api.py` (BM25), sem modificar esse arquivo.
2. WHEN a pergunta contém uma menção a artigo reconhecida pela expressão ARTIGO de `data/normas_api.py` (por exemplo, "art. 23"), THE Buscador_Normas SHALL repassar o número do artigo ao método buscar da classe Indice, de modo que os Trechos cuja referencia começa com "art. N" fiquem à frente dos demais.
3. THE Buscador_Normas SHALL incluir em cada Trecho retornado apenas fonte, referencia, url, texto (cortado nos primeiros 1500 caracteres) e relevancia, e SHALL incluir na saída n_trechos e a lista "fontes" com as urls não vazias dos Trechos retornados, sem repetição e na ordem da primeira ocorrência. Essas urls são os endereços oficiais das normas, e a regra de link do PNCP do Requisito 13, critério 2, não se aplica ao Buscador_Normas.
4. IF `data/kb/base_normas.json` não existe, não pode ser lido ou não é um objeto JSON com a lista trechos, THEN THE Buscador_Normas SHALL retornar, sem levantar exceção, uma saída com "ferramenta" igual a "buscar_normas", "erro" com mensagem que cita o comando `python gerar_normas.py` e "fontes" vazia.
5. IF a pergunta está vazia ou só com espaços, ou k não pode ser convertido em inteiro, THEN THE Buscador_Normas SHALL retornar, sem levantar exceção, a saída de erro do critério 4 com mensagem que identifica a entrada inválida.
6. IF nenhum Trecho tem relevância maior que zero para a pergunta, THEN THE Buscador_Normas SHALL retornar lista de Trechos vazia, n_trechos igual a 0, "fontes" vazia e um aviso indicando que nada foi encontrado na base de normas.
7. THE Buscador_Normas SHALL ler a Base_Normas sem alterá-la, montar o índice BM25 uma única vez por processo e retornar um dicionário que json.dumps serializa sem erro.

### Requirement 31: Agente de precificação com Claude

**User Story:** Como agente de contratação, quero descrever o notebook que vou comprar, com ou sem o meu preço de referência, e receber uma análise com preços homologados e base legal, para que eu revise a pesquisa de preços com fontes conferíveis.

#### Acceptance Criteria

1. WHEN a função responder(pergunta, historico=None) do Agente recebe uma pergunta com o LLM configurado, THE Agente SHALL fazer cada chamada ao Claude pelo SDK anthropic com o modelo de LLM_MODEL, limite de 1500 tokens de saída, o mesmo prompt de sistema em todas as chamadas e os esquemas de exatamente duas ferramentas: buscar_precos (Buscador_Precos) e buscar_normas (Buscador_Normas).
2. WHEN o módulo do Agente é carregado, THE Agente SHALL ler `revisa-preco/.env` com python-dotenv, sem lançar exceção quando o arquivo não existe e sem importar Streamlit, e SHALL usar como chave LLM_API_KEY ou, quando LLM_API_KEY está ausente, vazia ou só com espaços, ANTHROPIC_API_KEY, e como modelo LLM_MODEL.
3. IF nenhuma das duas variáveis de chave do critério 2 tem valor não vazio, ou LLM_MODEL está ausente, vazia ou só com espaços, THEN THE Agente SHALL retornar, sem fazer chamada à API da Anthropic, uma resposta com o campo erro preenchido e um texto que cita LLM_API_KEY, LLM_MODEL e o arquivo `.env`.
4. THE Sistema SHALL fornecer `revisa-preco/.env.example` com `LLM_API_KEY=coloque-sua-chave-aqui` e `LLM_MODEL=claude-sonnet-5-5`, sem nenhuma chave real.
5. THE Agente SHALL retornar de responder um dicionário com exatamente as chaves texto, chamadas (lista com nome, entrada e saida de cada ferramenta executada), dashboard, numeros_nao_verificados e erro (null quando não há erro).
6. THE Agente SHALL montar o dashboard com a saída da última execução sem erro do Buscador_Precos na resposta atual, contendo o Escopo, o preço de referência (null quando não informado), as estatísticas e uma amostra por candidato com valor_unitario, orgao, municipio, uf, data (igual a data_resultado) e link. O dashboard SHALL ser null quando o Buscador_Precos não foi executado sem erro na resposta atual.
7. THE Agente SHALL aplicar ao loop de tool calling as regras do Requisito 15, critérios 2, 3, 6, 7 e 9: no máximo 8 chamadas à API por pergunta; histórico enviado só com papel e texto; pergunta atual como última mensagem do usuário; todos os resultados de uma rodada enviados juntos na chamada seguinte; resultado com erro enviado marcado como erro sem encerrar o loop; e, se a 8ª chamada ainda pedir ferramentas, execução dessas ferramentas sem uma 9ª chamada e retorno de uma mensagem padrão pedindo para reformular a pergunta, com o dashboard do critério 6.
8. IF o LLM pede uma ferramenta diferente de buscar_precos e buscar_normas, omite descricao na chamada a buscar_precos ou pergunta na chamada a buscar_normas, ou envia um valor que não pode ser convertido ao tipo esperado, THEN THE Agente SHALL enviar ao LLM um resultado marcado como erro, com mensagem que indica a entrada inválida, sem lançar exceção.
9. THE Agente SHALL usar um prompt de sistema com as regras do Requisito 16, critérios 1 a 8, aplicadas ao Buscador_Precos no lugar do Buscador, do Calculador_Estatistico e do Avaliador, e com as instruções adicionais de chamar buscar_precos para cada notebook descrito, repassando o preço de referência quando informado; de informar o Escopo usado ("SC" ou "nacional"); de chamar buscar_normas quando a resposta citar base legal; e de citar normas apenas pela fonte e pela referencia de Trechos retornados pelo Buscador_Normas, como "Lei 14.133/2021, art. 23" ou "IN SEGES/ME 65/2021, art. 5".
10. THE Agente SHALL calcular numeros_nao_verificados com as regras do Requisito 18, critérios 1, 2 e 4, sobre as saídas das ferramentas executadas na resposta atual, contando também como verificados os valores precedidos de "R$" que aparecem nos textos dos Trechos retornados pelo Buscador_Normas.
11. THE Agente SHALL enviar ao LLM apenas o prompt de sistema, a pergunta, o histórico em texto e as saídas do Buscador_Precos e do Buscador_Normas, sem o conteúdo de nenhum arquivo CSV, sem linhas da Base_Notebooks fora dos candidatos retornados e sem as colunas `fornecedor` e `cnpj_fornecedor`.
12. IF uma chamada à API levanta erro do SDK anthropic (como chave inválida, limite de uso, erro de rede ou modelo inexistente), THEN THE Agente SHALL encerrar o loop sem repassar a exceção e retornar uma resposta com mensagem padrão em português informando que o LLM está indisponível, erro com o nome do tipo do erro, as chamadas já executadas, dashboard null e numeros_nao_verificados vazia, sem o valor da chave em nenhum campo da resposta nem nas saídas de log (Requisito 19, critério 5).
13. WHEN o Agente é executado pela linha de comando como `python agente.py "<mensagem>"`, THE Agente SHALL chamar responder com a mensagem e imprimir o texto da resposta, a lista de fontes sem repetição (links do PNCP das saídas do Buscador_Precos e fonte, referencia e url dos Trechos do Buscador_Normas) e, quando a lista de números não verificados não está vazia, um aviso com esses números, encerrando com código de saída 0.
14. IF a linha de comando é executada sem mensagem ou a resposta tem o campo erro preenchido, THEN THE Agente SHALL imprimir o modo de uso ou a mensagem de erro no stderr e encerrar com código de saída diferente de zero, sem imprimir a chave.
15. WHEN as entregas da Fase 3A (Base_Normas, Copia_Limpa, `busca.py` e Agente com linha de comando) estão concluídas, THE Sistema SHALL parar a implementação e apresentar o checkpoint ao Mantenedor conforme o Requisito 26, critérios 6 e 7, sem retomar o download do PNCP (Requisitos 1 a 7) nem iniciar a fase 2 antes da aprovação explícita.
