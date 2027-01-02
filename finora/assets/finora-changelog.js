/* ==========================================================================
   Finora Version Control & Changelog Catalog
   Single source of truth for current version badge and Admin Portal changelog
   ========================================================================== */

(function () {
  const RELEASES = [
    {
      version: 'v1.36.22',
      date: '02/01/2027',
      title: 'Categoria em Menu Suspenso Também em Contas Fixas',
      tag: 'Atual',
      items: [
        'Contas Fixas (criar/editar): campo de categoria alterado de texto livre para menu suspenso em ordem alfabética com as categorias cadastradas na aba Categorias (padrão "A identificar").',
      ],
    },
    {
      version: 'v1.36.21',
      date: '02/01/2027',
      title: 'Apenas Contas Principais no Seletor de Origem Prevista',
      tag: 'Melhoria',
      items: [
        'Lançamentos (Por dia): o mini card de Origem prevista agora exibe apenas contas principais, ocultando subcontas/caixinhas.',
      ],
    },
    {
      version: 'v1.36.20',
      date: '02/01/2027',
      title: 'Popover Flutuante de Origem Prevista (Por Dia)',
      tag: 'Melhoria',
      items: [
        'Lançamentos (Por dia): mini card de ícones de bancos agora renderiza como popover flutuante fixo acima de todos os elementos, eliminando conflitos de clique e cortes de overflow.',
      ],
    },
    {
      version: 'v1.36.19',
      date: '02/01/2027',
      title: 'Correção de Abertura do Mini Card de Origem Prevista',
      tag: 'Melhoria',
      items: [
        'Lançamentos (Por dia): corrigido o clique no botão de ícone de banco da Origem prevista para abrir e fechar imediatamente o mini card com os ícones dos bancos.',
      ],
    },
    {
      version: 'v1.36.18',
      date: '02/01/2027',
      title: 'Seletor Compacto de Origem Prevista por Ícone de Banco',
      tag: 'Melhoria',
      items: [
        'Lançamentos (Por dia): o seletor grande de Origem prevista foi substituído por um botão compacto com a logo do banco que abre um mini card apenas com os ícones dos bancos para escolha rápida.',
      ],
    },
    {
      version: 'v1.36.17',
      date: '02/01/2027',
      title: 'Busca por Palavra/Valor em Lançamentos, Lápis nos Previstos e Dias Úteis Desativado por Padrão',
      tag: 'Melhoria',
      items: [
        'Lançamentos: botão Compacto substituído por campo de busca com lupa para filtrar lançamentos e previstos por palavra ou valor.',
        'Lançamentos previstos: adicionado botão de lápis (editar) ao lado esquerdo de Marcar pago / Marcar recebido.',
        'Contas Fixas e Fontes de Renda: opção "Considerar apenas dias úteis" agora vem desativada (Não) por padrão ao criar novos registros.',
      ],
    },
    {
      version: 'v1.36.16',
      date: '02/01/2027',
      title: 'Mascote Sempre Visível com Efeito após Carga na Nuvem',
      tag: 'Melhoria',
      items: [
        'Mascote Finora agora fica visível desde o início na barra lateral e inicia a animação letra por letra de "Olá, Nome" assim que todos os dados da nuvem terminam de carregar.',
      ],
    },
    {
      version: 'v1.36.15',
      date: '02/01/2027',
      title: 'Edição Rápida de Lançamentos ao Clicar no Item',
      tag: 'Melhoria',
      items: [
        'Lançamentos (Lista, Cards e Por dia): agora basta clicar em qualquer lançamento para abrir direto o modal de edição.',
      ],
    },
    {
      version: 'v1.36.14',
      date: '02/01/2027',
      title: 'Parcelas Pendentes/Pagas sem Perder o Scroll em Contas Fixas',
      tag: 'Melhoria',
      items: [
        'Contas Fixas: ao clicar em Parcelas (ou alternar entre Pendentes e Pagas / pular mês), a posição da rolagem agora é preservada sem pular para o topo.',
        'A lista de parcelas abre direto em Pendentes dentro de um painel interno compacto com rolagem própria.',
      ],
    },
    {
      version: 'v1.36.13',
      date: '02/01/2027',
      title: 'Otimização de Logos Personalizadas na Nuvem',
      tag: 'Melhoria',
      items: [
        'Logos personalizadas de bancos agora são compactadas automaticamente (72x72 WebP/JPEG, ~2 KB), evitando atingir o limite de tamanho do documento no Firestore e garantindo que permaneçam salvas após recarregar.',
      ],
    },
    {
      version: 'v1.36.12',
      date: '02/01/2027',
      title: 'Repaginação do Modal de Contas Fixas',
      tag: 'Melhoria',
      items: [
        'Modal de Contas Fixas ampliado (760px), com resumo de Saídas fixas, Entradas fixas e Líquido fixo no topo.',
        'Separação visual clara entre Saídas fixas e Entradas fixas, cards individuais com barra lateral colorida (vermelho/verde), espaçamento limpo e barra de rolagem oculta.',
      ],
    },
    {
      version: 'v1.36.11',
      date: '02/01/2027',
      title: 'Toggle de Exibição na Visão Geral em Contas',
      tag: 'Melhoria',
      items: [
        'Contas: adicionado um toggle minimalista ao lado do nome de cada banco para escolher se aquela conta aparece ou fica oculta na tela de Visão Geral.',
        'Visão Geral: contas exibidas também passam a respeitar a logo personalizada configurada pelo usuário.',
      ],
    },
    {
      version: 'v1.36.10',
      date: '02/01/2027',
      title: 'Modal Explicativo do Bot do Telegram em Lançamentos',
      tag: 'Melhoria',
      items: [
        'Ao clicar no ícone do Telegram na aba Lançamentos, abre um modal explicando como usar o bot (lançamentos, cartão parcelado, transferências e comandos), com botão para copiar @finora_regis_bot ou abrir direto no Telegram.',
      ],
    },
    {
      version: 'v1.36.9',
      date: '02/01/2027',
      title: 'Upload de Logo na Aba Contas e no Modal de Editar Conta',
      tag: 'Melhoria',
      items: [
        'Corrigido o clique direto na logo do banco na aba Contas para anexar/trocar a imagem sem abrir o extrato.',
        'Adicionado campo "Logo personalizada (opcional)" com pré-visualização, botão Anexar imagem e Remover dentro do modal de Criar/Editar Conta.',
      ],
    },
    {
      version: 'v1.36.8',
      date: '02/01/2027',
      title: 'Opção de Excluir VA / VR do Saldo p/ Pagamentos',
      tag: 'Melhoria',
      items: [
        'Contas: nova opção ao criar/editar conta ("Não considerar no Saldo p/ pagamentos") para contas de VA / VR exclusivas de alimentação não entrarem no saldo livre de pagamentos nem na projeção de caixa.',
      ],
    },
    {
      version: 'v1.36.7',
      date: '02/01/2027',
      title: 'Mascote Letra por Letra após Carregamento e Atalho do Bot Telegram em Lançamentos',
      tag: 'Melhoria',
      items: [
        'Mascote Finora e saudação "Olá, Nome" agora só aparecem após o carregamento completo da página e dos dados na nuvem, digitando lentamente letra por letra.',
        'Adicionado ícone de acesso direto ao Bot do Telegram (@finora_regis_bot) na barra de Lançamentos.',
      ],
    },
    {
      version: 'v1.36.6',
      date: '02/01/2027',
      title: 'Alinhamento dos Controles no Extrato da Conta',
      tag: 'Melhoria',
      items: [
        'Extrato da Conta: seletor de conta, seletor de mês e botão Voltar agora ficam alinhados lado a lado em uma única linha limpa à direita.',
      ],
    },
    {
      version: 'v1.36.5',
      date: '02/01/2027',
      title: 'Refino Visual do Gráfico de Previsão Financeira',
      tag: 'Melhoria',
      items: [
        'Gráfico de Previsão Financeira: sombreamento agora fica verde acima do zero e vermelho abaixo do zero, ancorado na linha de R$ 0.',
        'Corrigido o sinal negativo nos valores do eixo Y (-R$ ...), alinhado o rótulo de R$ 0 à linha tracejada e aplicada interpolação monótona para eliminar ondulações artificiais na curva.',
      ],
    },
    {
      version: 'v1.36.4',
      date: '02/01/2027',
      title: 'Previsão Financeira Detalhada no Hover e Cards Simétricos na Visão Geral',
      tag: 'Melhoria',
      items: [
        'Gráfico de Previsão Financeira: ao passar o mouse em qualquer dia, o tooltip agora detalha Saldo previsto, Entradas previstas, Saídas previstas e Líquido do dia.',
        'Visão Geral: removidos os botões Pago/Recebido da lista Previstos & Realizados e ajustados os cards Previstos & Realizados e Análise por categoria para terem exatamente o mesmo tamanho.',
      ],
    },
    {
      version: 'v1.36.3',
      date: '02/01/2027',
      title: 'Correção da Visão Geral e Tag de Versão Minimalista',
      tag: 'Melhoria',
      items: [
        'Corrigido erro de data (`Store.parseDate`) na Visão Geral que impedia a renderização da tela inicial.',
        'Tag de versão no rodapé da barra lateral redesenhada com visual mais moderno e minimalista.',
      ],
    },
    {
      version: 'v1.36.2',
      date: '02/01/2027',
      title: 'Contas Teste sem Tag de Pioneiro',
      tag: 'Melhoria',
      items: [
        'Contas marcadas como Conta Teste não exibem mais o selo/tag de Pioneiro (#Nº) no menu do usuário nem na aba Meu Perfil.',
      ],
    },
    {
      version: 'v1.36.1',
      date: '02/01/2027',
      title: 'Correção de Carregamento na Nuvem, Mascote e Registro de Login',
      tag: 'Melhoria',
      items: [
        'Corrigido erro crítico na inicialização da conta na nuvem que impedia o carregamento do painel e travava o Mascote.',
        'Corrigida a persistência automática do histórico de login e último acesso (exibido no Painel Admin) e do modal Categorizar em massa.',
      ],
    },
    {
      version: 'v1.36.0',
      date: '02/01/2027',
      title: 'Previstos & Realizados do Mês, Gráfico de Categorias e Categorização em Massa',
      tag: 'Melhoria',
      items: [
        'Visão Geral: painel esquerdo reformulado para Previstos & Realizados do mês atual (agrupado por categoria, sem transferências internas, com abas Tudo / Realizado / Previsto e botão rápido Pago/Recebido).',
        'Visão Geral: novo gráfico Análise por categoria (donut + barras proporcionais) com seletor de período (Mês atual, Todos os meses ou mês específico) e filtro Tudo / Realizado / Previsto.',
        'Categorias: ordenação alfabética automática em todos os menus suspensos, categoria padrão "A identificar" em novos lançamentos e pacote completo de categorias CLT.',
        'Lançamentos: novo modal Categorizar em massa com busca, seleção múltipla e aplicação em lote para organizar rapidamente lançamentos "A identificar".',
        'Painel Admin (Usuários): exibição limpa apenas com o ícone de histórico de acesso alinhado aos botões de ação.',
      ],
    },
    {
      version: 'v1.35.0',
      date: '01/01/2027',
      title: 'Conciliação 2 Colunas, Busca Global, Dívida Parcelada e Logos Personalizadas',
      tag: 'Melhoria',
      items: [
        'Tela de Conciliação repaginada em 2 colunas (bancos na vertical à esquerda e lançamentos limpos à direita com menu compacto de ações).',
        'Busca Global no cabeçalho para pesquisar Lançamentos, Contas, Cartões e Categorias em um único campo.',
        'Cadastro de Dívida parcelada com cálculo automático, lista interativa de parcelas pagas, conciliação automática e proteção de saldo histórico.',
        'Contas Fixas com edição de tipo (Saída / Entrada), abas de filtro (Todas / Saídas / Entradas) e ocultação de "Não pagar este mês" em entradas.',
        'Upload de logo personalizada clicando diretamente no ícone de qualquer banco em Contas ou Extrato.',
        'Subcontas com distinção clara entre Saldo bruto no banco e Disponível para resgate (taxas/juros absorvidos automaticamente sem gerar lançamento).',
        'Limpeza geral de botões redundantes, correção de alinhamentos no Extrato e Linha do Tempo, persistência do Mascote no login e exibição da versão no rodapé da barra lateral.',
        'Painel Admin (Usuários): monitoramento de último acesso e modal com histórico de login (data, hora e dispositivo/navegador).',
      ],
    },
    {
      version: 'v1.34.5',
      date: '31/12/2026',
      title: 'Submenus em Lançamentos (Extrato & Linha do Tempo) + Pular Mês em Contas Fixas',
      tag: 'Melhoria',
      items: [
        'Extrato e Linha do Tempo movidos para submenus retráteis de Lançamentos na barra lateral (acessíveis clicando na setinha à direita).',
        'Barra de Lançamentos limpa mantendo apenas Contas fixas, Transferência e + Lançamento.',
        'Modal de Contas Fixas atualizado com painel de Detalhes (histórico de meses pagos, pendentes e próxima parcela) e botão "Não pagar este mês" para remover a conta dos lançamentos daquele mês específico.',
      ],
    },
    {
      version: 'v1.34.4',
      date: '31/12/2026',
      title: 'Logos Reais via Brandfetch + Contas de Benefício (VR / VA · Pluxee, Alelo, Ticket...)',
      tag: 'Melhoria',
      items: [
        'Integração com a Brandfetch Logo CDN oficial para exibir as logos reais de todos os bancos e bandeiras de benefício com fallback automático.',
        'Adicionados tipos de conta Vale Refeição (VR), Vale Alimentação (VA) e Benefício (VR/VA) com bandeiras prontas: Pluxee, Alelo, Ticket, VR Benefícios, Flash, Caju e Swile.',
      ],
    },
    {
      version: 'v1.34.3',
      date: '31/12/2026',
      title: 'Bot Telegram: Transferências, Cartão Parcelado, Baixa em Contas Fixas e Check-in 22h',
      tag: 'Melhoria',
      items: [
        'Transferências entre contas pelo texto (ex: "transferi 100 do inter pro 99pay") com atualização automática dos dois saldos.',
        'Compras no cartão de crédito à vista ou parceladas (ex: "passei 300 em 3x no nubank mercado livre") sempre questionando o mês/fatura da 1ª parcela.',
        'Comando /pendentes para listar contas fixas em aberto no mês e dar baixa escolhendo a conta paga.',
        'Check-in Noturno às 22h (/checkin e endpoint /api/telegram/nightly-checkin) com resumo do dia e saldo livre.',
      ],
    },
    {
      version: 'v1.34.2',
      date: '31/12/2026',
      title: 'Tags em Pílulas (Founder + Cargos), Correção do Botão Extrato e Voltar na Linha do Tempo',
      tag: 'Melhoria',
      items: [
        'Seleção de tags em Meu Perfil reformulada com pílulas clicáveis (Painel, Menu e Perfil) sem caixas de seleção, exibindo individualmente Founder, Licença, Pioneiro, Admin, Sócio/Sócia e Suporte.',
        'Corrigido o clique do botão Extrato na barra de Lançamentos (agora abre o extrato e o botão Voltar retorna para Lançamentos).',
        'Adicionado botão Voltar para Lançamentos no cabeçalho da Linha do Tempo.',
      ],
    },
    {
      version: 'v1.34.1',
      date: '31/12/2026',
      title: 'Menu Lateral Mais Limpo: Roadmap em Suporte, Linha do Tempo & Extrato em Lançamentos',
      tag: 'Melhoria',
      items: [
        'Removidos Roadmap e Linha do Tempo do menu lateral para deixar a navegação mais limpa.',
        'Botão Roadmap integrado ao cabeçalho de Suporte (ao lado de Atualizar e + Novo chamado) com botão de retorno.',
        'Botões Extrato e Linha do Tempo adicionados à barra de Lançamentos, com menu suspenso no estilo Finora dentro do Extrato para trocar de banco rapidamente.',
      ],
    },
    {
      version: 'v1.34.0',
      date: '31/12/2026',
      title: 'Novo Meu Perfil, Tags no Painel Principal, Mascote no Admin e Menu Reorganizado',
      tag: 'Melhoria',
      items: [
        'Mascote animado do Finora adicionado no cabeçalho do Portal Admin.',
        'Menu lateral do Portal Admin reorganizado por prioridade (Painel Executivo, Usuários, Licenças, Suporte, Roadmap, E-mails e Versionamento por último).',
        'Página Meu Perfil repaginada com layout moderno em cards e controle completo de todas as tags da conta (Licença/Founder, Pioneiro e Cargos Admin) com opção de exibição no Painel Principal, Menu e Perfil.',
        'Removido o card duplicado de Categorias da aba Configurações.',
      ],
    },
    {
      version: 'v1.33.10',
      date: '30/12/2026',
      title: 'Mascote Finora: Animação de Entrada (Olá, Nome -> Finora) e Alinhamento',
      tag: 'Melhoria',
      items: [
        'Alinhada a pílula do Finora no topo do menu lateral e removido o campo de digitação/chat interno.',
        'Ao abrir ou recarregar o portal, a pílula exibe "Olá, Nome" com o mascote à direita, dá uma piscada, fecha deslizando o mascote para a esquerda e abre novamente para a direita digitando "Finora" letra por letra.',
      ],
    },
    {
      version: 'v1.33.9',
      date: '30/12/2026',
      title: 'Bot Telegram: Consultas Rápidas (/hoje, /mes, /faturas e /ultimos)',
      tag: 'Melhoria',
      items: [
        'Adicionadas consultas rápidas no bot do Telegram: /hoje (movimentações do dia), /mes (resumo mensal + top 3 categorias), /faturas (faturas em aberto dos cartões) e /ultimos (últimos 5 lançamentos com botões de apagar e estorno automático no saldo).',
        'Mantido o fluxo direto de lançamento por texto com cache rápido em memória.',
      ],
    },
    {
      version: 'v1.33.8',
      date: '30/12/2026',
      title: 'Bot Telegram: Resposta Instantânea nos Botões do Menu',
      tag: 'Melhoria',
      items: [
        'Adicionado cache em memória de sessão e token do GCP no servidor para eliminar consultas repetidas ao Firestore em cada clique de botão do menu /lancar.',
        'Resposta de callback (answerCallbackQuery) e atualização da mensagem agora rodam em paralelo, e /saldo + confirmação leem apenas o documento do próprio usuário.',
      ],
    },
    {
      version: 'v1.33.7',
      date: '30/12/2026',
      title: 'Bot Telegram: Menu Interativo /lancar (Conta, Valor, Descrição e Data)',
      tag: 'Melhoria',
      items: [
        'Comando /lancar no bot do Telegram agora abre um menu interativo com botões para escolher Tipo (Saída/Entrada), Conta, Valor, Descrição e Data (Hoje, Ontem ou DD/MM/AAAA).',
        'Mantido o reconhecimento automático de mensagens digitadas em linguagem natural (incluindo suporte a "ontem" ou data DD/MM/AAAA no texto).',
      ],
    },
    {
      version: 'v1.33.6',
      date: '30/12/2026',
      title: 'Configurações: Opção de Movimento do Mascote Finora',
      tag: 'Melhoria',
      items: [
        'Adicionada em Configurações a opção "Mascote Finora (olhinhos)" para alternar entre "Seguir o mouse" e "Movimento padrão" (olhando suavemente de um lado para o outro e piscando sem seguir o cursor).',
      ],
    },
    {
      version: 'v1.33.5',
      date: '30/12/2026',
      title: 'Topo do Menu Lateral Minimalista (Apenas Finora)',
      tag: 'Melhoria',
      items: [
        'Pílula interativa do menu lateral agora exibe apenas "Finora" junto aos olhinhos animados, sem o texto extra e sem a tag de versão abaixo.',
      ],
    },
    {
      version: 'v1.33.4',
      date: '30/12/2026',
      title: 'Olhinhos Animados em Repouso (Piscada e Olhar Suave)',
      tag: 'Melhoria',
      items: [
        'Quando o mouse fica parado, os olhinhos da pílula do Finora agora balançam suavemente de um lado para o outro e piscam naturalmente a cada poucos segundos, retomando o rastreamento do cursor assim que você move o mouse.',
      ],
    },
    {
      version: 'v1.33.3',
      date: '30/12/2026',
      title: 'Pílula Interativa no Lugar da Logo + Balão de Resposta Abaixo',
      tag: 'Melhoria',
      items: [
        'Pílula interativa preta ("Bom dia/Boa tarde/Boa noite, NOME") com olhinhos que seguem o mouse movida para o lugar da logo do Finora no topo do menu lateral, ficando acessível em todas as abas.',
        'Popup de resposta posicionado abaixo da pílula para ficar 100% visível.',
      ],
    },
    {
      version: 'v1.33.2',
      date: '30/12/2026',
      title: 'Saudação Interativa com Olhinhos que Seguem o Mouse',
      tag: 'Melhoria',
      items: [
        'Nova pílula interativa preta no topo da Visão Geral ("Bom dia/Boa tarde/Boa noite, NOME") com bolinha branca e olhinhos que acompanham o mouse em tempo real com perspectiva 3D.',
        'Ao clicar, a pílula expande para digitar uma mensagem e os olhinhos viram a seta ↑ de envio; ao responder, exibe o balão acima e pisca feliz (⌒ ⌒).',
      ],
    },
    {
      version: 'v1.33.1',
      date: '30/12/2026',
      title: 'Bot Telegram: Pergunta de Descrição e Edição Antes de Confirmar',
      tag: 'Melhoria',
      items: [
        'O bot @finora_regis_bot agora pergunta automaticamente a descrição quando ela não for informada na mensagem e inclui o botão "Editar descrição" no card de confirmação antes de lançar.',
      ],
    },
    {
      version: 'v1.33.0',
      date: '30/12/2026',
      title: 'Bot Interativo do Telegram (@finora_regis_bot)',
      tag: 'Novidade',
      items: [
        'Integração oficial com bot do Telegram (/api/telegram/webhook) para lançar entradas, saídas e consultar saldos em tempo real.',
        'Perguntas interativas com botões clicáveis quando faltar o tipo (Saída/Entrada) ou a conta, além de confirmação rápida antes de gravar no Finora.',
      ],
    },
    {
      version: 'v1.32.9',
      date: '30/12/2026',
      title: 'Limpeza de Integração WhatsApp (Movido para o Roadmap)',
      tag: 'Melhoria',
      items: [
        'Removida temporariamente a rota de webhook do WhatsApp no servidor do Finora; a integração de lançamentos automáticos via WhatsApp/Telegram foi registrada no Roadmap para implementação futura.',
      ],
    },
    {
      version: 'v1.32.7',
      date: '30/12/2026',
      title: 'Extrato da Conta: Botão Voltar à Direita do Seletor de Mês',
      tag: 'Melhoria',
      items: [
        'Botão ‹ Voltar no Extrato da Conta movido para a direita do seletor de mês.',
      ],
    },
    {
      version: 'v1.32.6',
      date: '30/12/2026',
      title: 'Extrato da Conta: Seletor de Mês Alinhado à Direita',
      tag: 'Melhoria',
      items: [
        'Seletor de mês (‹ Mês Ano ›) no Extrato da Conta alinhado na mesma linha do nome do banco, à direita.',
      ],
    },
    {
      version: 'v1.32.5',
      date: '30/12/2026',
      title: 'Lançamentos: Filtro por Banco, Correção de Edição e Logo nas Faturas',
      tag: 'Melhoria',
      items: [
        'Adicionado seletor de banco/cartão ao lado dos filtros de Lançamentos para visualizar apenas movimentações da conta escolhida.',
        'Corrigido o botão Editar (e + Lançamento) que não abria devido a referência incorreta no seletor de categoria.',
        'Lançamentos de fatura agora exibem o logo do banco vinculado ao cartão, e o botão no topo exibe apenas "Contas fixas".',
      ],
    },
    {
      version: 'v1.32.4',
      date: '30/12/2026',
      title: 'Lançamentos em Tela Cheia + Contas Fixas em Popup + Correção de Cartão Open Finance',
      tag: 'Melhoria',
      items: [
        'Seção de Lançamentos agora ocupa 100% da largura da tela; Contas fixas & recorrentes foi movida para o botão Contas fixas no topo, abrindo em popup.',
        'Corrigida a exibição de "Conta removida" nos lançamentos importados de cartões via Open Finance: agora exibem automaticamente o nome do cartão vinculado e o logo do banco (inclusive para lançamentos já importados).',
      ],
    },
    {
      version: 'v1.32.3',
      date: '30/12/2026',
      title: 'Conciliação: Bancos em Linha Única (3 por Vez)',
      tag: 'Melhoria',
      items: [
        'Bancos conectados no Open Finance agora são exibidos em uma única linha com 3 bancos por vez, com setas ‹ e › para avançar pelos demais bancos sem ocupar várias linhas.',
      ],
    },
    {
      version: 'v1.32.2',
      date: '30/12/2026',
      title: 'Lançamentos Padronizados em 2 Linhas com Logo do Banco',
      tag: 'Melhoria',
      items: [
        'Seção de Lançamentos reorganizada em padrão visual de 2 linhas alinhadas: linha 1 com descrição e valor à direita; linha 2 com ícone + nome do banco, data (DD/MM/AAAA), categoria, selo de conciliação e ações (Editar / ×).',
      ],
    },
    {
      version: 'v1.32.1',
      date: '30/12/2026',
      title: 'Menu Lateral Mais Limpo',
      tag: 'Melhoria',
      items: [
        'Removido o card/badge da Assistente Nora no rodapé do menu lateral.',
      ],
    },
    {
      version: 'v1.32.0',
      date: '30/12/2026',
      title: 'Gestão de Categorias em Sistema + Edição em Massa',
      tag: 'Novidade',
      items: [
        'Nova aba Categorias em Sistema no menu lateral, mapeando automaticamente todas as categorias cadastradas e encontradas nos lançamentos (incluindo extratos e Open Finance em inglês).',
        'Renomeação global de categorias (atualiza automaticamente lançamentos, contas fixas e cartões) e botão Painel de lançamentos para filtrar por categoria e recategorizar lançamentos em massa.',
        'Menu suspenso com as categorias cadastradas em todos os lançamentos (Novo/Editar Lançamento, Conciliação e Compra no Cartão).',
      ],
    },
    {
      version: 'v1.31.11',
      date: '30/12/2026',
      title: 'Conciliação: Sugestão de Ignorar Apenas na Mesma Data Exata',
      tag: 'Melhoria',
      items: [
        'A sugestão "Já conciliado no Open Finance · Sugestão: Ignorar" agora só é exibida quando o lançamento casado tem exatamente a mesma data, evitando falsos positivos em transações de mesmo valor em dias diferentes.',
      ],
    },
    {
      version: 'v1.31.10',
      date: '30/12/2026',
      title: 'Conciliação: Todos os Botões de Ação Sempre Disponíveis',
      tag: 'Melhoria',
      items: [
        'Todos os botões de ação (Importar, Lançar, ⇄ Transf., Conciliar e Ignorar) agora permanecem sempre disponíveis nos itens pendentes da conciliação, destacando em preto apenas a ação recomendada pelo Finora.',
      ],
    },
    {
      version: 'v1.31.9',
      date: '30/12/2026',
      title: 'Conciliação: Detalhes do Lançamento Casado via Ícone "?"',
      tag: 'Melhoria',
      items: [
        'Adicionado botão circular "?" ao lado do selo de lançamento casado/previsto na conciliação para abrir os detalhes completos daquele lançamento no Finora (descrição, valor, data, tipo, categoria, conta e status de conciliação).',
      ],
    },
    {
      version: 'v1.31.8',
      date: '30/12/2026',
      title: 'Cartões: Avanço Automático para a Próxima Fatura em Aberto',
      tag: 'Melhoria',
      items: [
        'Na aba Cartões, quando a fatura do mês atual já estiver paga, o cartão agora avança automaticamente para exibir a próxima fatura em aberto (com seus lançamentos e botões de Acessar fatura / + Compra já apontando para ela).',
      ],
    },
    {
      version: 'v1.31.7',
      date: '30/12/2026',
      title: 'Conciliação: Sugestão de Ignorar e Período Manual no Open Finance',
      tag: 'Melhoria',
      items: [
        'Lançamentos na conciliação que casam com movimentações já conciliadas via Open Finance no Finora agora exibem orientação clara e destacam o botão Ignorar como ação principal.',
        'Calendário de consulta do Open Finance atualizado com campos manuais De DD/MM/AAAA a DD/MM/AAAA acima do mês e seletores diretos de Mês e Ano.',
      ],
    },
    {
      version: 'v1.31.6',
      date: '30/12/2026',
      title: 'Trava de Saldo para Importações Anteriores à Data de Início',
      tag: 'Melhoria',
      items: [
        'Lançamentos importados ou registrados pela conciliação (Open Finance, OFX, CSV e PDF) com data anterior à data de início configurada no Finora agora são salvos apenas no histórico (excludedFromBalance) sem alterar o saldo atual das contas.',
        'Extrato da Conta ajustado para desconsiderar o impacto no saldo corrente de lançamentos históricos anteriores à data de início.',
      ],
    },
    {
      version: 'v1.31.5',
      date: '30/12/2026',
      title: 'Descrição Automática em Todas as Transferências de Saldo',
      tag: 'Melhoria',
      items: [
        'A descrição de toda transferência entre contas/subcontas agora é gerada e atualizada automaticamente conforme origem e destino (ex.: Transferência, Guardar ou Resgate: Conta A → Conta B).',
      ],
    },
    {
      version: 'v1.31.4',
      date: '30/12/2026',
      title: '99Pay Adicionado ao Catálogo de Bancos',
      tag: 'Novidade',
      items: [
        'Adicionada a instituição 99Pay (com logo oficial e tipos de subconta) disponível para cadastro de contas e cartões no Finora.',
      ],
    },
    {
      version: 'v1.31.3',
      date: '30/12/2026',
      title: 'Alinhamento de Saldos e Botão Resgatar nas Subcontas',
      tag: 'Ajuste',
      items: [
        'O botão "Resgatar" agora permanece visível (desativado em cinza) nas subcontas sem saldo, mantendo todos os saldos perfeitamente alinhados na coluna.',
      ],
    },
    {
      version: 'v1.31.2',
      date: '30/12/2026',
      title: 'Botão Editar Lançamento Direto no Extrato da Conta',
      tag: 'Melhoria',
      items: [
        'Adicionado botão "Editar" em cada lançamento dentro da tela de Extrato da Conta, atualizando automaticamente o extrato e o saldo após cada movimentação ao salvar.',
      ],
    },
    {
      version: 'v1.31.1',
      date: '30/12/2026',
      title: 'Correção na Abertura do Menu Suspenso de Marcação na Escala',
      tag: 'Correção',
      items: [
        'Adicionada a reinicialização de dropdowns ao final de renderSchedule() para que o menu suspenso "Marcar Folga / Falta / Feriado" abra imediatamente ao selecionar qualquer empresa.',
      ],
    },
    {
      version: 'v1.31.0',
      date: '30/12/2026',
      title: 'Extrato Bancário Completo por Dia com Saldo Após Cada Lançamento',
      tag: 'Novidade',
      items: [
        'Ao clicar em qualquer conta ou subconta (em Contas ou na Visão Geral), abre uma tela dedicada de Extrato da Conta (sem poluir o menu lateral) com botão Voltar e seletor de mês (‹ ›).',
        'Lançamentos agrupados por dia em formato de extrato real, exibindo o saldo exato após cada entrada ou saída e o saldo de fechamento de cada dia.',
      ],
    },
    {
      version: 'v1.30.6',
      date: '30/12/2026',
      title: 'Menu Suspenso na Escala (Marcar Folga, Falta e Feriado)',
      tag: 'Melhoria',
      items: [
        'Substituídos os botões de marcação na aba Escala por um menu suspenso unificado com as opções: Marcar Folga, Marcar Falta (DSR) e Marcar Feriado.',
        'Ao clicar em qualquer dia no calendário com a empresa selecionada, o dia é marcado/desmarcado conforme o modo escolhido (incluindo badge "Feriado").',
      ],
    },
    {
      version: 'v1.30.5',
      date: '30/12/2026',
      title: 'Seleção de Data Sempre Visível ao Lançar Entrada ou Saída',
      tag: 'Melhoria',
      items: [
        'O campo "Data" agora aparece sempre visível ao criar um novo lançamento de entrada ou saída (já preenchido com a data de hoje, podendo alterar para qualquer data).',
      ],
    },
    {
      version: 'v1.30.4',
      date: '30/12/2026',
      title: 'Correção na Abertura de Subcontas no Seletor de Contas',
      tag: 'Correção',
      items: [
        'Corrigida a propagação de clique no menu do seletor de contas em 2 níveis: agora ao clicar em um banco com subcontas (ex.: Itaú), o menu permanece aberto exibindo a conta corrente em 1º lugar e todas as subcontas logo abaixo.',
      ],
    },
    {
      version: 'v1.30.3',
      date: '30/12/2026',
      title: 'Seção "Contas & Saldos" na Visão Geral (Acima da Previsão Financeira)',
      tag: 'Melhoria',
      items: [
        'Adicionada a seção dedicada "Contas & Saldos" na Visão Geral logo acima da Previsão Financeira, listando todas as contas com saldo corrente, total reservado em subcontas e clique direto para abrir o extrato mensal.',
      ],
    },
    {
      version: 'v1.30.2',
      date: '30/12/2026',
      title: 'Card "Hoje" na Visão Geral Sempre Minimizado por Padrão',
      tag: 'Melhoria',
      items: [
        'O card "Hoje" (o que temos para hoje e atrasados) na Visão Geral agora começa sempre minimizado, com contador de itens e botão "Mostrar / Minimizar" para expandir quando desejar.',
      ],
    },
    {
      version: 'v1.30.1',
      date: '30/12/2026',
      title: 'Extrato Mensal por Conta ao Clicar na Conta',
      tag: 'Novidade',
      items: [
        'Ao clicar em qualquer conta ou subconta (na aba Contas ou nos chips da Visão Geral), abre o modal de Extrato exclusivo daquela conta no mês atual, com setas (‹ ›) para avançar ou voltar os meses e resumo de entradas, saídas e saldo do mês.',
      ],
    },
    {
      version: 'v1.30.0',
      date: '30/12/2026',
      title: 'Seletor de Contas em 2 Níveis (Corrente → Subcontas) e Novo Card de Saldo Total',
      tag: 'Novidade',
      items: [
        'Todos os seletores de conta do Finora agora exibem primeiro apenas as contas correntes cadastradas; ao clicar em uma conta com subcontas, abre dentro do mesmo menu a opção "Conta corrente" em primeiro lugar e as subcontas logo abaixo.',
        'Visão Geral atualizada: removida a lista de contas de dentro do card "Saldo p/ pagamentos" e adicionado o novo card "Saldo de todas as contas" exibindo o saldo total e o saldo reservado em subcontas.',
      ],
    },
    {
      version: 'v1.29.4',
      date: '30/12/2026',
      title: 'Coluna Contatos (E-mail e Telefone com Cópia) em Licenças',
      tag: 'Melhoria',
      items: [
        'Na aba Licenças do Portal Admin, a coluna Usuário agora exibe apenas o nome da pessoa.',
        'Nova coluna Contatos com ícones de e-mail e telefone: clique no ícone para visualizar o dado e clique no dado para copiar.',
      ],
    },
    {
      version: 'v1.29.3',
      date: '30/12/2026',
      title: 'Correção na Navegação da Aba Linha do Tempo',
      tag: 'Correção',
      items: [
        'Registrada a rota "timeline" em VIEW_TITLES e no menu mobile para que o clique em "Linha do Tempo" abra a tela corretamente.',
      ],
    },
    {
      version: 'v1.29.2',
      date: '30/12/2026',
      title: 'Remoção das Logos Automáticas nos Lançamentos',
      tag: 'Ajuste',
      items: [
        'Removida a exibição automática de logos de serviços e lojas nas descrições de lançamentos, Visão Geral, Cartões e Linha do Tempo.',
      ],
    },
    {
      version: 'v1.29.1',
      date: '30/12/2026',
      title: 'Menu Lateral Restaurado no Modo Único (Controle Financeiro)',
      tag: 'Ajuste',
      items: [
        'Removido o seletor Hub Multi-Módulos do menu lateral, restaurando o menu completo padrão mantendo a nova aba Linha do Tempo Financeira.',
      ],
    },
    {
      version: 'v1.29.0',
      date: '30/12/2026',
      title: 'Linha do Tempo Financeira e Hub Multi-Módulos no Menu Lateral',
      tag: 'Novidade',
      items: [
        'Novo Hub Multi-Módulos logo abaixo da marca Finora no menu lateral com 3 ícones (Controle Financeiro, Trabalho & CLT e Rotina & Metas), alternando a navegação de cada módulo.',
        'Nova aba "Linha do Tempo" com visão cronológica unificada de salários/holerites, compras, dívidas/consignados, quitações e transferências, com filtros rápidos e logos automáticas dos serviços.',
      ],
    },
    {
      version: 'v1.28.0',
      date: '30/12/2026',
      title: 'Configuração Otimizada do Open Finance (Pluggy)',
      tag: 'Novidade',
      items: [
        'Novo endpoint /api/openfinance/test e botão "Testar conexão e identificar bancos" que valida Client ID/Secret em tempo real, identifica o nome real de cada banco conectado na Pluggy e vincula automaticamente à conta correspondente no Finora.',
        'Barra de progresso guiada (Chaves + Bancos vinculados), atalho direto para meu.pluggy.ai, validação visual de UUID, botão Mostrar/Ocultar no Client Secret e opções avançadas recolhidas para deixar a tela mais limpa.',
      ],
    },
    {
      version: 'v1.27.5',
      date: '29/12/2026',
      title: 'Redirecionamento Automático para o Login do Finora após Reset de Senha',
      tag: 'Melhoria',
      items: [
        'Adicionado continueUrl (https://regiss.me/finora/login/) no link oficial de redefinição de senha do Firebase, redirecionando o usuário direto para o login do Finora assim que concluir a troca.',
      ],
    },
    {
      version: 'v1.27.4',
      date: '29/12/2026',
      title: 'E-mail de Redefinição de Senha em Português (pt-BR)',
      tag: 'Melhoria',
      items: [
        'Adicionado o cabeçalho X-Firebase-Locale: pt-BR no disparo do link oficial de redefinição de senha do Firebase Auth para que o e-mail chegue 100% em português.',
      ],
    },
    {
      version: 'v1.27.3',
      date: '29/12/2026',
      title: 'Correção no Envio de Aviso Finora por E-mail e Registro do Reset',
      tag: 'Correção',
      items: [
        'Corrigido ReferenceError (escHtml) no endpoint /api/admin/send-credentials que causava "Failed to fetch" ao clicar em "Enviar aviso Finora por e-mail".',
        'O disparo do link oficial de redefinição de senha (Firebase) agora também é registrado automaticamente na aba E-mails do Portal Admin.',
      ],
    },
    {
      version: 'v1.27.2',
      date: '29/12/2026',
      title: 'Reset Oficial de Senha (Firebase) e Registro Garantido na Aba E-mails',
      tag: 'Melhoria',
      items: [
        'Reset de senha no modal de Segurança atualizado para o fluxo oficial do Firebase Auth (sendOobCode PASSWORD_RESET), funcionando 100% no Starter Tier sem erro INSUFFICIENT_PERMISSION.',
        'Botão "Enviar aviso Finora por e-mail" sempre disponível e gravando automaticamente a cópia exata na aba E-mails (somente visualização).',
      ],
    },
    {
      version: 'v1.27.1',
      date: '29/12/2026',
      title: 'Correção de CORS no Reset de Senha e Botão de E-mail Sempre Visível',
      tag: 'Correção',
      items: [
        'Liberado o cabeçalho Authorization no CORS do servidor Cloud Run, corrigindo o erro "Failed to fetch" ao resetar senha e enviar credenciais pelo domínio regiss.me.',
        'Botão "Enviar credenciais por e-mail" agora fica sempre visível no modal de Segurança (habilitado automaticamente assim que a senha temporária é gerada).',
      ],
    },
    {
      version: 'v1.27.0',
      date: '29/12/2026',
      title: 'Controle de E-mails Enviados (Somente Visualização) no Portal Admin',
      tag: 'Novidade',
      items: [
        'Todos os e-mails disparados pelo Finora (credenciais temporárias e notificações de chamados) agora são registrados automaticamente no Firestore (sent_emails).',
        'Nova aba "E-mails" no Portal Admin (somente visualização) com filtros por tipo e visualização da cópia exata do e-mail (remetente, destinatário, assunto, data/hora, status e conteúdo HTML fiel).',
      ],
    },
    {
      version: 'v1.26.2',
      date: '29/12/2026',
      title: 'Correção no Modal de Segurança, API de Reset e Regras Firestore',
      tag: 'Correção',
      items: [
        'Corrigida a centralização do modal de Segurança da Conta (usando arc-dialog-backdrop) no Portal Admin e no modal obrigatório de nova senha.',
        'Corrigido o erro HTTP 405 ao resetar senha/enviar credenciais via domínio regiss.me, direcionando as chamadas diretamente para a API do Cloud Run.',
        'Atualizadas as regras do Firestore (finora-db) para liberar a gravação dos campos mustChangePassword e passwordResetAt.',
      ],
    },
    {
      version: 'v1.26.1',
      date: '29/12/2026',
      title: 'Correção no Cálculo de Descontos do Resumo Anual de Holerites',
      tag: 'Correção',
      items: [
        'Corrigido o cálculo de descontos no Resumo Anual para não somar o valor de adiantamento como desconto na própria folha de adiantamento e respeitar descontos zerados (R$ 0,00) com precisão.',
      ],
    },
    {
      version: 'v1.26.0',
      date: '29/12/2026',
      title: 'Painel de Segurança na Gestão de Usuários e Troca Obrigatória de Senha',
      tag: 'Novidade',
      items: [
        'Novo ícone de Segurança (escudo) ao lado da engrenagem na aba Usuários do Portal Admin, com geração de senha temporária aleatória, envio de credenciais por e-mail (Brevo) e controle de exigência de troca de senha.',
        'Ao entrar com a senha temporária, o Finora abre automaticamente um painel obrigatório para o usuário definir sua nova senha pessoal.',
        'Menu de configuração (engrenagem) reorganizado em grade limpa e mais legível para planos, funções administrativas e conta teste.',
      ],
    },
    {
      version: 'v1.25.10',
      date: '29/12/2026',
      title: 'Seletor de Ano com Setas na Seção de Holerites',
      tag: 'Melhoria',
      items: [
        'Substituído o menu suspenso de anos em Holerites confirmados (aba Renda) por um controle minimalista com setas (‹ 2026 ›) para avançar e voltar os anos com 1 clique.',
      ],
    },
    {
      version: 'v1.25.9',
      date: '29/12/2026',
      title: 'Ordenação dos Consignados pela Data de Contrato',
      tag: 'Melhoria',
      items: [
        'Empréstimos consignados CLT agora são ordenados pela data de contrato (mais antigos primeiro) tanto na aba Dívidas quanto na Conciliação de Consignado.',
      ],
    },
    {
      version: 'v1.25.8',
      date: '29/12/2026',
      title: 'Consignados Sempre Visíveis por Ordem de Início na Conciliação',
      tag: 'Melhoria',
      items: [
        'Todos os consignados com parcelas não conciliadas agora aparecem sempre na aba "Pendentes", ordenados por quem começou a descontar primeiro e sem amarrar parcelas à data cadastrada.',
        'Parcelas já conciliadas somem automaticamente do seletor; na aba "Conciliados", cada parcela conciliada do mês aparece listada individualmente com botão de desfazer.',
      ],
    },
    {
      version: 'v1.25.7',
      date: '29/12/2026',
      title: 'Parcelas da Conciliação Consignado a Partir da Primeira',
      tag: 'Correção',
      items: [
        'A conciliação de consignado agora sempre sugere a primeira parcela ainda não conciliada (em ordem crescente #1, #2, #3...) em vez da última.',
        'Ao selecionar manualmente uma parcela e trocar de mês no modal, a parcela escolhida é mantida sem resetar.',
      ],
    },
    {
      version: 'v1.25.6',
      date: '29/12/2026',
      title: 'Correção no Botão Detalhes dos Consignados',
      tag: 'Correção',
      items: [
        'Corrigido o clique em "Detalhes" / nome do empréstimo consignado na aba Dívidas para expandir e minimizar os detalhes corretamente.',
      ],
    },
    {
      version: 'v1.25.5',
      date: '29/12/2026',
      title: 'Fila Limpa de Pendentes/Conciliados e Alinhamento na Conciliação Consignado',
      tag: 'Melhoria',
      items: [
        'Parcelas e meses já conciliados agora saem automaticamente da aba "Pendentes", deixando apenas o que falta conciliar.',
        'Nova aba "Conciliados" dentro do modal para consultar todos os meses/parcelas já conciliados e desfazer quando necessário.',
        'Removidas barras de rolagem internas e alinhadas as colunas de Consignados e Meses na mesma linha horizontal abaixo do resumo da competência.',
      ],
    },
    {
      version: 'v1.25.4',
      date: '29/12/2026',
      title: 'Cards Compactos e Expansíveis na Aba Dívidas',
      tag: 'Destaque',
      items: [
        'Empréstimos na aba Dívidas agora iniciam minimizados exibindo apenas nome, credor, progresso resumido e parcela mensal, com botão "▾ Detalhes" / "▴ Minimizar" para expandir todas as informações mantendo o controle independente de mostrar/ocultar parcelas.',
      ],
    },
    {
      version: 'v1.25.3',
      date: '29/12/2026',
      title: 'Tela Ampliada de Conciliação Consignado, Ordem Cronológica e Opção Desfazer',
      tag: 'Destaque',
      items: [
        'Tela de Conciliação de Consignado CLT ampliada (até 1020px) com barra de progresso visual e cards de resumo mais intuitivos.',
        'Ordenação ajustada para começar pelos meses mais antigos com pendência.',
        'Adicionados botões explícitos "Desfazer" em cada parcela conciliada e "Desfazer mês" para reverter todas as conciliações da competência.',
      ],
    },
    {
      version: 'v1.25.2',
      date: '29/12/2026',
      title: 'Resumo Anual sem Ícone de Férias',
      tag: 'Melhoria',
      items: [
        'Removido o selo/ícone de férias da lista do Resumo anual de holerites, mantendo o destaque de férias apenas nos botões dos meses.',
      ],
    },
    {
      version: 'v1.25.1',
      date: '29/12/2026',
      title: 'Ocultar Contas Fixas Anteriores à Data de Início no Finora',
      tag: 'Melhoria',
      items: [
        'Contas fixas cujo dia de vencimento no mês visualizado for anterior à data de início do controle financeiro no Finora agora não aparecem mais no card Contas fixas & recorrentes.',
      ],
    },
    {
      version: 'v1.25.0',
      date: '29/12/2026',
      title: 'Conciliação de Empréstimo Consignado CLT com Holerites',
      tag: 'Destaque',
      items: [
        'Adicionado botão "Conciliação consignado" ao lado esquerdo de "+ Nova Dívida / Consignado" na aba Dívidas.',
        'Nova tela em 2 colunas: à direita os meses com desconto de consignado no holerite (com total descontado e saldo pendente de conciliação), e à esquerda a proposta de conciliação parcela a parcela que abate automaticamente do pendente.',
        'Parcelas conciliadas passam a exibir um check minimalista verde (✓) direto na linha do tempo do empréstimo na aba Dívidas.',
      ],
    },
    {
      version: 'v1.24.2',
      date: '29/12/2026',
      title: 'Painel de Férias & Previsão Concentrado no Botão Férias do Topo',
      tag: 'Destaque',
      items: [
        'Removido o card de férias da tela principal de Renda para manter o layout limpo; todo o painel de Férias & Próxima Previsão (previsão automática, histórico e novo registro) agora abre ao clicar no botão "🌴 Férias" no topo.',
      ],
    },
    {
      version: 'v1.24.1',
      date: '29/12/2026',
      title: 'Correção de Carregamento na Aba Renda e Botão Férias no Lugar de Detalhamento',
      tag: 'Melhoria',
      items: [
        'Corrigido erro ao recarregar a aba Renda na primeira inicialização de férias (substituída chamada inválida Store.save por Store.saveState).',
        'Botão "Detalhamento" no topo da aba Renda substituído definitivamente pelo botão "🌴 Férias".',
      ],
    },
    {
      version: 'v1.24.0',
      date: '29/12/2026',
      title: 'Gestão de Férias, Previsão Automática e Sombreamento Proporcional nos Meses',
      tag: 'Destaque',
      items: [
        'Nova seção "Férias & Próxima Previsão" na aba Renda com dados da empresa (data de admissão e regime de férias compulsórias/flexíveis), registro de férias e previsão automática das próximas férias.',
        'Sombreamento proporcional nos botões de meses em Holerites confirmados acompanhando exatamente os dias de férias em cada mês (ex.: final de Abril + quase todo Maio) com ícone 🌴.',
        'Removido o botão redundante "Detalhamento" no topo da aba Renda, concentrando o histórico completo em Holerites confirmados.',
      ],
    },
    {
      version: 'v1.23.12',
      date: '29/12/2026',
      title: 'Ícone de Férias nos Meses com Folha de Férias',
      tag: 'Melhoria',
      items: [
        'Adicionado ícone de férias (🌴) nos botões de meses e no Resumo anual sempre que o mês possuir folha de Férias registrada.',
      ],
    },
    {
      version: 'v1.23.11',
      date: '29/12/2026',
      title: 'Correção de Proventos Zerados no Resumo Anual de Holerites',
      tag: 'Melhoria',
      items: [
        'Corrigido o cálculo de proventos no Resumo anual para nunca exibir R$ 0,00 quando houver líquido/descontos ou quando o mês não possuir desconto de adiantamento na folha mensal.',
      ],
    },
    {
      version: 'v1.23.10',
      date: '29/12/2026',
      title: 'Ignorar "Salário Contratual" do Cabeçalho em Folhas de PLR/Extras',
      tag: 'Melhoria',
      items: [
        'Corrigida a leitura de folhas de PLR e complementares para ignorar o campo "Salário Contratual" do cabeçalho do holerite, evitando que proventos e descontos fiquem inflados nessas folhas.',
      ],
    },
    {
      version: 'v1.23.9',
      date: '29/12/2026',
      title: 'Refinamento de Classificação Mensal vs Adiantamento no OCR',
      tag: 'Melhoria',
      items: [
        'Garantido que folhas mensais lidas via OCR (que contêm INSS MES e DESCONTO ADIANTAMENTO) sejam sempre classificadas como Mensal e nunca confundidas com a folha de Adiantamento Quinzenal.',
      ],
    },
    {
      version: 'v1.23.8',
      date: '29/12/2026',
      title: 'Correção de Rodapé em 3 Colunas no OCR de Holerites',
      tag: 'Melhoria',
      items: [
        'Ajustada a leitura do rodapé quando o OCR agrupa Total de Proventos, Total de Descontos e Total Líquido na mesma linha, extraindo cada coluna na posição exata.',
      ],
    },
    {
      version: 'v1.23.7',
      date: '29/12/2026',
      title: 'Leitura Automática por OCR para Holerites em PDF de Imagem',
      tag: 'Destaque',
      items: [
        'Adicionado reconhecimento óptico de caracteres (OCR em português via Tesseract.js sob demanda) no importador de holerites: quando um PDF não possui camada de texto selecionável (PDF em imagem/escaneado), o Finora renderiza a página em alta resolução e lê automaticamente todos os valores.',
      ],
    },
    {
      version: 'v1.23.6',
      date: '29/12/2026',
      title: 'Resumo Anual Alinhado à Direita e Opção de Desconsiderar Adiantamento',
      tag: 'Destaque',
      items: [
        'Botão renomeado para "Resumo anual" e alinhado à direita (logo abaixo de "+ Interpretar Holerite").',
        'Adicionada opção "Desconsiderar adiantamento" (com explicação clara) no Resumo anual para usuários com adiantamento quinzenal, exibindo o total de descontos e proventos reais sem inflar pelo adiantamento.',
      ],
    },
    {
      version: 'v1.23.5',
      date: '29/12/2026',
      title: 'Unificação de Folhas Multi-Página (Página 1 + Página 2) no Leitor de Holerite',
      tag: 'Melhoria',
      items: [
        'Folhas extensas divididas em Página 1 e Página 2 (como meses com férias e múltiplas rubricas) agora são unificadas automaticamente antes da interpretação, garantindo totais exatos de Proventos, Descontos e Líquido.',
      ],
    },
    {
      version: 'v1.23.4',
      date: '29/12/2026',
      title: 'Consolidado Anual de Holerites (Jan a Dez)',
      tag: 'Destaque',
      items: [
        'Adicionado botão "Resumo [Ano]" após Dezembro na seção Holerites confirmados, exibindo o consolidado anual de Janeiro a Dezembro (Total de Proventos, Total de Descontos e Total Líquido Anual) com lista clicável mês a mês.',
      ],
    },
    {
      version: 'v1.23.3',
      date: '29/12/2026',
      title: 'Correção de Duplicidade na Folha Mensal com Desconto Complementar',
      tag: 'Melhoria',
      items: [
        'Priorizada a identificação explícita de "Folha MENSAL" antes de regras secundárias (como "Complementar"), evitando duplicidade quando a folha mensal contém a rubrica "Desconto Adiantamento Folha Complementar".',
      ],
    },
    {
      version: 'v1.23.2',
      date: '29/12/2026',
      title: 'Atrasados na Visão Geral, Seletor de Ano Minimalista e Novos Tipos de Holerite',
      tag: 'Destaque',
      items: [
        'Visão Geral ("Para hoje") agora exibe também receitas e saídas atrasadas com selo vermelho "Atrasado · DD/MM".',
        'Seletor de ano em Holerites confirmados redesenhado com menu suspenso minimalista no estilo Finora e criação automática de qualquer ano (ex.: 2019) assim que um holerite daquele ano for registrado.',
        'Modal de Interpretar Holerite agora oferece todos os tipos de folha (Salário Mensal, Adiantamento, 13º Salário, Adiantamento do 13º, PLR / Participação de Lucros, Férias, Complementar e Outro para digitar manualmente).',
      ],
    },
    {
      version: 'v1.23.1',
      date: '29/12/2026',
      title: 'Reconhecimento de Folha PLR / Participação de Lucros, Complementar e Rescisão',
      tag: 'Melhoria',
      items: [
        'Leitor multi-folha atualizado para identificar folhas de PLR / Participação de Lucros, Complementar e Rescisão separadamente da Folha Mensal, garantindo que todas as folhas do mês sejam salvas e somadas corretamente.',
      ],
    },
    {
      version: 'v1.23.0',
      date: '29/12/2026',
      title: 'Histórico Mensal de Holerites, Multi-PDF e Armazenamento de PDF na Nuvem',
      tag: 'Destaque',
      items: [
        'Importador de holerite agora aceita múltiplos arquivos PDF de uma vez e interpreta todas as folhas do mês (Mensal, 13º Salário, Adiantamento, Férias), preservando lançamentos para meses anteriores ao início do controle financeiro.',
        'Armazenamento dos PDFs de holerite na nuvem com botão "Ver PDF" direto em cada registro do mês.',
        'Seção Holerites confirmados redesenhada com seletor de Ano em menu suspenso + 12 botões de meses (com o mês atual destacado em verde) e resumo consolidado de Total de Proventos, Total de Descontos e Total Líquido.',
      ],
    },
    {
      version: 'v1.22.8',
      date: '29/12/2026',
      title: 'Leitura Inteligente de Holerite Multi-Folha, Consignado Moderno e Linha Vermelha no Gráfico',
      tag: 'Destaque',
      items: [
        'Leitor de holerite atualizado para separar PDFs com múltiplas folhas (13º, Mensal, Adiantamento) selecionando automaticamente a folha Mensal, usando reconhecimento estrito de valores em R$ e somando corretamente todos os descontos de E-Consignado e INSS.',
        'Layout de baixa automática de Consignado CLT modernizado no estilo Finora com seletores circulares minimalistas (substituindo caixas quadradas azuis do navegador).',
        'Gráfico de Previsão Financeira na Visão Geral agora pinta automaticamente em vermelho o trecho da linha (e o ponto ao passar o mouse) quando o saldo previsto fica negativo.',
      ],
    },
    {
      version: 'v1.22.7',
      date: '29/12/2026',
      title: 'Inicial Única e Filtros com Tags Originais na Aba Usuários (Admin)',
      tag: 'Melhoria',
      items: [
        'Avatar da lista de usuários simplificado para exibir apenas a primeira letra do nome.',
        'Barra de filtros de tags restaurada para exibir as próprias tags estilizadas (Pioneiros, Planos, Sócio/a, Suporte, Conta Teste e Founder).',
      ],
    },
    {
      version: 'v1.22.6',
      date: '29/12/2026',
      title: 'Refinamento de Tags/Contagem de Teste (Admin) e Padronização de Nomes das Abas',
      tag: 'Melhoria',
      items: [
        'Na aba Usuários do Admin: limite de no máximo 2 tags por linha na coluna Tags, novo ícone ◈ para Conta Teste, e contas teste aceitas agora não entram na contagem de usuários nem exibem selo # de pioneiro.',
        'Padronização dos nomes das abas para nome único: Fontes de Renda -> Renda, Escala & Folgas -> Escala e Suporte & Reportes -> Suporte.',
      ],
    },
    {
      version: 'v1.22.5',
      date: '29/12/2026',
      title: 'Gráfico Interativo de Previsão Financeira na Visão Geral',
      tag: 'Destaque',
      items: [
        'Gráfico de previsão financeira redesenhado com curva suave (bezier), gradiente de área minimalista e eixo Y com escala de valores.',
        'Interação ao passar o mouse (e toque no celular) com linha guia vertical, ponto destacado com halo e tooltip flutuante mostrando data, saldo previsto e variação do dia.',
      ],
    },
    {
      version: 'v1.22.4',
      date: '29/12/2026',
      title: 'Novo Layout Minimalista da Seção Usuários (Admin)',
      tag: 'Destaque',
      items: [
        'Novo card de resumo no topo da aba Usuários com barra segmentada de distribuição (Vitalício, Pro/Essencial, Trial e Conta Teste), contador de pioneiros e resumo em linha única.',
        'Nova barra superior na tabela com chips de filtro em borda tracejada, pílula elevada de ordenação (#1º, Recentes, Nome), cabeçalhos com ícones minimalistas, avatares circulares com iniciais, badges em pílula translúcida e datas com ícone de calendário.',
      ],
    },
    {
      version: 'v1.22.3',
      date: '29/12/2026',
      title: 'Ícone de Configuração e Menu Alinhado à Esquerda na Aba Usuários (Admin)',
      tag: 'Melhoria',
      items: [
        'Substituído o botão Gerenciar tags por um ícone compacto de configuração (⚙) na aba Usuários, com seções alinhadas à esquerda (Tag de Plano, Tags Administrativas e Conta Teste).',
      ],
    },
    {
      version: 'v1.22.2',
      date: '29/12/2026',
      title: 'Coluna Dedicada de Tags na Aba Usuários (Admin)',
      tag: 'Destaque',
      items: [
        'Na aba Usuários do Portal Admin, a tag dos 100 primeiros (#1º a #100º) permanece ao lado do nome, e todas as demais tags (Plano, Founder, Sócio/a, Suporte e Conta Teste) foram organizadas em uma coluna exclusiva chamada Tags com alinhamento uniforme.',
      ],
    },
    {
      version: 'v1.22.1',
      date: '29/12/2026',
      title: 'Correção do Contador de Notificação no Suporte (Chamados Finalizados)',
      tag: 'Destaque',
      items: [
        'Chamados já finalizados não disparam mais o badge numérico de notificação não lida na aba Suporte & Reportes ao abrir o site.',
      ],
    },
    {
      version: 'v1.22.0',
      date: '29/12/2026',
      title: 'Contas Teste com Aceite do Usuário',
      tag: 'Destaque',
      items: [
        'Nova opção 🧪 Marcar como conta teste no menu Gerenciar tags da aba Usuários no Portal Admin (envia solicitação com status aguardando aceite).',
        'Banner de confirmação no portal do usuário para Aceitar conta teste ou Recusar; apenas após o aceite a conta se torna oficialmente Conta Teste e é excluída das métricas do Painel Executivo.',
      ],
    },
    {
      version: 'v1.21.2',
      date: '29/12/2026',
      title: 'Correção de Carregamento da Visão Geral (getMetrics)',
      tag: 'Destaque',
      items: [
        'Corrigido ReferenceError (computeMetrics -> getMetrics) na Previsão Financeira Inteligente que impedia o carregamento inicial da aba Visão Geral.',
      ],
    },
    {
      version: 'v1.21.1',
      date: '29/12/2026',
      title: 'Correção na Visão Geral e Renomeação da Aba Contas',
      tag: 'Destaque',
      items: [
        'Corrigido erro ao abrir a aba Visão Geral (formato YYYY-MM no motor de projeção de caixa de 7 a 90 dias).',
        'Seção Contas & Reservas renomeada para Contas no menu lateral e navegação mobile.',
        'Adicionado ao Roadmap (interno e no Finora): Hub Multi-Módulos Finora (seletor de ícones abaixo da marca Finora para alternar entre o Controle Financeiro e novos módulos de gestão).',
      ],
    },
    {
      version: 'v1.21.0',
      date: '28/12/2026',
      title: 'Previsão Financeira Inteligente (7 a 90 dias) e Logos Automáticas de Serviços',
      tag: 'Destaque',
      items: [
        'Novo card Previsão Financeira Inteligente na Visão Geral com gráfico de linhas minimalista (7d, 15d, 30d, 60d e 90d), saldo previsto na data final, menor saldo no período e aviso claro de que receitas previstas são estimativas.',
        'Reconhecimento automático de logos para 40+ serviços e lojas (Apple One, Apple Music, Netflix, Spotify, Max/HBO, Prime Video, Crunchyroll, Disney+, YouTube, Amazon, Mercado Livre, Shopee, Magalu, Casas Bahia, iFood, Uber, 99, operadoras, cloud e afins) nos lançamentos e faturas.',
        'Roadmap atualizado (interno e no Finora) com a pretensão futura de App Nativo (inicialmente iOS e depois Android).',
      ],
    },
    {
      version: 'v1.20.2',
      date: '28/12/2026',
      title: 'Filtros por Status no Roadmap (Portal Admin)',
      tag: 'Destaque',
      items: [
        'Adicionadas abas de filtro por status no Roadmap do Portal Admin (Todos, Em votação, Planejado, Em desenvolvimento e Concluído).',
      ],
    },
    {
      version: 'v1.20.1',
      date: '28/12/2026',
      title: 'Card Assistente Nora Mais Compacto e Minimalista',
      tag: 'Destaque',
      items: [
        'Reduzida a largura, espaçamento e texto do card Assistente Nora no menu lateral do portal para um visual mais compacto e minimalista.',
      ],
    },
    {
      version: 'v1.20.0',
      date: '28/12/2026',
      title: 'Roadmap Interativo com Votação (▲ / ▼) no Admin e para Usuários',
      tag: 'Destaque',
      items: [
        'Nova aba Roadmap no Portal Admin com criação de itens, gestão de status (Em votação, Planejado, Em desenvolvimento, Concluído) e botão 🚀 Lançar no Roadmap direto dentro dos chamados de Suporte.',
        'Nova aba Roadmap visível para todos os usuários do Finora com votação em tempo real (setas ▲ para priorizar e ▼ para menor prioridade), ranqueando automaticamente as próximas atualizações.',
        'Roadmap interno revisado com itens concluídos marcados e adição da prioridade de Otimização da Configuração do Open Finance.',
      ],
    },
    {
      version: 'v1.19.0',
      date: '28/12/2026',
      title: 'Painel Executivo 2.0 (Crescimento, Retenção, Top 3 XP, SLA e Funil)',
      tag: 'Destaque',
      items: [
        'Gráfico de Crescimento de Usuários por mês com ritmo semanal e vagas restantes dos 100 Pioneiros.',
        'Bloco de Usuários Ativos (Engajamento) medindo retenção real nos últimos 7 e 30 dias.',
        'Card Top 3 Contribuidores integrado ao Ranking XP de Suporte.',
        'Indicadores de Eficiência: Taxa de implementação de sugestões/bugs e Tempo Médio de Primeira Resposta do suporte.',
        'Funil de Conversão (Cadastrados -> Trial -> Assinantes Pagos) + prévia de MRR, ARR, Ticket médio e Churn na seção financeira.',
      ],
    },
    {
      version: 'v1.18.1',
      date: '28/12/2026',
      title: 'Correção do Menu Gerenciar Tags Após Alterar Funções (Admin)',
      tag: 'Destaque',
      items: [
        'Corrigido o travamento do botão Gerenciar tags na aba Usuários após marcar ou desmarcar as funções Sócio(a) e Suporte, reinicializando os dropdowns automaticamente sem precisar recarregar a página.',
      ],
    },
    {
      version: 'v1.18.0',
      date: '28/12/2026',
      title: 'Nova Aba Usuários no Admin e Sistema de Ranking XP no Suporte',
      tag: 'Destaque',
      items: [
        'Nova aba exclusiva Usuários no Portal Admin (com Perfis cadastrados, filtros de tags e gestão de planos/funções) e renomeação da aba para Licenças e Assinaturas.',
        'Botão Marcar implementado dentro dos chamados de Suporte para sinalizar sugestões implementadas e bugs corrigidos.',
        'Novo botão 🏆 Ranking no Suporte com drawer de Ranking de Contribuidores por XP (Sugestão implementada +100 XP, Bug corrigido +80 XP, Feedback implementado +50 XP, além de pontuação por abertura e avaliação).',
      ],
    },
    {
      version: 'v1.17.9',
      date: '28/12/2026',
      title: 'Alinhamento Lateral do Status ao Lado de Responder Chamado (Admin)',
      tag: 'Destaque',
      items: [
        'Corrigida a largura do seletor de status (#adm-tkt-reply-status) para ficar exatamente ao lado do botão Responder chamado na mesma linha.',
      ],
    },
    {
      version: 'v1.17.8',
      date: '27/12/2026',
      title: 'Controle de Versões Liberado para Sócios e Suporte',
      tag: 'Destaque',
      items: [
        'A aba Controle de Versões no Portal Admin agora também fica acessível para usuários com tag administrativa Sócio(a) e Suporte.',
      ],
    },
    {
      version: 'v1.17.7',
      date: '27/12/2026',
      title: 'Parcelas Minimizadas por Padrão em Dívidas',
      tag: 'Destaque',
      items: [
        'Na aba Dívidas (Empréstimos CLT), a grade de parcelas agora inicia minimizada por padrão para economizar espaço, com botão Mostrar/Ocultar parcelas para expandir apenas quando necessário.',
      ],
    },
    {
      version: 'v1.17.6',
      date: '27/12/2026',
      title: 'Retorno do Estilo Anterior da Tag Pioneiro e Alinhamento do Menu do Perfil',
      tag: 'Destaque',
      items: [
        'Restaurado o visual anterior da tag de Pioneiro(a) (removido o dourado metálico).',
        'Alinhadas todas as tags do menu suspenso do perfil (#1º, Vitalício, ★ Sócio, 🛡 Suporte) em linha reta com altura uniforme (22px) e espaçamento consistente.',
      ],
    },
    {
      version: 'v1.17.5',
      date: '27/12/2026',
      title: 'Selo Pioneiro Dourado Exclusivo (#1º ao #5º)',
      tag: 'Destaque',
      items: [
        'As tags de Pioneiro(a) do #1º ao #5º usuário agora exibem acabamento dourado metálico exclusivo no menu do perfil, em Meu Perfil e no Portal Admin, diferenciando-se dos pioneiros #6º ao #100º.',
      ],
    },
    {
      version: 'v1.17.4',
      date: '27/12/2026',
      title: 'Tag Founder no Portal Admin',
      tag: 'Destaque',
      items: [
        'Renomeada a tag Principal para Founder em Perfis cadastrados, no filtro de tags e na lista de Licenças cadastradas.',
      ],
    },
    {
      version: 'v1.17.3',
      date: '27/12/2026',
      title: 'Seção de Receita & Assinaturas (Fase de Testes) no Painel Executivo',
      tag: 'Destaque',
      items: [
        'Adicionada a seção Receita & Assinaturas do Finora ao Painel Executivo com prévia dos KPIs financeiros (MRR, Receita acumulada, Assinaturas pagas e Ticket médio) e aviso informando que o painel será liberado quando o módulo de planos e assinaturas entrar no ar.',
      ],
    },
    {
      version: 'v1.17.2',
      date: '27/12/2026',
      title: 'Correção ao Abrir Chamado no Portal Admin',
      tag: 'Destaque',
      items: [
        'Corrigido erro de referência (activeNormStatus) que impedia abrir o chat do chamado ao clicar nele no Portal Admin.',
      ],
    },
    {
      version: 'v1.17.1',
      date: '27/12/2026',
      title: 'Alinhamento das Tags em Perfis Cadastrados (Admin)',
      tag: 'Destaque',
      items: [
        'Organizado o layout das tags em Perfis cadastrados em duas linhas alinhadas (Nome + Pioneiro acima; Principal, Sócio(a) e Suporte alinhados à esquerda logo abaixo).',
      ],
    },
    {
      version: 'v1.17.0',
      date: '27/12/2026',
      title: 'Tags Administrativas (Sócio/a e Suporte) e Painel Executivo Finora',
      tag: 'Destaque',
      items: [
        'Separação entre Tags de Plano (Vitalício, Pro + Nora, Essencial, Trial) e Tags Administrativas múltiplas por usuário (★ Sócio(a) e 🛡 Suporte) em Perfis cadastrados.',
        'Novo Painel Executivo no Portal Admin com estatísticas consolidadas de usuários, ocupação dos 100 Pioneiros, distribuição por plano, equipe e qualidade do suporte (Nota do Suporte e Nota do Finora).',
        'Controle de acesso por função: usuários com tag Sócio(a) acessam o Painel Executivo e usuários com tag Suporte acessam o atendimento de chamados pelo mesmo botão no topo do Finora.',
      ],
    },
    {
      version: 'v1.16.2',
      date: '27/12/2026',
      title: 'Atalho Shift+Espaço no Chat e Notificação Clicável do Suporte',
      tag: 'Destaque',
      items: [
        'Novo atalho Shift+Espaço no chat de Suporte (usuário e Portal Admin) para focar imediatamente na caixa de digitação.',
        'Badge numérico de mensagens não lidas no menu Suporte & Reportes do usuário e notificação clicável na tela que redireciona direto para o chamado.',
      ],
    },
    {
      version: 'v1.16.1',
      date: '27/12/2026',
      title: 'Renomeação de CSAT e NPS para Nota do Suporte e Nota do Finora',
      tag: 'Destaque',
      items: [
        'Substituídas as siglas CSAT e NPS por Nota do Suporte (1 a 5) e Nota do Finora (0 a 10) nos badges de avaliação, no painel de Métricas do Portal Admin e nos avisos do portal do usuário.',
      ],
    },
    {
      version: 'v1.16.0',
      date: '27/12/2026',
      title: 'Controle de Rechamados por Versão, Pesquisa por Versão e Status na Resposta (Admin)',
      tag: 'Destaque',
      items: [
        'Controle de rechamados (versões do protocolo): ao reabrir um chamado finalizado, o mesmo protocolo avança de versão (v2, v3...) com selo Reaberto e registro na linha do tempo.',
        'Pesquisa de satisfação por versão: cada nova finalização gera uma nova pesquisa de satisfação independente, preservando o histórico de avaliações das versões anteriores no Admin.',
        'Seletor de status ao lado do botão Responder chamado no Portal Admin para definir o próximo status diretamente no envio da resposta.',
      ],
    },
    {
      version: 'v1.15.9',
      date: '27/12/2026',
      title: 'Opção de Reabrir Chamado pelo Usuário',
      tag: 'Destaque',
      items: [
        'Chamados finalizados agora exibem o botão Reabrir chamado no portal do usuário, retornando o status para Aberto, registrando na linha do tempo e liberando o chat novamente.',
      ],
    },
    {
      version: 'v1.15.8',
      date: '27/12/2026',
      title: 'Envio de Mensagens com Enter no Chat de Suporte',
      tag: 'Destaque',
      items: [
        'No chat de Suporte (portal do usuário e Portal Admin), pressionar Enter envia a mensagem imediatamente, enquanto Shift+Enter ou Ctrl+Enter quebram a linha.',
      ],
    },
    {
      version: 'v1.15.7',
      date: '27/12/2026',
      title: 'Limpeza dos Botões de Acesso na Tela Inicial',
      tag: 'Destaque',
      items: [
        'Removidos os botões Acessar minha conta e Criar conta do card principal da tela inicial do site, mantendo o acesso concentrado exclusivamente na barra superior.',
      ],
    },
    {
      version: 'v1.15.6',
      date: '27/12/2026',
      title: 'Correção do Botão Ativar/Desativar Efeito de Carregamento',
      tag: 'Destaque',
      items: [
        'Corrigido erro ao alternar entre Ativado e Desativado na opção Efeito de carregamento nos botões em Configurações.',
      ],
    },
    {
      version: 'v1.15.5',
      date: '27/12/2026',
      title: 'Efeito de Carregamento nos Botões (Bottom Sweep + Progresso)',
      tag: 'Destaque',
      items: [
        'Novo efeito CSS puro (.btn-loading) com barra de progresso indeterminada na base e preenchimento suave de fundo aplicado nos botões de Entrar/Criar conta/Google, Consultar Open Finance (todos e por banco), Salvar senha e Atualizar chamados no Portal Admin.',
        'Nova opção em Configurações para ativar ou desativar o efeito de carregamento nos botões, com botão "Testar efeito" para visualizar a animação na hora.',
      ],
    },
    {
      version: 'v1.15.4',
      date: '27/12/2026',
      title: 'Personalização de Tags no Meu Perfil',
      tag: 'Destaque',
      items: [
        'Nova seção Minhas Tags e Exibição em Meu Perfil para visualizar todas as tags do usuário (Pioneiro(a) e Licença) e escolher individualmente onde cada uma aparece (Menu do perfil e/ou Tela Meu Perfil).',
        'Botões rápidos Ocultar todas (deixar sem nenhuma tag) e Mostrar todas, com atualização imediata e sincronização automática na nuvem.',
      ],
    },
    {
      version: 'v1.15.3',
      date: '27/12/2026',
      title: 'Refinamento do Filtro de Tags em Perfis Cadastrados (Admin)',
      tag: 'Destaque',
      items: [
        'Filtro de tags movido para acima da lista de Perfis cadastrados, exibindo apenas as tags puras (sem números ao lado).',
        'Ao filtrar por uma tag, o total de perfis encontrados passa a ser exibido discretamente abaixo da lista.',
      ],
    },
    {
      version: 'v1.15.2',
      date: '27/12/2026',
      title: 'Ajuste Dinâmico da Largura do Menu do Perfil',
      tag: 'Destaque',
      items: [
        'Menu suspenso do perfil ajustado com largura dinâmica (width: max-content) para se adaptar automaticamente ao tamanho do nome e de todas as tags (ex.: #2º + Pro + Nora) sem cortar o nome do usuário.',
      ],
    },
    {
      version: 'v1.15.1',
      date: '27/12/2026',
      title: 'Filtro por Tags Reais em Perfis Cadastrados no Portal Admin',
      tag: 'Destaque',
      items: [
        'Adicionada barra de tags clicáveis na base da seção Perfis cadastrados no Portal Admin usando as próprias tags visuais do Finora (#1º a #100º, Vitalício, Pro + Nora, Essencial, Trial e Principal) com contador.',
        'Ao clicar em qualquer tag, a lista filtra instantaneamente para exibir apenas os usuários que possuem aquela tag (clicar novamente ou em Mostrar todos limpa o filtro).',
      ],
    },
    {
      version: 'v1.15.0',
      date: '27/12/2026',
      title: 'Integração Brevo: Notificação por E-mail ao Abrir Chamado',
      tag: 'Destaque',
      items: [
        'Integração com a API v3 do Brevo no backend (/api/notify/ticket) usando BREVO_API_KEY segura via variável de ambiente no Cloud Run.',
        'Disparo automático de e-mail para contato@regiss.me sempre que um novo chamado de suporte for aberto, com protocolo, categoria, usuário, assunto, mensagem e link direto para o Portal Admin.',
      ],
    },
    {
      version: 'v1.14.2',
      date: '27/12/2026',
      title: 'Edição Inline de Categorias no Próprio Finora',
      tag: 'Destaque',
      items: [
        'Substituído o prompt nativo do navegador por edição inline diretamente dentro do modal de Categorias no Finora (com campo editável, Salvar e Cancelar).',
      ],
    },
    {
      version: 'v1.14.1',
      date: '27/12/2026',
      title: 'Correção na Abertura do Modal de Categorias em Configurações',
      tag: 'Destaque',
      items: [
        'Corrigida a chamada interna do botão Gerenciar categorias (showModal) para abrir o modal de gestão de categorias de Entrada e Saída imediatamente.',
      ],
    },
    {
      version: 'v1.14.0',
      date: '27/12/2026',
      title: 'Gestão de Categorias (Entradas e Saídas) e Seletor Inteligente nos Lançamentos',
      tag: 'Destaque',
      items: [
        'Nova seção Categorias dentro de Configurações para visualizar, criar, editar e remover categorias padrão de Saída e Entrada, sincronizadas na nuvem (Firestore).',
        'Campo Categoria nos lançamentos atualizado para seletor inteligente com busca em tempo real conforme o tipo (Entrada ou Saída).',
        'Ao digitar uma categoria que ainda não existe, o sistema sugere imediatamente "+ Criar categoria" e já salva na sua lista padrão.',
      ],
    },
    {
      version: 'v1.13.0',
      date: '27/12/2026',
      title: 'Botão Liquid Glass Arrastável (Recorrente + Pago/Agendado) e Correção do Card Hoje',
      tag: 'Destaque',
      items: [
        'Novo botão Liquid Glass no estilo Finora (clicável e arrastável entre Não e Sim) no modal de Novo Lançamento para escolher se é recorrente.',
        'Quando não for recorrente (tanto Entrada quanto Saída), oculta data e parcelas e exibe o botão Já pago / Já recebido vs Agendado (abrindo data agendada apenas se marcar Agendado).',
        'Quando marcar Recorrente = Sim, exibe data da 1ª parcela, quantidade de parcelas e o detalhamento editável (1/N).',
        'Corrigido o card Hoje na Visão Geral para exibir tanto os pagamentos/recebimentos previstos ou agendados para hoje quanto os lançamentos já realizados no dia.',
      ],
    },
    {
      version: 'v1.12.0',
      date: '27/12/2026',
      title: 'Edição de Transferências e Sugestões de Padronização de Nomes nos Lançamentos',
      tag: 'Destaque',
      items: [
        'Botão Editar habilitado em todos os lançamentos já realizados (inclusive transferências entre contas), preservando a integridade dos saldos.',
        'Botão Sugestões ao lado do campo Descrição (ao criar ou editar lançamentos) com modelos prontos de padronização: Transferência (Nome - Banco A) > Nome (Banco B), Transferência Nome : Fulano, Pix recebido, Pagamento, Fatura e Resgate de Caixinha.',
        'Reconhecimento automático de nomes vindos do Open Finance (ex.: após "|") para preencher a sugestão automaticamente.',
      ],
    },
    {
      version: 'v1.11.4',
      date: '27/12/2026',
      title: 'Texto Simplificado na Pesquisa de Satisfação do Usuário',
      tag: 'Destaque',
      items: [
        'Removidos os termos técnicos CSAT e NPS da interface de avaliação do usuário, mantendo a linguagem direta e amigável (Pesquisa sobre o atendimento de 1 a 5 e Pesquisa sobre o Finora de 0 a 10).',
      ],
    },
    {
      version: 'v1.11.3',
      date: '27/12/2026',
      title: 'Correção na Abertura Inicial do Suporte (Sempre na Lista de Abertos)',
      tag: 'Destaque',
      items: [
        'Corrigido o listener em tempo real (Firestore onSnapshot) no portal do usuário e no Portal Admin para nunca abrir um chat automaticamente ao recarregar a página ou entrar no Suporte.',
        'Tanto o portal do usuário quanto o Portal Admin agora sempre iniciam na lista de chamados em Aberto.',
      ],
    },
    {
      version: 'v1.11.2',
      date: '27/12/2026',
      title: 'Persistência de Aba no Portal Admin',
      tag: 'Destaque',
      items: [
        'O Portal Admin agora salva a última aba acessada (Gestão de Licenças, Suporte ou Controle de Versões) e permanece nela ao recarregar a página.',
        'Chamados marcados como Teste também são desconsiderados do contador de chamados abertos no menu lateral do Admin.',
      ],
    },
    {
      version: 'v1.11.1',
      date: '27/12/2026',
      title: 'Tag de Chamado de Teste no Admin (Excluído das KPIs Padrão)',
      tag: 'Destaque',
      items: [
        'Botão Marcar como teste disponível em qualquer chamado no Portal Admin (inclusive em chamados já finalizados).',
        'Chamados marcados como Teste recebem badge identificador e são automaticamente desconsiderados das KPIs padrão (Total, Taxa de resolução, CSAT, NPS e Ranking por categoria), com aviso discreto no painel de Métricas.',
      ],
    },
    {
      version: 'v1.11.0',
      date: '27/12/2026',
      title: 'Pesquisa de Satisfação (CSAT Atendimento + NPS Finora) ao Finalizar Chamado',
      tag: 'Destaque',
      items: [
        'Ao finalizar um chamado, o usuário recebe duas pesquisas explícitas: 1) CSAT do atendimento (1 a 5) e 2) NPS do Finora (0 a 10: recomendação para um amigo ou amiga), com comentário opcional.',
        'Botão de Métricas mantido exclusivamente no Portal Admin, agora exibindo também as médias de CSAT e NPS e a avaliação individual dentro de cada chamado finalizado.',
        'No portal do usuário, as abas de status permanecem fixas acima da área do chat; o chat só abre ao clicar em um chamado e ocupa o espaço logo abaixo das abas.',
      ],
    },
    {
      version: 'v1.10.1',
      date: '27/12/2026',
      title: 'Refinamento do Suporte: Navegação Lista -> Chat, Métricas na Lateral Direita e Filtro Aberto Padrão',
      tag: 'Destaque',
      items: [
        'Popup de Métricas reposicionado como painel fixo na lateral direita da tela (sem precisar rolar a página).',
        'Navegação focada Lista -> Chat: ao abrir o Suporte exibe apenas a bandeja de chamados; ao clicar em um chamado, abre o chat em tela cheia com botão Voltar aos chamados.',
        'Aba de Suporte (no Finora e no Admin) agora inicia sempre filtrada em Aberto (com Tudo mantido por último).',
        'No Portal Admin, o status Aguardando você é exibido como Aguardando usuário para maior clareza no atendimento.',
      ],
    },
    {
      version: 'v1.10.0',
      date: '27/12/2026',
      title: 'Novo Suporte estilo Task Log Finora, Popup de Métricas e Anexos',
      tag: 'Destaque',
      items: [
        'Novo visual do Suporte (no Finora e no Portal Admin) inspirado em bandeja de tarefas minimalista, com cabeçalho expansível/recolhível, anel de status, prévia da última atividade (↳) e pílula de Chat com contador.',
        'Filtros reorganizados com a opção Tudo por último (Aberto, Com a equipe, Aguardando você, Finalizado, Tudo).',
        'Botão Métricas que abre um popup com KPIs de chamados, taxa de resolução com barra de progresso e ranking por categoria (Bugs, Sugestões, Feedbacks e Dúvidas).',
        'Espaço ampliado para responder chamados com suporte a anexar imagens (com compressão automática e visualização inline) e arquivos.',
      ],
    },
    {
      version: 'v1.9.0',
      date: '26/12/2026',
      title: 'Controle de Versões, Pronome no Perfil, Saldos Verticais e Logos SVG',
      tag: 'Destaque',
      items: [
        'Novo Controle de Versões exclusivo no Portal Admin com histórico completo de todas as entregas.',
        'Campo de Pronome (ele/dele ou ela/dela) em Meu Perfil para adaptar automaticamente tags como Pioneiro / Pioneira.',
        'Saldos das contas principais integrados ao card Saldo p/ pagamentos em coluna vertical expansível com paginação adaptativa.',
        'Revisão das logos dos bancos com ícones SVG para Santander e Bradesco e aliases de reconhecimento.',
        'Ajuste da tela de acesso restrito do Portal Admin (removido botão de login Google) e alinhamento do topo no grid de 1320px.',
      ],
    },
    {
      version: 'v1.8.0',
      date: '26/12/2026',
      title: 'Tag Pioneiro(a) #1º a #100º, Calendário de Período e Fluxo de Chamados',
      tag: 'Destaque',
      items: [
        'Selo exclusivo para os primeiros 100 usuários (#1º a #100º) com contador atômico no Firestore, exibido no menu do perfil, em Meu Perfil e no Portal Admin.',
        'Seletor unificado de Período no Open Finance com calendário de intervalo (1º clique início, 2º clique fim) e atalhos verticais (Hoje, Ontem, Essa semana, Semana passada, Mês atual, Mês passado, Este ano).',
        'Visão Geral focada apenas em contas principais, ocultando valores de caixinhas e subcontas.',
        'Nova linha do tempo de chamados em 4 etapas: Aberto -> Com a equipe -> Aguardando você -> Finalizado.',
        'Opções de auto-consulta e atualização Pluggy organizadas dentro do painel Configurar Open Finance, com tratamento da restrição do MeuPluggy.',
      ],
    },
    {
      version: 'v1.7.0',
      date: '26/12/2026',
      title: 'Open Finance Avançado, Vínculo de Cartões e Persistência de Tela',
      tag: 'Open Finance',
      items: [
        'Separação entre Importar Extrato (OFX/CSV/PDF) e Open Finance, com cards individuais por banco mostrando data da última transação e botão de consulta por banco.',
        'Vínculo de cartões de crédito a bancos específicos do Finora (ou cartão avulso) e engrenagem por banco para vincular conta corrente e cartão do extrato.',
        'Filtro Conta vs Cartão, seleção múltipla para importar ou ignorar em lote, modal de Transferência com detecção automática e popup Lançar (manual ou conciliar existente).',
        'Persistência da última seção visitada, do cache da consulta Open Finance, das datas selecionadas e ocultação permanente de itens ignorados.',
        'Migração completa para Pluggy GET /v2/transactions com paginação por cursor e filtragem de período no servidor.',
      ],
    },
    {
      version: 'v1.6.0',
      date: '26/12/2026',
      title: 'Suporte & Reportes em Tempo Real e Menu Lateral no Admin',
      tag: 'Suporte',
      items: [
        'Nova aba Suporte & Reportes para abrir chamados de bugs, sugestões e feedbacks com protocolo (FIN-YYYY-XXXX), linha do tempo e chat salvo.',
        'Sincronização em tempo real via Firestore (onSnapshot) entre usuário e Portal Admin, com notificação automática quando houver atualização em outra aba.',
        'Menu lateral no Portal Admin separando Gestão de Licenças e Assinaturas e Suporte com contador de chamados abertos.',
      ],
    },
    {
      version: 'v1.5.0',
      date: '25/12/2026',
      title: 'Parcelamento Editável (1/N), Visão Por Dia, Calendário Finora e Mobile',
      tag: 'Experiência',
      items: [
        'Detalhamento editável de parcelas com prefixo (1/N) em lançamentos e compras no cartão, permitindo ajustar valor e data de cada parcela antes de confirmar.',
        'Modo Por dia em tela cheia nos Lançamentos com previsão de saldo diário e escolha da origem de pagamento (conta corrente ou caixinha).',
        'Calendário minimalista no estilo Finora aplicado globalmente em todos os campos de data do sistema.',
        'Navegação mobile com barra inferior de 4 seções (ícones com legenda na aba ativa) e sub-abas no topo.',
        'Suporte a até 5 bancos na Pluggy e badges duplos de conciliação (Open Finance + Extrato OFX/CSV/PDF).',
      ],
    },
    {
      version: 'v1.4.0',
      date: '25/12/2026',
      title: 'Consignado CLT com Linha do Tempo e Dívidas Externas',
      tag: 'Dívidas',
      items: [
        'Linha do tempo interativa de parcelas para empréstimos consignados CLT com cálculo automático de Total, Pago e Restante.',
        'Reconhecimento automático da parcela do consignado ao enviar o holerite em PDF, com prévia de confirmação antes da baixa.',
        'Painel de totais pendentes em Dívidas, filtros por status/categoria, status Em dia e geração de transferência prevista entre contas para dívidas externas.',
      ],
    },
    {
      version: 'v1.3.0',
      date: '25/12/2026',
      title: 'Conciliação Bancária, Holerite em PDF e Modo Privacidade',
      tag: 'Conciliação',
      items: [
        'Nova aba Conciliação com importação de extratos OFX/CSV/PDF, painel lateral de passo a passo e integração pessoal com Open Finance (Pluggy Passport) salva na nuvem.',
        'Upload de holerite em PDF (PDF.js) com interpretação automática, ajuste de previsão salarial e tela de Detalhamento mensal por trabalho.',
        'Ícone de olhinho no topo para ocultar/exibir todos os valores monetários com privacidade.',
        'Limites de cartão descontando todas as faturas atuais e futuras em aberto (permitindo limite negativo) e liberando ao pagar a fatura.',
      ],
    },
    {
      version: 'v1.2.0',
      date: '24/12/2026',
      title: 'Faturas de Cartão, Subcontas com Rendimento e Regras de Pagamento',
      tag: 'Carteira',
      items: [
        'Faturas mensais dedicadas por cartão de crédito com roteamento automático pelo dia de fechamento e navegação entre meses.',
        'Subcontas (Caixinha, Porquinho, Cofrinho, CDB) com separação entre valor aplicado e juros, botão Resgatar para a conta original, modo minimizado e vínculo com limite garantido.',
        'Antecipação automática para dia útil anterior em contas fixas, cadeia de pagamento (resgate -> transferência -> saque em espécie) e cadastro do banco InfinitePay.',
        'Card de Hoje na Visão Geral ordenado por horário de expediente e data exata de início das previsões automáticas.',
      ],
    },
    {
      version: 'v1.1.0',
      date: '24/12/2026',
      title: 'Nuvem Firebase, Login Híbrido e Portal Admin Confidencial',
      tag: 'Plataforma',
      items: [
        'Migração completa de autenticação e persistência para Firebase Auth (Google + E-mail/Senha) e Firestore na nuvem.',
        'Portal Admin confidencial exclusivo para gestão de perfis, licenças vitalícias e planos, com proteção contra exclusão da conta principal.',
        'Bolhas proporcionais interativas na Visão Geral, máscara de telefone (85) 9 9999-9999 e posição configurável de notificações.',
      ],
    },
    {
      version: 'v0.1.0',
      date: '23/12/2026',
      title: 'Lançamento Inicial do Finora',
      tag: 'Início',
      items: [
        'Estrutura inicial do Finora com design minimalista, menu lateral por seções, tema claro/escuro e máscara monetária em R$.',
        'Cadastro de Fontes de Renda (CLT com adiantamento, INSS, DSR e faltas), Escala de Trabalho (fixa e alternada), Contas, Cartões, Dívidas e Lançamentos interligados.',
      ],
    },
  ];

  window.FinoraChangelog = {
    currentVersion: RELEASES[0].version,
    releases: RELEASES,
  };
})();
