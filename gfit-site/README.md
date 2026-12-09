# GFIT Trainer – landing page

Site estático (HTML + CSS + JS, sem build) feito a partir do documento "Mapa do site e prompt de reconstrução".
Basta publicar o conteúdo desta pasta na raiz de `site.gfitrainer.com.br`.

## Antes de publicar

1. **Imagens** – copie para `img/`, em WebP, com estes nomes:
   `logo.webp`, `tribal-pattern.webp`, `app-treinos.webp` (tela de montagem de treino, retrato ~390×844),
   `personal-woman.webp`, `treino-personal-aluna.webp`, `aluno-man.webp`, `segurandocelular.webp`,
   `gfit-gamesoul.webp`. Enquanto faltarem, o espaço aparece como um bloco escuro e o logo vira texto.
   `og-image.jpg` (1200×630) já está pronto.
2. **Configuração** – no topo de `main.js`, bloco `CONFIG`:
   - `webPanel`: URL do painel web do personal (cadastro no computador). Vazio = WhatsApp.
   - `checkout`: URL da assinatura do PRO (recebe `?plano=anual` etc.). Vazio = WhatsApp com o plano escolhido.
   - `trainerAndroid`: confirmar se o link está certo.
   - `ga4Id` e `metaPixelId`: os scripts só carregam se preenchidos. Eventos: `comecar_gratis`, `assinar`,
     `assinar_plano`, `baixar_app`, `whatsapp`.
   - `rating` e `stats`: só preencha com números reais; vazios, a nota e a faixa de números não aparecem.
3. **Política de Privacidade** – o link aponta para `/politica-de-privacidade`; publique essa página junto.

## Comportamento por sistema

- iPhone: "Começar grátis" abre o app do personal na App Store; selo da App Store em destaque.
- Android: o mesmo com o Google Play.
- Computador: "Começar grátis" vai para o painel web (ou WhatsApp); os dois selos aparecem.
