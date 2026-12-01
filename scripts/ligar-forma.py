# Liga uma forma do catálogo a um GLB: python scripts/ligar-forma.py "<Nome da forma>" <caminho> <escala> <rotY em graus> [y]
import re, sys
nome, caminho, escala, rot = sys.argv[1:5]
y = sys.argv[5] if len(sys.argv) > 5 else '0.03'
p = 'src/data/catalogo.ts'
s = open(p, encoding='utf-8').read()
rotTxt = {'0': '0', '-90': '-Math.PI / 2', '90': 'Math.PI / 2', '180': 'Math.PI'}[rot]
glb = f"glb: {{ caminho: '{caminho}', escala: {escala}, rotY: {rotTxt}, posicao: [0, {y}, 0] }}"
# forma em uma linha
m = re.search(r"(    \{ nome: '" + re.escape(nome) + r"',[^\n]*?)( \},)\n", s)
if m and 'glb:' not in m.group(1):
    s = s[:m.start()] + m.group(1) + ', ' + glb + m.group(2) + '\n' + s[m.end():]
else:
    # forma em várias linhas: troca o glb existente
    m = re.search(r"(nome: '" + re.escape(nome) + r"',[\s\S]*?)glb: \{[^}]*\}", s)
    if not m:
        sys.exit(f'forma não encontrada: {nome}')
    s = s[:m.start()] + m.group(1) + glb + s[m.end():]
open(p, 'w', encoding='utf-8').write(s)
print('ok', nome)
