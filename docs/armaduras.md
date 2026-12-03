# Armaduras, elmos e malha

## Revisão de encaixes — 03/12/2026

Todos os personagens novos começam com **Bacinete de Ferro**, usando o encaixe fechado do Bacinete do catálogo e os atributos do equipamento inicial. O id histórico `elmo-capelo` permanece compatível com os saves. A criação e a edição de aparência oferecem rosto, altura e porte; a escolha de elmo fica na Armaria. Escudeiro e Mughal foram removidos como equipamentos. Saves com esses elmos recebem o bacinete padrão, preservando o progresso e os demais itens. O arquivo compartilhado Mughal continua necessário para a camalha sob a armadura, sem oferecer o elmo como opção.

A cabeça humana permanece inteira nos elmos fechados. Uma coifa aberta no rosto cobre o cabelo sob o metal; ela não substitui a anatomia. Elmos, cabeça e corpo acompanham a mesma altura do personagem, sem aumentar o crânio com o porte ou com os ornamentos.

As celadas italiana e dourada têm deslocamentos próprios para alinhar a calota à cabeça, compensando a cauda traseira. O elmo de justa recebeu rotação de 180° e passou de 37,1 para 32 cm de altura. Saboia usa largura, altura e profundidade medidas separadamente. Cruzado, Escudeiro, Armete, Penacho, Torneio e Imortal receberam correções de cavidade e posição.

Arnês de Aço, Armadura Esculpida e Arnês do Rei Antigo estão ligados ao catálogo. Cintura e eixo do tronco foram medidos nos modelos originais; isso mantém os peitorais à frente do corpo humano. O recorte remove também a parte traseira dos elmos embutidos nesses modelos. A camalha foi estreitada para permanecer junto ao pescoço.

Regressões em `tests/equipment-fit.spec.ts`: 16 formatos do catálogo, bacinete inicial e Cruzado mantido em saves antigos × 2 cabeças × 2 portes; presença de anatomia real; contenção do crânio; peitorais sobre o corpo; cabeça acompanhando a queda. Não há exceções de contenção para os elmos removidos.

O Grande Elmo de Ferro foi descartado por sua geometria incompleta e removido das opções iniciais, dos arquivos distribuídos e do pipeline de preparo. Saves que o tinham equipado voltam ao elmo inicial, preservando o progresso. O Imortal recebeu uma correção local nas têmporas e na nuca, reproduzível com `node scripts/ajustar-imortal.mjs`. A malha corrigida mantém a topologia e as texturas originais; 21 raios laterais/traseiros verificam se o metal cobre também a coifa, além da anatomia.

Reprodução: `node scripts/revisar-encaixes.mjs artifacts/captures/encaixes-finais`. Para armaduras: `node scripts/revisar-encaixes.mjs artifacts/captures/armaduras-finais armadura:armadura-01-1 armadura:armadura-01-3 armadura:armadura-01-5`. A quarta coluna das comparações mostra o personagem com o elmo removido para inspecionar a anatomia. As capturas usam contexto isolado e não alteram o save do jogador.

O jogador mantém a cabeça real e as camadas de proteção articuladas. Os adversários usam seus modelos completos de armadura, sem acrescentar uma segunda cabeça ou um corpo humano por baixo. Isso preserva os peitorais, mangas e silhuetas originais que o corpo genérico estava encobrindo.

## Adversários

`Cavaleiro` separa a montagem visual pelo lado da justa. O exterior continua sendo o GLB original vestido sobre o ragdoll existente. `ForroArmaduraOponente` torna visíveis as faces internas, com acabamento escuro e fosco, no mesmo material e na mesma chamada de desenho. A geometria, as UVs, as texturas externas e os ossos continuam os mesmos. Não há uma esfera ou outra cabeça posicionada dentro do elmo.

O perfil de articulações do Vagabundo foi medido novamente: o eixo anatômico do arquivo está deslocado do pivô. Talos, que não possui elmo no corpo, recebe um elmo fechado GLB já existente. Os cinco corpos de adversário foram revisados de frente, lado e costas; a queda e a liberação dos recursos têm testes automatizados.

## Assets novos avaliados

