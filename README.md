# CRM · Renata Cascaioli

CRM com assistente virtual (IA) para a Renata Cascaioli · Estética e Sobrancelhas.
Os dados ficam no Firestore (Firebase) quando as credenciais estão no `.env.local`; sem elas, em `data/db.json` para testes locais. O CRM começa vazio: só a base de conhecimento e as configurações da clínica vêm preenchidas.

## Rodar

```bash
npm install
cp .env.example .env.local   # opcional: coloque sua ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
```

## Páginas

| Página | O que faz |
|---|---|
| Dashboard | Contatos, conversas, % de respostas pela IA, avaliações, faturamento, a receber, conversão; gráficos de receitas/despesas, funil e origem; conversas que precisam da equipe |
| Contatos | Lista com filtros por etapa e origem, cadastro, edição, exclusão e atalho para a conversa |
| Funil de vendas | Kanban com arrastar e soltar entre etapas, valor por etapa |
| Financeiro | Receitas e despesas por mês, saldo, a receber, marcar como pago |
| Central de conversas | Filtros (Todas, Não lidas, Com a IA, Com a equipe, Pausadas, Encerradas), assumir / devolver para a IA, pausar, encerrar, registrar aceite |
| Base de conhecimento | Conteúdos que a IA usa (ativar/desativar) e simulador para testar respostas |
| Configurações | Dados da clínica, assistente (tom, boas-vindas, palavras de transferência), agenda (expediente e regras para a IA marcar), etapas do funil, procedimentos e preços, zerar o CRM |

## Como a IA funciona

- Cada mensagem de cliente numa conversa **com a IA** gera uma resposta do Claude (`claude-opus-5-5`), usando apenas a base de conhecimento, os procedimentos e os dados da clínica.
- A resposta é estruturada: texto, se deve **transferir para a equipe** (e o motivo), etapa sugerida do funil e procedimento de interesse.
- **Agenda:** a IA vê os horários livres (expediente em Configurações › Agenda, menos os agendamentos não cancelados), oferece opções à cliente e marca a avaliação como "Agendado" na Agenda. O servidor confere o horário de novo antes de gravar; se tiver sido ocupado, a IA oferece outros. Remarcar e cancelar ficam com a equipe. Dá para desligar em Configurações › Agenda (aí a IA só anota dia e período).
- A IA só avança leads entre etapas abertas; ganho/perda ficam com a equipe. **Registrar aceite** move para "Fechado" e lança a receita pendente.
- Quando a equipe envia uma mensagem, ela assume a conversa e a IA para de responder até "Devolver para a IA".
- Sem WhatsApp conectado, use **Simular nova conversa** e o seletor **Simular cliente** na Central de conversas.

## WhatsApp (Evolution API)

1. Preencha `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_TOKEN` (e, se quiser, `EVOLUTION_INSTANCE` e `APP_URL`) no `.env.local` e na Vercel. Veja `.env.example`.
2. Em **Configurações › Sistema**, clique em **Conectar WhatsApp** e leia o QR code no celular da clínica (WhatsApp › Aparelhos conectados). O CRM cria a instância e aponta o webhook para `/api/whatsapp/webhook?token=...` sozinho.
3. Mensagens recebidas viram contatos e conversas; a IA responde pelo WhatsApp. A equipe responde pela Central de conversas ou direto pelo celular: nos dois casos a conversa passa para a equipe e a IA para de responder.

Nas conversas com a IA, as mensagens da cliente são marcadas como lidas na hora (setinhas azuis); com a equipe, ficam sem ler no celular. A IA espera a cliente parar de escrever (padrão 8 s) e responde tudo de uma vez, em até 4 balões curtos (com uma pausa curta entre eles, como uma pessoa). Não há "digitando…": a Evolution 2.3.7 não consegue mostrá-lo nas conversas que o WhatsApp identifica por LID; cada mensagem nova reinicia a espera, e uma resposta que ficou desatualizada enquanto a IA pensava é descartada. O tempo fica em Configurações › Assistente virtual.

Grupos, status e canais são ignorados. Mídia (foto, áudio, documento) aparece como aviso em texto. A Evolution precisa alcançar o CRM pela internet: em `localhost`, use um túnel (ngrok, cloudflared) e defina `APP_URL`.
