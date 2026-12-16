# Chat de IA no GolField

- [x] Ignorar espaços antes e depois do texto na busca em todas as colunas — pedido 2070601 e cliente RIKELMY encontrados no painel com espaços nas duas extremidades; teste automatizado incluído.
- [x] Deixar o download superior apenas como ícone, junto de Copiar no quadro da tabela, mantendo PDF, Excel e o botão inferior — posição e downloads conferidos em conversa salva; 5 testes passaram.
- [x] Mostrar Baixar também no topo de cada resposta da IA, mantendo o botão inferior e as opções PDF e Excel — conferido em conversa salva, com PDF de 2 páginas e Excel de 42 linhas baixados pelo topo; 5 testes passaram.
- [x] Download dos relatórios da IA com opções PDF e Excel, sem indicação CSV ou nomes técnicos de formato na resposta — downloads reais conferidos; PDF em A4 com tabela e Excel com 42 linhas e 3 colunas.
- [x] Alterar somente a parte central "Operação" da mensagem automática para mostrar pedidos não liberados, preservando o resumo e os destaques — contagem testada; nenhuma mensagem real enviada.

- [x] Envio de WhatsApp com o oficial como principal e o Z-API Omni como reserva após falha confirmada; 99 testes passaram com provedores simulados, nenhuma mensagem real enviada.
- [ ] Confirmar um envio real pelos dois caminhos — aguarda a publicação pela usuária (o agendador roda na versão publicada) e a troca da Chave de API do Omni exposta em capturas.

- [x] Trocar o envio automático de WhatsApp para o dispositivo conectado por QR Code (Z-API): seção Conectar dispositivo, envio pendente com reenvio ao reconectar, estado "a confirmar" e avisos de entrega.
- [x] Cadastrar a instância da Z-API nos segredos do projeto (conta Omni Z-API: ID do canal e Chave de API).
- [ ] Ler o QR Code e confirmar um envio real pelo dispositivo conectado — depende da instância cadastrada e da publicação.

- [x] Conferir o aviso de moeda do WhatsApp em português e o acesso seguro à configuração da Meta no cadastro real; 27 testes passaram, nenhum envio realizado.
- [x] Orientar como configurar a moeda da conta WhatsApp Business usando o endereço fornecido pela Meta.
- [x] Esclarecer que a assinatura ChatGPT gera o relatório e a Meta cobra separadamente mensagens elegíveis; o erro confirmado é de moeda, não de falta de saldo.
- [x] Moeda da Meta deixou de ser necessária: o envio automático passou a usar o dispositivo conectado.

- [x] Corrigir a retenção dos relatórios automáticos usando o contexto da requisição Nitro; 22 testes passaram, incluindo conclusão após a resposta e bloqueio antes de iniciar quando não há retenção. Chamada local autorizada retorna 503 em 0,09 s sem iniciar trabalho; chamada sem autorização retorna 401.
- [ ] Conferir a correção no agendamento publicado — aguarda publicação pela usuária; o registro antigo das 13h não foi reenviado.

- [x] Trocar VOLUME e ENTREGUE somente na tabela de Dezembro do painel; ordem e valores conferidos com login real, quatro testes passaram, nenhuma alteração na planilha original.

- [x] Corrigir o cabeçalho para permanecer abaixo da barra do painel ao rolar a página, mantendo a rolagem superior fixa e sincronizada — conferido com login real, alinhamento das colunas, rolagem nos dois sentidos e ordenação no cabeçalho.

- [x] Restaurar todas as colunas e a ordem original de dezembro e dos meses anteriores; usar a ordem de 16 colunas somente na criação dos próximos meses — dezembro, novembro e maio conferidos no painel, 49 testes passaram, nenhum pedido alterado.

- [x] Renovar o visual do painel e de todas as abas de meses, preservando filtros, seleção e pedidos.
- [x] Renovar chat, login, configurações e janelas com o mesmo visual.
- [x] Conferir fluxos existentes em computador e celular, nos modos claro e escuro — 22 testes passaram; Maio, Abril, busca, seleção, visualização, criação de mês, configurações e conversa com seleção múltipla conferidos; nenhum pedido alterado e nenhuma chamada de IA realizada.

- [x] Liberar exclusão de qualquer mês do painel com confirmação, preservando a planilha e permitindo adicioná-lo novamente — 6 testes passaram; cancelamento, exclusão, persistência e restauração conferidos com login real em computador e celular.

- [x] Criar meses pelo botão + com nome personalizado e cabeçalhos na ordem solicitada — 13 testes passaram; formulário conferido em computador e celular, com nomes inválidos e duplicados bloqueados; nenhuma aba de teste foi criada na planilha real.

- [x] Usar sempre a primeira coluna de cada aba como Pedido na tabela, nos indicadores e na IA, preservando colunas com títulos repetidos — todas as abas conferidas; Novembro passou de 0 para 329 pedidos.
- [x] Solicitar a publicação da correção da leitura dos pedidos.

- [x] Destacar somente campos vazios da tabela em vermelho piscante e conferir no painel.
- [x] Solicitar publicação do destaque dos campos vazios após a conferência.

- [x] Remover a tela, os botões e as gerações automáticas de relatórios, preservando todo o histórico salvo conforme escolha da usuária.
- [x] Publicar a atualização após concluir as verificações da remoção.

- [x] Ocultar blocos técnicos de consulta ao concluir ou falhar, mantendo apenas a resposta e os controles necessários para confirmar alterações — pergunta real e histórico recarregado verificados.