| Arquivo de origem em `src/malha/` | Triângulos | Materiais e mapas | Destino |
|---|---:|---|---|
| `hauberk.glb` | 798 | UVs, albedo com alpha, normal e ORM em 1024px; sem rig | Camisa ajustada sob as placas; cintura coberta recortada; mangas ligadas a tronco e braços. ORM também usado na camalha. |
| `mughal_late_medieval_helmet.glb` | 292.960 | UVs, albedo, normal e metalness/roughness em 1024px; sem rig | Cúpula de 2.016 triângulos e painel de 2.672. Um anel de 200 triângulos foi usado apenas para bake. Os 1.426 anéis individuais não vão para o jogo. |
| `medieval_great_helm__dark_fantasy_armor.glb` | 196.464 | Quatro componentes, UVs 0–3 e PBR em 1024px; sem rig | Descartado: geometria incompleta, inadequada ao encaixe. Não é distribuído no jogo. |
| `chainmail_test.glb` | 3.123.822 | Anéis geométricos, UVs e normal de metal | Avaliado e descartado do runtime: 464 MB de origem e milhões de triângulos para uma camada pequena. |
| `medieval_chain_mail_coifs_v1.1.glb` | 2.646 | Três variantes, UVs e PBR em 1024px; sem rig | Não importado: metadados CC-BY-NC-ND, incompatíveis com a política de assets do projeto. Nenhuma geometria ou textura desse arquivo é usada. |

Os arquivos originais continuam intactos. A análise completa, incluindo nós, limites, escalas, materiais e imagens, é regenerada por `node scripts/analisar-malha.mjs` em `artifacts/captures/analise-malha.json`.

## Material e encaixe do jogador

- `MeshStandardMaterial`, aço escurecido, metalness 0,82 e roughness 0,88; normal map linear e cor sRGB.
- Os anéis reais fornecidos foram projetados em um tile repetível de cor/alpha e normal, de 512×512. As pequenas argolas não são objetos 3D individuais durante o jogo.
- ORM do Hauberk usa UV0; detalhe repetido usa UV1. As placas e tecidos originais mantêm seus próprios materiais.
- Alpha test revela o forro opaco entre os anéis, sem ordenar centenas de superfícies transparentes.
- A camisa é ajustada no espaço dos ossos; a camalha mistura os pesos de tronco e cabeça. Ela não acompanha rigidamente apenas a cabeça.
- Bacinete, bacinete de focinho e armete receberam ajustes de altura, profundidade e posição para cobrir o queixo. Nasal e elmo de crista deixam os olhos livres. As correções das formas se aplicam a todas as categorias do catálogo.
- Bacinete de Ferro é o único elmo concedido aos novos personagens. Escudeiro, Mughal e Grande Elmo de Ferro foram removidos; quem os tinha equipado recebe o bacinete inicial. O Cruzado continua compatível com saves que já o possuíam.

## Carregamento e custo

Os modelos preparados ficam em `public/models/malha/`; os mapas em `public/textures/malha/`. São carregados pelo `GLTFLoader`/cache existente. Texturas são compartilhadas; geometria ajustada, materiais próprios e esqueletos são liberados junto ao cavaleiro. O carregamento respeita `BASE_URL` também em produção.

A camada do jogador acrescenta **3.372 triângulos e duas chamadas de desenho**. No ensaio local de um cavaleiro em 800×900, a mediana dos intervalos de frames ficou em aproximadamente 4,2 ms com e sem a camada. É uma comparação isolada, limitada pelo refresh e pelo ambiente de teste; não representa um benchmark da arena completa.

O acabamento interno dos adversários não duplica a malha nem acrescenta chamadas de desenho: usa `gl_FrontFacing` no material de duas faces. A remoção da anatomia adicional também elimina seus triângulos e materiais desses personagens.

O Grande Elmo de Ferro foi descartado; seus 196.464 triângulos e aproximadamente 9,2 MB não são mais distribuídos. Hauberk ocupa aproximadamente 2,7 MB e as peças Mughal, 1,9 MB. A compressão é meshopt e WebP sem perdas, na resolução original; quantização de atributos não muda a topologia.

## Procedência e reprodução

Autores, links, licenças, transformações e hashes estão em `public/models/malha/manifest.json` e nos créditos do jogo: **askei** (Hauberk) e **D3xix** (Mughal e anel do bake), ambos CC-BY-4.0. O Great Helm foi descartado.

Com os originais presentes e o servidor de desenvolvimento aberto:

```powershell
node scripts/analisar-malha.mjs
node scripts/preparar-malha.mjs
node scripts/bake-malha.mjs
node scripts/revisar-oponentes.mjs
node scripts/revisar-forro.mjs
node scripts/conferir-elmos.mjs
npx playwright test --project=desktop-chrome
npm run build
```

As capturas e relatórios de revisão ficam em `artifacts/captures/`. Combate, economia, progressão, colisores e parâmetros físicos permanecem iguais. A limpeza de itens removidos é persistida no save; o Grande Elmo de Ferro equipado volta ao elmo inicial.

Validação anterior da integração de malha: **97 testes desktop aprovados**, build de produção aprovado e smoke test do preview sem erros de JavaScript ou HTTP. Os hashes dos GLBs e mapas copiados para `dist/` conferem com o manifesto. Capturas dessa integração: `artifacts/captures/armaduras-producao/`; cinco adversários, em três vistas: `artifacts/captures/oponentes-finais/`. A correção posterior do Imortal está em `artifacts/captures/imortal-corrigido/`.
