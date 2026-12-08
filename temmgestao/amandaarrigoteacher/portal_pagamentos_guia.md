# Guia de Implantação — Portal de Pagamentos (Temm Gestão)

Solução **100% custo zero** usando **GitHub Pages** (front-end) + **Google Sheets + Google Drive + Google Apps Script + MailApp** (back-end).

## Passo a passo (5 minutos)

1. **Crie uma Planilha Google** nova no Google Drive (ex.: `Temm Gestão - Portal de Pagamentos`).
2. Na planilha, clique em **Extensões → Apps Script**.
3. Apague o conteúdo padrão de `Code.gs` e cole todo o código do arquivo `portal_pagamentos_apps_script.gs`.
4. No topo do código, ajuste os 3 campos do primeiro acesso Admin:
   - `INITIAL_ADMIN_EMAIL` — seu e-mail (ex.: `regis@temmgestao.com`)
   - `INITIAL_ADMIN_NAME` — seu nome
   - `INITIAL_ADMIN_PIN` — PIN inicial (troque depois no painel)
5. Salve (`Ctrl+S`), selecione a função **`setupPlanilhaInicial`** no seletor superior e clique em **Executar**.
   - Autorize as permissões solicitadas (Planilhas, Drive e envio de e-mail).
   - O script criará automaticamente todas as 7 abas formatadas (`Solicitacoes`, `Aulas`, `Lotes`, `Historico_Lotes`, `Solicitantes`, `Usuarios_Internos`, `Configuracoes`) e a pasta raiz no Google Drive (`Temm Gestao - Portal de Pagamentos`) com subpastas `Lotes/` (onde cada lote criado ganha sua subpasta), `00_Recebidas_Sem_Lote`, `01_Comprovantes_Pagamento` e `02_Boletos_e_QR_Codes`.
6. Clique em **Implantar → Nova implantação**:
   - Tipo: **App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - Clique em **Implantar** e copie a URL gerada (`/exec`).
7. **Conecte o Portal:**
   - Para fixar a URL para todos os usuários no site publicado (e ocultar completamente qualquer barra de configuração), cole a URL em `const DEFAULT_API_URL = '...'` no arquivo `amandaarrigoteacher/index.html` e faça o push para o GitHub Pages.
   - *(Opcional)* Para testar imediatamente sem editar código, acesse o painel da equipe (`https://regiss.me/temmgestao/amandaarrigoteacher/admin.html`), clique em **⚙ Conectar Apps Script** e cole a URL `/exec`.

## Primeiros ajustes no Painel Admin

1. Acesse o link exclusivo da equipe: **`https://regiss.me/temmgestao/amandaarrigoteacher/admin.html`** e entre com seu e-mail e PIN inicial.
2. Em **⚙️ Configurações**:
   - As 6 categorias já vêm pré-configuradas (`Honorários de Professores`, `Serviços fixos`, `Serviços freelancer`, `Comissões sobre vendas`, `Bônus Comercial`, `Bônus Teachers`) e podem ser editadas a qualquer momento.
   - Informe os **e-mails que devem receber o resumo automático** a cada solicitação enviada.
3. Em **👥 Usuários & Teachers**:
   - Cadastre os demais usuários **Admin Temm Gestão** (ex.: seu chefe) e os funcionários da **Empresa** (ex.: **Coordenadora**).
4. Em **📦 Lotes & Drive**:
   - Clique em **+ Abrir Novo Lote** para criar o lote da próxima quarta-feira (padrão) ou sexta-feira (exceção) — a pasta é criada automaticamente dentro de **`Lotes/`** no Google Drive.

> **Observação:** Sempre que editar `Code.gs` no futuro, lembre-se de publicar uma **Nova versão** em **Implantar → Gerenciar implantações** para que as mudanças entrem no ar.
