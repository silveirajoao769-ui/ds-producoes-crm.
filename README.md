# DS Produções CRM

CRM comercial da DS Produções, construído com Next.js, TypeScript e PostgreSQL (Neon).

## Identificação da empresa

- Razão de uso no sistema: DS Produções
- CNPJ: 27.062.031/0001-23
- Identidade visual: preto, roxo (#7D20D2), azul (#1674DE) e branco.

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
