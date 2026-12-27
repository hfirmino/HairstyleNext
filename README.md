# Simulador de cortes

Aplicação web para PC e telemóvel: carregas ou tiras uma fotografia, filtras os cortes por homem ou mulher, idade e tamanho, marcas até 6 e vê-los lado a lado na tua cara. A imagem é criada pela OpenAI, por cerca de 0,04 $ cada.

## Correr no computador

Precisas do Node 22.18 ou mais recente.

1. `npm install`
2. Copia `.env.example` para `.env.local` e preenche `OPENAI_API_KEY` e `APP_PASSWORD` (12 caracteres ou mais).
3. `npm run dev` e abre http://localhost:3000.

No telemóvel, a câmara dentro da página só funciona por HTTPS, ou seja, com a aplicação publicada.

## Publicar

Funciona em qualquer alojamento de Next.js. Define lá as mesmas duas variáveis e usa uma palavra-passe longa. Define também um limite de gastos no projecto da OpenAI, porque a aplicação não limita o número de imagens.

## Privacidade

Só a parte enquadrada da fotografia é enviada à OpenAI, através do servidor. A aplicação não guarda fotografias nem resultados.

Usa só fotografias de adultos. A OpenAI [não permite tratar dados de menores de 13 anos](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance.md) sem um acordo de retenção zero de dados.

## Verificar

`npm test`, `npm run typecheck` e `npm run build`. O teste que comparou os modelos de IA está em `simulation-test/`.