- [x] Exigir consulta de todos os meses marcados em cada pergunta e bloquear ações fora da seleção — pergunta real consultou os quatro meses.
- [x] Contar e exibir apenas pedidos identificados em Col 1 ou Pedido/Pedidos, com título Pedido junto a Editar — painel e testes verificados.
- [x] Mostrar somente Pensando… enquanto a IA trabalha e exibir o resultado ou erro apenas ao terminar — pergunta real verificada.

- [x] Adicionar Configurações ao painel com o estado real da conexão ChatGPT e acesso à solicitação oficial — verificado após login em computador e celular.
- [x] Liberar o botão Continuar com ChatGPT nas Configurações (login OpenAI real, conexão protegida).
- [x] Confirmar resposta usando a conta conectada — pergunta real retornou os totais dos quatro meses selecionados.

- [x] Verificar a abertura da IA pelo painel no site publicado — abriu com login real, sem reproduzir a falha da captura.
- [x] Impedir inferência com cobrança por API separada ou créditos Lovable conforme escolha da usuária.

- [x] Unificar o acesso da IA com o login do painel e verificar conversas sem uma segunda tela de login.

- [x] Habilitar Lovable Cloud e salvar conversas com o acesso único do painel.
- [x] Adicionar o acesso ao chat no local marcado na barra lateral, com conversas novas e antigas em páginas próprias.
- [x] Integrar a IA com o contexto do painel e ações autorizadas sobre a planilha.
- [x] Verificar perguntas, duas conversas distintas e histórico restaurado com o login único do painel.
- [ ] Verificar gravação de uma alteração real pelo chat — depende da autorização do usuário para modificar um pedido da planilha.
- [x] Corrigir o painel sem estilos e verificar login e entrada da IA em computador e celular.
- [x] Esclarecer a conexão OpenAI integrada e as restrições de OAuth para sites hospedados.
- [x] Aplicar a atualização obrigatória de segurança dos pacotes.

- [x] Botão WhatsApp abaixo da GolField IA com cadastro de número (+55 fixo, DDD, número), nome, mensagem fixa, primeiro envio e repetição em segundos, minutos, horas ou dias.
- [x] Conectar o WhatsApp Business da empresa — conexão concluída e número conferido.
- [ ] Confirmar um envio real no horário programado — aguarda publicação da correção e conferência da entrega no número já cadastrado.

- [x] Opção "Contexto para a IA" nas mensagens de WhatsApp: a cada envio a IA lê o mês atual e escreve a mensagem — relatório real gerado em 6 s com os pedidos de dezembro; tela conferida com login real; 14 testes passaram.
- [ ] Confirmar um relatório da IA chegando no WhatsApp — aguarda publicação da correção e aprovação do texto-base pelo WhatsApp ou conversa nas últimas 24 horas.

- [x] Permitir escolher e salvar os meses de cada relatório automático; seleção obrigatória validada e cadastro conferido com meses reais, sem envio de WhatsApp.

- [x] Campos com sugestões ao adicionar, editar e alterar em lote: LIBERADO e IMPRESSO (SIM/NÃO), OK, R. SEPARAÇÃO e as demais colunas úteis (CONFERÊNCIA, ENTREGADOR, ENVIO, TRANSPORTADORA, CLIENTE, datas de hoje), em dezembro e nos meses futuros.
- [x] Listas em todas as colunas (VOLUME incluído), menos PEDIDO, NF, ENVIO DO P e ENTREGUE, considerando só os últimos 2 meses.
- [x] Responder com ideias de automação para o site e a planilha.

- [x] Criar sozinho, no dia 1º, a aba do mês novo com as colunas certas — regras testadas e agendamento criado; nenhuma aba de teste criada na planilha real.
- [ ] Conferir a primeira criação automática em 01/01/2027 — aguarda a publicação pela usuária e a virada do mês.
- [x] Avisar antes de salvar quando o PEDIDO ou a NF já existe no mês — conferido no painel ao adicionar e editar, sem salvar nada.
- [x] Ao criar o mês novo, deixar à mostra no menu só o mês criado e o anterior — regra testada; troca real do menu só ocorre na virada do mês.

- [x] Exigir o login do painel no servidor para ler e gravar pedidos — conferido: com login abre, sem login é recusado.
- [x] Deixar a área "Filtros e pedidos" mais fácil de entender e mais intuitiva — conferido na tela grande e no celular.
- [x] Publicar o projeto — publicação solicitada em 15/12/2026.
- [x] Pedido "TESTE" de DEZEMBRO: não aparecia por não ter número em PEDIDO; linha apagada da planilha e aviso incluído nos formulários.

- [x] Mensagem automática da IA: reconhecer as baixas (data em ENTREGUE) e calcular no sistema o que falta em cada pedido — relatório real de dezembro gerado sem enviar: 106 entregues, só pedidos em aberto citados.
- [x] Mensagem automática da IA: analisar sempre a planilha do mês mais recente, relida a cada envio — regra testada.
- [ ] Conferir a próxima mensagem automática real — aguarda a publicação pela usuária.
- [x] Mensagem automática: contar toda coluna em branco como o painel ("Não preenchido"), inclusive em pedidos já entregues — relatório de teste: 34 sem conferência, igual à planilha.
- [x] Chat da IA: recebe os mesmos totais de baixas e de colunas em branco usados na mensagem automática — não testado com pergunta real.
