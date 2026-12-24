# DS Produções CRM

CRM comercial da DS Produções, construído com Next.js, TypeScript e PostgreSQL (Neon).

## Desenvolvimento

```bash
npm install
npm run dev
```

## Variáveis de ambiente

Configure `DATABASE_URL` no ambiente de hospedagem usando a connection string do Neon. Nunca publique credenciais no repositório.

## Verificação do banco

Após o deploy, acesse `/api/health`. A rota executa apenas um SELECT 1 e informa se a conexão está disponível.

## Segurança

O painel inicial é uma base visual. Antes de cadastrar dados reais, implementar autenticação, autorização por função e proteção das rotas de dados.
