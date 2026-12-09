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

Coloque as fotos em `img/` com estes nomes. Enquanto uma foto não existe, aparece um fundo escuro com a legenda.

| Arquivo | Onde aparece | Formato sugerido |
| --- | --- | --- |
| `gika-hero.jpg` | Topo da página inicial (e imagem de compartilhamento) | vertical 4:5, ~1000×1250 |
| `gika-perfil.jpg` | "Quem é a Gika" (Início e Sobre) | vertical 4:5 |
| `gika-treino.jpg` | "Minha missão" (Sobre) | vertical 4:5 |
| `blog-kettlebell.jpg` | Artigo: consistência no treino de força | horizontal 16:10, ~1200×750 |
| `blog-mobilidade.jpg` | Artigo: rotina de mobilidade | horizontal 16:10 |
| `blog-core.jpg` | Artigo: ativação de core | horizontal 16:10 |
| `blog-joelho.jpg` | Artigo: joelho após LCA | horizontal 16:10 |

## Ver localmente

```bash
cd site && python3 -m http.server 8080
```

Abrir http://localhost:8080.
