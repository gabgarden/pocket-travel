# 🚀 Guia de Deploy no Coolify (VPS + HTTPS `sslip.io`)

Este projeto já está configurado com **Docker Compose** (Gateway Nginx + API Node/SQLite) pronto para rodar no **Coolify** sem conflito de portas e com **HTTPS automático** (obrigatório para o PWA instalar e funcionar offline no iPhone e Android).

---

## 1. Subir o projeto para o GitHub

Na pasta do projeto (`travel-app`), inicialize o Git (caso ainda não tenha) e envie para um repositório no seu GitHub:

```powershell
git init
git add .
git commit -m "feat: travelspend free v2.0 (offline-first PWA + sync API)"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/travel-app.git
git push -u origin main
```

---

## 2. Configurar no Coolify

1. Acesse o painel do seu **Coolify** → **Projects** → selecione (ou crie) um projeto e clique em **+ New Resource**.
2. Escolha **Private Repository (with GitHub App)** ou **Public Repository** e selecione o repositório `travel-app` (branch `main`).
3. Em **Build Pack**, selecione **Docker Compose**.
4. Em **Docker Compose Location**, mantenha `/docker-compose.yml`.
5. **Configurar o Domínio (`sslip.io` com HTTPS):**
   - Na aba **General** do serviço **`web`**, clique em **Generate Domain** (ou digite algo como `https://viagem.SEU_IP_DA_VPS.sslip.io`).
   - Certifique-se de que a porta informada para o serviço `web` no Coolify seja **`8080`** (ex.: `https://viagem.123.45.67.89.sslip.io:8080` na sintaxe de domínio do Coolify, onde `:8080` indica a porta interna do container para o Traefik/Caddy).
   - O serviço **`api`** não precisa de domínio público — o Nginx do serviço `web` encaminha `/api/*` internamente para `http://api:3000`.
6. **Configurar Variável de Ambiente:**
   - Na aba **Environment Variables** no Coolify, adicione:
     - `APP_SECRET` = uma senha/string longa e aleatória (ex.: gere 32+ caracteres aleatórios).
7. Clique em **Deploy**.

---

## 3. Como você e seus amigos instalam no celular

### iPhone (iOS — Safari)
1. Abra o link `https://...sslip.io` no **Safari**.
2. Toque em **Compartilhar** (quadrado com seta para cima) → **Adicionar à Tela de Início**.
3. Abra pelo ícone da Tela de Início.

### Android (Chrome)
1. Abra o mesmo link `https://...sslip.io` no **Chrome**.
2. Toque no menu (`⋮`) → **Instalar aplicativo** (ou **Adicionar à tela inicial**).

---

## 4. Como testar o fluxo em grupo

1. Você cria a viagem, define seu **PIN de 4 dígitos** e compartilha o **Código de Convite** (ex.: `RIO-4829`) com seus amigos.
2. Cada amigo abre o app no próprio celular, toca em **Entrar com Código**, escolhe ou cria seu **perfil** e define o **PIN de 4 dígitos**.
3. Mesmo em **modo avião**, cada um lança seus gastos normalmente. Ao voltar a internet, o app sincroniza automaticamente os lançamentos de todos e atualiza o orçamento individual e a divisão do grupo.
