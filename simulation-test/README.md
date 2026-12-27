# Teste da simulação

Aplica 5 cortes a cada fotografia com três modelos de IA (dois do Gemini, um da OpenAI) e cria uma página para os comparar.

1. Instala o Pillow: `pip install pillow`.
2. Põe as fotografias em `simulation-test/photos/`. Usa só fotos de adultos que aceitaram participar: são enviadas à Google e à OpenAI.
3. Define `GEMINI_API_KEY` e `OPENAI_API_KEY` no ambiente. Nunca as guardes no repositório.
4. Vê o custo, sem enviar nada: `python3 simulation-test/simulate.py`.
5. Gera as imagens: `python3 simulation-test/simulate.py --run`.

O resultado fica em `simulation-test/results/index.html`. O programa pára antes de passar os 4,50 $ estimados em cada serviço (`--limit`), e repetir o comando só gera o que falta. As pastas `photos` e `results` estão fora do Git.

Testes, sem custos: `python3 -m unittest discover simulation-test/tests`.
