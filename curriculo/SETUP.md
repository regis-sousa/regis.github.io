# Currículo Studio — Guia de Configuração (`regiss.me/curriculo`)

Sistema privado para adaptar seu currículo às palavras-chave (ATS) de cada vaga usando **Google Gemini** + **Google Drive (Currículo Master)**, com preview fiel ao seu template LaTeX e download direto em PDF vetorial.

---

## Passo 1 — Criar a chave gratuita da Gemini API
1. Acesse [aistudio.google.com/apikey](https://aistudio.google.com/apikey) com sua conta Google.
2. Clique em **Create API Key** e copie a chave (`AIzaSy...`).

---

## Passo 2 — Implantar o Backend no Google Apps Script
1. Acesse [script.google.com](https://script.google.com) → **Novo projeto** (ex.: `Curriculo IA Backend`).
2. Apague o conteúdo padrão de `Code.gs` e cole todo o conteúdo de `curriculo/curriculo_apps_script.gs`.
3. Salve (`Ctrl + S`).
4. Na barra superior, selecione a função **`setupCurriculoInicial`** e clique em **Executar** (autorize as permissões do Google Drive, Docs, Sheets e serviços externos).
   - Isso cria automaticamente no seu Google Drive:
     - Pasta **`Regis - Curriculo IA`**
     - Subpasta **`Versoes Geradas`**
     - Google Doc **`Curriculo Master - Base Completa`** (já preenchido com todos os dados do seu `main.tex` atual — você pode ir enriquecendo esse Doc sempre que tiver novos projetos, métricas ou cursos!)
     - Planilha **`Curriculo IA - Historico`**
5. Clique em **Implantar → Nova implantação**:
   - **Tipo**: App da Web
   - **Executar como**: Eu
   - **Quem pode acessar**: Qualquer pessoa
6. Copie a URL gerada terminada em `/exec`.

---

## Passo 3 — Conectar ao `regiss.me/curriculo`
1. Abra `curriculo/app.js` e cole sua URL `/exec` na constante `DEFAULT_API_URL` (linha 6):
   ```js
   const DEFAULT_API_URL = 'https://script.google.com/macros/s/SUA_ID_AQUI/exec';
   ```
   *(Opcional: você também pode colar a URL direto na tela de login em "Configurar URL do Backend" para testar antes de commitar).*
2. Faça `git push` para publicar no GitHub Pages.
3. Acesse `https://regiss.me/curriculo` e faça login com as credenciais iniciais:
   - **Usuário**: `regis`
   - **Senha**: `regis1234`
4. Clique em **Configurações** no topo do painel para:
   - Colar sua **Chave da Gemini API** (fica salva somente no Apps Script, fora do GitHub);
   - **Trocar sua senha padrão** (e usuário, se quiser).

---

## Sobre a privacidade do `curriculo.pdf`
- O arquivo antigo foi movido de `/curriculo.pdf` para `curriculo/curriculo.pdf` (portanto `regiss.me/curriculo.pdf` deixa de existir na raiz).
- **Importante (GitHub Pages):** qualquer arquivo commitado em um repositório público do GitHub Pages ainda pode ser aberto se alguém souber o caminho exato (`regiss.me/curriculo/curriculo.pdf`).
- Se você quiser **100% de privacidade** (nenhum PDF público no GitHub), basta subir uma cópia do `curriculo.pdf` na pasta `Regis - Curriculo IA` do seu Google Drive e remover `curriculo/curriculo.pdf` do repositório.
