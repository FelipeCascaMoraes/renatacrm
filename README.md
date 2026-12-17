# CRM · Renata Cascaioli

CRM com assistente virtual (IA) para a Renata Cascaioli · Estética e Sobrancelhas.
Versão para testes **locais**: os dados ficam em `data/db.json` (criado na primeira execução com dados de exemplo).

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
| Configurações | Dados da clínica, assistente (tom, boas-vindas, palavras de transferência), etapas do funil, procedimentos e preços, restaurar dados de exemplo |

## Como a IA funciona

- Cada mensagem de cliente numa conversa **com a IA** gera uma resposta do Claude (`claude-opus-5-5`), usando apenas a base de conhecimento, os procedimentos e os dados da clínica.
- A resposta é estruturada: texto, se deve **transferir para a equipe** (e o motivo), etapa sugerida do funil e procedimento de interesse.
- A IA só avança leads entre etapas abertas; ganho/perda ficam com a equipe. **Registrar aceite** move para "Fechado" e lança a receita pendente.
- Quando a equipe envia uma mensagem, ela assume a conversa e a IA para de responder até "Devolver para a IA".
- Sem WhatsApp conectado: use **Simular nova conversa** e o seletor **Simular cliente** na Central de conversas.
