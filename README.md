# Simulador de cortes

Aplicação web para PC e telemóvel: carregas ou tiras uma fotografia, filtras os cortes por homem ou mulher, idade e tamanho, marcas até 6 e vê-los lado a lado na tua cara. A imagem é criada pela OpenAI, por cerca de 0,05 $ cada, ou encaixada no próprio dispositivo, grátis e sem enviar nada.

Também podes carregar até 6 fotografias com cortes de exemplo e ver esses cortes na tua cara, com a tua cor de cabelo (cerca de 0,06 $ cada).

## Correr no computador

Precisas do Node 22.18 ou mais recente.

1. `npm install`
2. Copia `.env.example` para `.env.local` e preenche `OPENAI_API_KEY` e `APP_PASSWORD` (12 caracteres ou mais).
3. `npm run dev` e abre http://localhost:3000.

No telemóvel, a câmara dentro da página só funciona por HTTPS, ou seja, com a aplicação publicada.

## Publicar

Funciona em qualquer alojamento de Next.js. Define lá as mesmas duas variáveis e usa uma palavra-passe longa. Define também um limite de gastos no projecto da OpenAI, porque a aplicação não limita o número de imagens.

## Privacidade

Em "Enviar à OpenAI" a pessoa escolhe entre três modos: "Nada", "Foto sem a cara" (o de origem) e "Foto toda".

**Nada.** O browser tira o cabelo actual e encaixa um recorte de cabelo já pronto, com a cor do cabelo da pessoa (`lib/hair-fit.ts`). Só descarrega os recortes de `public/hair/`, que não mostram caras e vêm de retratos de pessoas inventadas por IA. Os pontos de encaixe estão em `lib/hair-pieces.json`. É menos natural: quando o cabelo actual é comprido, o fundo e a roupa por trás ficam desfocados. Cinco penteados e as fotografias de exemplo não funcionam neste modo.

**Crianças.** Com a idade "Criança" só existe o modo "Nada", e uma fotografia usada com essa idade já não pode ser enviada noutro modo. A OpenAI [não permite tratar dados de menores de 13 anos](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance.md) sem um acordo de retenção zero de dados. Tapar a cara não chega, porque o cabelo, o corpo e o fundo ainda podem identificar a criança. A aplicação não verifica a idade de quem aparece na fotografia, por isso nos outros modos usa só fotografias de adultos, também nos exemplos.

**Foto sem a cara.** A cara não é enviada: é detectada e tapada no browser, e só depois a parte enquadrada da fotografia segue, através do servidor, para a OpenAI. Vão tapados os olhos, o nariz, a boca, a barba, as orelhas e os óculos. Continuam visíveis o cabelo, o contorno da cabeça, o pescoço, a roupa e o fundo, por isso a fotografia não é anónima. O browser repõe a cara original no resultado. Se não conseguir tapar a cara, não envia nada.

**Foto toda.** A fotografia segue com a cara à vista.

A aplicação não guarda fotografias nem resultados.

Das fotografias de exemplo só segue o cabelo, nos dois modos que enviam. O browser troca a cara, a barba, o pescoço, a roupa e o fundo dessa pessoa por formas lisas (`lib/example-hair.ts`). Podem passar restos finos à volta do cabelo e parte de uma barba comprida ou vista de lado. "Ver o que é enviado" mostra a imagem exacta.

A detecção usa o MediaPipe, com ficheiros servidos por este site (cerca de 30 MB na primeira utilização). `scripts/face-files.mjs` prepara-os antes de `dev` e `build`. A versão está fixa na 0.10.35 porque as mais recentes enviam estatísticas de uso à Google; vê isso antes de a actualizar.

## Verificar

`npm test`, `npm run typecheck` e `npm run build`. O teste que comparou os modelos de IA está em `simulation-test/`.
