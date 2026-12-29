# Gika Treinadora — Sistema Operacional

Sistema web de gestão da operação da Gika Treinadora: comercial (CRM), alunos, programas, avaliações,
treinamentos, consultoria online, evolução, agenda, comunicação, processos, indicadores, documentação e configurações.

## Tecnologia

| Camada | Tecnologia |
| --- | --- |
| Backend | Node.js 20+ · Express · SQLite (better-sqlite3, banco em arquivo, modo WAL) |
| Frontend | React · Vite · Chart.js |
| Segurança | Senhas com bcrypt · sessão JWT em cookie httpOnly/SameSite · perfis e permissões por módulo · limite de tentativas de login · cabeçalhos de segurança (helmet) |
| Relatórios | PDF gerado no servidor (pdfkit) · exportação CSV de indicadores |

As entidades são definidas uma única vez em `shared/schema.js`, que é usado pelo servidor (criação de tabelas e
validação) e pela interface (formulários, tabelas e filtros). Ao adicionar um campo ali, a coluna é criada
automaticamente na próxima inicialização.

## Executar localmente

```bash
npm install
npm run dev        # API em :3001 e interface em http://localhost:5173
```

No primeiro acesso, o sistema pede a criação da conta de administrador.

## Produção

```bash
npm install
npm run build
npm start          # serve API e interface na porta 3001 (PORT)
```

Ou com Docker:

```bash
docker build -t gika-treinadora .
docker run -d -p 3001:3001 -v gika-data:/data --name gika gika-treinadora
```

Variáveis de ambiente:

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PORT` | `3001` | Porta HTTP |
| `DATA_DIR` | `./data` | Banco de dados, anexos e backups |
| `JWT_SECRET` | gerado em `DATA_DIR/.jwt_secret` | Assinatura das sessões |
| `INSECURE_COOKIE` | — | `true` apenas se o sistema rodar sem HTTPS (não recomendado) |

Em produção, publique atrás de HTTPS (proxy reverso como Nginx/Caddy). **Todo o conteúdo de `DATA_DIR` deve ser
preservado e incluído na rotina de cópia externa**: `gika.db` (dados), `uploads/` (anexos) e `backups/`.

## Backup e recuperação

- Backup automático na inicialização e a cada 24 h (`DATA_DIR/backups`, quantidade configurável).
- Em **Configurações → Backup**: criar backup manual, baixar, restaurar de um backup existente ou de arquivo enviado.
  Antes de qualquer restauração, um backup do estado atual é criado automaticamente.

## Perfis de acesso

- **Administrador**: acesso integral, inclusive usuários, parâmetros, backup, histórico e LGPD.
- **Profissional**: acesso somente aos módulos marcados no cadastro do usuário.
- **Aluno**: vê apenas os próprios treinos entregues, avaliações, documentos compartilhados e envia check-ins.
  A área do aluno é habilitada em Configurações → Parâmetros.

## LGPD

Registro de consentimento no cadastro do aluno, exportação completa dos dados (portabilidade), anonimização
(eliminação de dados pessoais mantendo registros técnicos), controle de acesso a documentos e histórico de
alterações, exportações e acessos a documentos. O sistema é ferramenta de registro profissional e não emite
diagnósticos médicos.

## Integrações

WhatsApp Business e e-mail **não estão conectados**. Os modelos de comunicação podem ser copiados ou abertos no
WhatsApp/e-mail para envio manual, e o contato é registrado no histórico. A API REST (`/api`) é a base para
integrações futuras (incluindo o GFIT Trainer). Os dados da Gika Treinadora ficam em banco próprio e isolado.

## Dados iniciais

Na primeira execução são cadastrados apenas dados de referência: os três programas (Performance, Personal,
Reabilitação Funcional), os seis processos operacionais, checklists diário/semanal/mensal, oito modelos de
comunicação e uma biblioteca inicial de exercícios. Nenhum aluno, lead ou registro fictício é criado.

## Testes

```bash
npm test
```

## Escritório 360 (todo o grupo)

Além dos módulos da Gika Treinadora, o sistema tem o **Escritório 360**, com visão de todas as empresas
(Gika Treinadora, GFIT Trainer, Game Soul Sports, Grupo e Pessoal): CEO 360, Tarefas, Reuniões, Agenda,
Marketing, Financeiro, Operacional & Comercial, Cultura & Pessoas, Estratégia, Processos/Checklists/Fluxograma,
Documentação e Links e **Acessos (cofre)**. Cada registro tem o campo **Empresa**, e todas as telas filtram por empresa.

- **Cofre de acessos:** senhas criptografadas com AES-256-GCM. A chave fica em `VAULT_KEY` (variável de ambiente)
  ou, se não houver, em `DATA_DIR/.vault_key` (gerada automaticamente). Guarde uma cópia dessa chave junto com os
  backups: sem ela as senhas do cofre não podem ser abertas. Cada visualização de senha fica no histórico.
- **Importar do escritório antigo:** Configurações → Importar escritório. Lê o painel do Horizons e distribui os dados
  nos módulos (financeiro, metas, indicadores, ideias, cultura, marketing, links, reuniões, checklists e anotações).
  Pode ser executado de novo sem duplicar.

## Planilhas (exportar, importar e colar)

Todas as tabelas têm **Exportar** (Excel ou CSV, respeitando busca e filtros) e **Importar / colar**:
envie um arquivo .xlsx/.csv ou cole células copiadas do Excel/Google Planilhas (com a linha de títulos).
A importação é verificada antes de gravar; se alguma linha tiver erro, nada é gravado. Linhas com **ID**
atualizam o registro existente (campos vazios não apagam dados). Em Configurações → Backups há
**Exportar todos os dados (Excel)**, com uma aba por cadastro (o cofre de senhas não é exportado).

## Versões da tela

- **Versão nova (padrão):** CEO 360 com as empresas lado a lado, "Meu dia", mensagens prontas, busca geral e botão Lançar.
- **Versão 5.0:** a tela anterior. Para voltar, use a engrenagem do topo → **Voltar para a versão 5.0** (vale para o
  navegador usado). O código completo dessa versão está guardado no ramo `versao-5.0`.

As duas usam o mesmo banco: trocar de versão não altera nem apaga nenhum dado.
