KNIGHT'S HEART — ÁUDIO

Inventário e procedência
----------------------
manifest.json lista individualmente os 64 MP3 reais: nome, finalidade, duração
recomendada, prompt, canal, loop, autor/direção, fonte, licença, plano de geração,
data UTC, custo de créditos, tamanho e SHA-256. Somente status "ready" permite
carregar um arquivo. As durações são recomendações; MP3 pode incluir padding.

Geração: ElevenLabs Sound Effects, modelo eleven_text_to_sound_v2.
Direção: prompts originais de Knight's Heart. Não são gravações de campo nem
assets CC0. Os direitos seguem o contrato ElevenLabs e o plano usado na geração
(starter, registrado por arquivo); não se atribui uma licença pública inventada.
Termos: https://elevenlabs.io/creative-terms
API: https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert
Créditos também aparecem dentro do jogo.

Operação
--------
O jogo serve exclusivamente arquivos locais de public/audio/, sem chamadas à API.
Catálogo: src/audio/catalog.ts. Novas variações são definidas ali.
"npm run audio:manifest" atualiza o inventário sem gastar créditos.
"npm run audio:generate" gera somente ausentes ou arquivos com hash inválido.
Requer Node >=24 (TypeScript nativo e util.parseEnv).
Pode-se filtrar: npm run audio:generate -- --cue=hoof
O script consulta o saldo e aplica AUDIO_MAX_CREDITS (padrão: 16000), com reserva
conservadora de 100 créditos/segundo; custo real fica registrado na resposta.
Não habilita cobrança excedente e não repete automaticamente chamadas pagas.
Arquivos são escritos antes de o manifesto declará-los prontos.

Chave local: ELEVENLABS_AUDIO_API_KEY ou ELEVENLABS_API_KEY em .env.local,
.env ou ambiente do processo (os arquivos locais têm preferência).
Permissões: sound_generation e user_read. Nunca usar prefixo VITE_ para segredos.
.env e .env.* estão ignorados pelo Git; não entram no cliente.

Integração
----------
GameBus preservado: eventos de combate, compra e equipamento disparam foley.
audio_scene e ui_select representam somente apresentação e navegação.
AudioBank mantém cache por arquivo, deduplica requisições, cancela downloads
antigos e descarta decodificações atrasadas. Buffers comuns são reaproveitados.
O som do ambiente anterior perde volume durante 1,2 s; o novo cresce durante
1,2 s. Cada fonte desconecta todos os nós ao terminar. dispose também remove
listeners, fecha AudioContext e libera todo o cache.

Canais: Music, SFX, Ambience (rótulo "Torcida e ambiente"), UI e Vozes.
Cada canal passa por um ganho de ducking e depois por Master -> DynamicsCompressor -> saída.
Motor: src/audio/AudioManager.ts. Faixas longas (músicas, torcida) usam streaming por
elemento de mídia (src/audio/StreamLane.ts), com crossfade no ponto "fim" de cada arquivo.
Arquivos importados à mão ficam em "arquivos" no catálogo. Depois de trocar um
deles, rode "npm run audio:manifest", que registra o hash e a procedência.
intro_battle_cry.mp3 é material de terceiros, sem licença. Substitua antes de publicar.
Controles "Áudio" estão disponíveis em todas as telas. Volumes e mute são
persistidos em localStorage na chave knights-heart.audio.v1.

O contexto só é criado após ponteiro, toque ou tecla; falha de resume permite
nova tentativa. A aba oculta suspende o áudio. No retorno, resume é tentado;
se o navegador impedir, a próxima interação tenta novamente.

Listener segue posição/orientação da câmera Three.js. Panners HRTF seguem os
dois cavalos; impactos usam o ponto do evento. Arena tem dois emissores de
torcida nas arquibancadas. O treino tem campo aberto e não recebe torcida.

Cascos não têm temporizador independente: CavaloGLB mede os ossos dos quatro
cascos em cada trecho do clipe e emite contatos usando AnimationAction.time.
O placeholder deriva contatos da mesma fase que move as pernas. Câmera lenta
e hitstop reduzem as passadas com a animação. Velocidade altera intensidade,
pitch e respiração; placas de armadura acompanham os contatos do montado.
Uma mistura de madeira, metal e pancada grave gravada/gerada inicia no mesmo
instante e posição. Pequenas variações de pitch/volume e seleção aleatória sem
repetição imediata reduzem a repetição. O RNG de gameplay não é utilizado.

Foley remove silêncio de entrada e reserva headroom, sem destruir as dinâmicas.
Frequências graves vêm do arquivo impact_body, não de um oscilador.
TemporaryFallback.ts existe apenas para falhas de carregamento de efeitos
essenciais. Música e ambientes ausentes ficam silenciosos; não há loops de
ruído branco nem fanfarras eletrônicas. diagnostico() relata arquivos/cues faltantes.

Verificação
-----------
npm run test:audio: testes de arquivos e hashes, decodificação e sinal dos 64
MP3, autoplay, cache, transições concorrentes, camadas de impacto, contatos,
variações, HRTF/listener, persistência, fallback, compressor offline e descarte.
Playwright usa Chromium desktop e emulação de touch/mobile. Safari/iOS real
precisa de uma sessão de escuta no dispositivo antes de distribuição.
As regras de combate, física, economia e progressão não são alteradas pelo áudio.

Prévia para escuta: com o servidor aberto, /ferramentas/audio.html.
Esta validação técnica não substitui a revisão artística dos timbres e loops.
