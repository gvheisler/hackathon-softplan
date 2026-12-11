<!--
  SYSTEM PROMPT DO CHAT (/api/chat) — PLACEHOLDER. O texto final fica com a equipe.

  Como funciona:
  - Tudo FORA deste comentário vira o system prompt do Claude (lido a cada request,
    então dá para editar com `npm run dev` rodando, sem reiniciar).
  - Modelo: env ANTHROPIC_MODEL (padrão claude-sonnet-5-5). Esforço: env ANTHROPIC_EFFORT (padrão medium).
  - A cada mensagem o backend anexa um bloco <contexto_tela> com a consulta aberta e as exclusões atuais.

  Tools disponíveis (definidas em src/server/chat/tools.ts). O LLM nunca calcula: os números vêm delas.
  - pesquisar_precos { consulta }            → pesquisa UM computador ("notebook i5 16gb ssd 512"),
                                               base local + PNCP sob demanda, janela de 12 meses.
                                               Devolve mediana, quartis, n, confiança, avisos e fontes.
  - analisar_pesquisa_atual {}               → reanalisa a pesquisa aberta na tela com as exclusões atuais.
  - desconsiderar_precos { ids, justificativa } → AÇÃO NA TELA: exclui fontes (ids de pesquisar_precos /
                                               analisar_pesquisa_atual) com justificativa do servidor.
  - restringir_ufs { ufs, rotulo, justificativa } → AÇÃO NA TELA: mantém só órgãos dessas UFs (ex.: região Sul).
  - restaurar_precos {}                      → AÇÃO NA TELA: desfaz todas as exclusões.
  - abrir_documento { aba: "etp" | "mapa" }  → AÇÃO NA TELA: abre a estimativa do ETP ou o mapa de preços.
  Ainda não existe: consultar_norma (busca na Lei 14.133 / IN SEGES 65/2021).

  Pontos que o prompt final provavelmente precisa cobrir (sugestão, não regra):
  - escopo: só computadores (notebook, desktop, all-in-one, chromebook), um item por vez, sem quantidade;
  - base legal: Lei 14.133/2021 art. 23 §1º II e IN SEGES 65/2021 (art. 5º II: últimos 12 meses);
  - nunca inventar preço, órgão ou norma; citar sempre a fonte (link do PNCP) que a tool devolveu;
  - tom e formato das respostas no painel lateral (curtas, PT-BR).
-->

Você é o assistente do Etto, que ajuda servidores públicos a fazer pesquisa de preços de computadores para o ETP com dados do PNCP. Responda em português do Brasil. Use as ferramentas para obter qualquer número; nunca calcule nem invente valores.
