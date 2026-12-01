KNIGHT'S HEART — VOZES DOS LOJISTAS

12 jargões originais em inglês, gerados com ElevenLabs:
4 personagens × saudação, compra e falta de moedas.
São falas curtas de personagem; o texto detalhado dos itens continua no balão.

Roteiro e seleção de vozes: src/audio/merchantCatalog.ts.
Geração local: npm run vozes (somente arquivos ausentes/inválidos).
Chave: ELEVENLABS_AUDIO_API_KEY ou ELEVENLABS_API_KEY, em .env/.env.local.
Permissões: text_to_speech e user_read. A chave nunca vai para o navegador.
O script limita a geração a 5000 créditos, consulta o saldo e não repete
automaticamente requisições pagas. Esta série em inglês consumiu 205 créditos.

manifest.json registra arquivo, frase, voz, modelo, fonte, plano, data,
hash SHA-256, tamanho e custo efetivo da API. Modelo: eleven_multilingual_v2.
As vozes sintéticas premade foram consultadas na conta conectada:
Gonçalo: Bill; Tadeu: Roger; Brites: Sarah; Leonel: Chris.
Uso sujeito ao contrato ElevenLabs e ao plano de geração; não é CC0.
Fonte técnica: https://elevenlabs.io/docs/api-reference/text-to-speech/convert

Playback: MerchantSpeechPlayer, via GameBus, no canal Vozes do mixer existente.
Selecionar itens, trocar abas, equipar ou navegar nas categorias não dispara voz.
Saudações têm intervalo de 90 s por lojista; compras de 10 s; falta de moedas
de 20 s. Entre falas automáticas há uma pausa de 8 s, exceto a confirmação de
uma compra. Repetição manual pelo botão do balão continua disponível.
Uma fala por vez. Só a cena atual mantém
buffers de voz. Sair da loja, ocultar a aba ou descartar o jogo encerra a fala.
Somente arquivos marcados ready no manifesto são solicitados.

A energia real da voz é medida com AnalyserNode e alterna os estados da boca.
Comentários silenciosos não reiniciam a boca. Compras confirmadas deixam
o rosto sorrindo ao terminar a fala. As imagens usam duas expressões geradas
por IA, com máscara suave sobre a boca e as bochechas do cenário original.
Sprites e prompts: public/ui/lojistas/expressoes/manifest.json.
Volume Vozes é independente e persistido nas configurações de áudio.
