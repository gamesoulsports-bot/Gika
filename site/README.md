# Site treinadoragika.com.br

Site institucional da Gika Treinadora, recriado a partir do briefing (6 páginas, mesmos endereços do site atual).
HTML, CSS e JavaScript puros, sem etapa de build: basta enviar o conteúdo desta pasta para a raiz do domínio
(`public_html` na Hostinger).

| Página | Endereço | Arquivo |
| --- | --- | --- |
| Início | `/` | `index.html` |
| Sobre | `/sobre` | `sobre/index.html` |
| Blog | `/blog` | `blog/index.html` (os 4 artigos abrem em janela; link direto: `/blog/#artigo-lca`) |
| Cursos | `/cursos` | `cursos/index.html` |
| Depoimentos | `/depoimentos` | `depoimentos/index.html` |
| Contato | `/contato` | `contato/index.html` |

Cabeçalho, rodapé, botão flutuante de WhatsApp e os dados de contato ficam em `js/main.js` (objeto `CONTATO`).

## Fotos

Fotos tiradas do site antigo (Horizons):

| Arquivo | Onde aparece |
| --- | --- |
| `img/logo.jpg` | Logo no cabeçalho e no rodapé (também `favicon.png` e `apple-touch-icon.png`) |
| `img/gika-hero.jpg` | Topo da página inicial, "Minha missão" (Sobre) e imagem de compartilhamento |
| `img/gika-perfil.jpg` | "Quem é a Gika" (Início e Sobre) |
| `img/blog-kettlebell.jpg` | Artigo: consistência no treino de força |

Os outros 3 artigos do blog usam as mesmas fotos de banco de imagens (Unsplash) do site antigo, carregadas
direto do Unsplash. Para trocar por fotos próprias, salve em `img/` e troque o endereço em `blog/index.html`.
Se uma foto local não existir, aparece um fundo escuro com a legenda no lugar.

## Ver localmente

```bash
cd site && python3 -m http.server 8080
```

Abrir http://localhost:8080.
