import * as THREE from 'three';

export type ModoCamera = 'menu' | 'loja' | 'palco' | 'carga' | 'mira' | 'queda' | 'resultado';

/**
 * Enquadramentos do cavaleiro sobre as pinturas (vila, lojas, criação):
 * - rua: corpo inteiro no meio da tela, um pouco abaixo do centro (como alguém parado na rua);
 * - lado: corpo inteiro, deixando espaço para o painel (à esquerda em tela larga, embaixo em pé);
 * - cabeca: close do elmo, com o mesmo espaço para o painel.
 * `ang` = giro em volta do cavaleiro a partir da frente dele (rad); `altura` da câmera e
 * `olhar` relativos ao foco (tronco; cabeça no close). Ajuste fino aqui.
 */
export type Enquadramento = 'rua' | 'lado' | 'cabeca' | 'oficina';
const PALCO: Record<Enquadramento, { dist: number; ang: number; balanco: number; altura: number; olhar: number; fov: number; painel: boolean; larguraMin: number; deslocamento?: number }> = {
  // deslocamento (tela larga) = quanto o cavaleiro anda para a direita: 0.14 ≈ 7% da largura,
  // para não tapar a Lançaria atrás dele.
  rua: { dist: 9.4, ang: 0.75, balanco: 0.04, altura: -0.1, olhar: -0.05, fov: 30, painel: false, larguraMin: 3.0, deslocamento: 0.14 },
  lado: { dist: 7.2, ang: 0.6, balanco: 0.25, altura: 0.2, olhar: -0.4, fov: 32, painel: true, larguraMin: 3.2 },
  cabeca: { dist: 2.5, ang: 0.45, balanco: 0.12, altura: 0.06, olhar: 0.0, fov: 30, painel: true, larguraMin: 0.6 },
  oficina: { dist: 8.8, ang: 0.6, balanco: 0.12, altura: 0.2, olhar: -0.4, fov: 32, painel: true, larguraMin: 3.2, deslocamento: 0 },
};

const OFFSET_CARGA = new THREE.Vector3(-1.25, 3.05, -4.6);
const OLHAR_CARGA = new THREE.Vector3(0.15, 1.7, 10);
const OFFSET_MIRA = new THREE.Vector3(-1.35, 2.95, -3.4);
const FOV = { menu: 45, loja: 38, palco: 30, carga: 55, mira: 34, queda: 40, resultado: 40 };

const TRAUMA_DECAI = 1.6;
const DESLOC_MAX = 0.35;
const ROLL_MAX = 0.06;

function ruido(t: number, semente: number): number {
  const x = Math.sin(t * 12.9898 + semente * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

const _p = new THREE.Vector3();
const _l = new THREE.Vector3();
const _o = new THREE.Vector3();

/**
 * Câmera atrás e acima do ombro direito do cavaleiro do jogador. Usa delta
 * REAL (não sofre câmera lenta nem hitstop), então o feedback continua vivo.
 */
export class CameraRig {
  alturaMenu = 13;
  modo: ModoCamera = 'menu';
  private readonly offset = OFFSET_CARGA.clone();
  private readonly olhar = new THREE.Vector3();
  private readonly olharSuave = new THREE.Vector3();
  private readonly posSuave = new THREE.Vector3();
  private trauma = 0;
  private tempo = 0;
  private fovBase = FOV.menu;
  private fovSoco = 0;
  private orbita = 0;
  private primeiro = true;
  enquadramento: Enquadramento = 'rua';

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  definirModo(modo: ModoCamera): void {
    if (modo === 'queda' && this.modo !== 'queda') this.orbita = 0;
    this.modo = modo;
  }

  tremer(trauma: number): void {
    this.trauma = Math.min(1, this.trauma + trauma);
  }

  socoFov(graus: number): void {
    this.fovSoco = Math.min(12, this.fovSoco + graus);
  }

  cortar(): void {
    this.primeiro = true;
  }

  /**
   * @param conjunto grupo do cavalo do jogador (define frente/direita)
   * @param foco ponto de interesse (oponente, quintain ou quem está caindo)
   */
  atualizar(dt: number, conjunto: THREE.Object3D | null, foco: THREE.Vector3): void {
    this.tempo += dt;
    const k = (taxa: number) => (this.primeiro ? 1 : 1 - Math.exp(-taxa * dt));

    if (this.modo === 'palco' && conjunto) {
      // Sobre uma pintura: a câmera gira em volta do cavaleiro a partir da frente dele.
      const e = PALCO[this.enquadramento];
      const largo = this.camera.aspect > 1.2;
      const ang = e.ang + Math.sin(this.tempo * 0.2) * e.balanco;
      const frente = _o.set(0, 0, 1).applyQuaternion(conjunto.quaternion).setY(0).normalize();
      const dir = frente.applyAxisAngle(THREE.Object3D.DEFAULT_UP, ang);
      // tela em pé: afasta até caber a largura mínima
      const meiaV = Math.tan(THREE.MathUtils.degToRad(e.fov / 2));
      const dist = Math.max(e.dist, e.larguraMin / (2 * meiaV * Math.max(0.3, this.camera.aspect)));
      _p.copy(foco).addScaledVector(dir, dist);
      _p.y = foco.y + e.altura;
      _l.copy(foco);
      _l.y += e.olhar;
      if (e.painel) {
        const meiaAltura = dist * meiaV;
        if (largo) _l.addScaledVector(_o.set(dir.z, 0, -dir.x), -meiaAltura * this.camera.aspect * (e.deslocamento ?? 0.42));
        else {
          _l.y -= meiaAltura * 0.5;
          if (this.enquadramento === 'oficina') _l.addScaledVector(_o.set(dir.z, 0, -dir.x), -meiaAltura * this.camera.aspect * 0.40);
        }
      } else if (largo && e.deslocamento) {
        _l.addScaledVector(_o.set(dir.z, 0, -dir.x), -dist * meiaV * this.camera.aspect * e.deslocamento);
      }
      this.posSuave.lerp(_p, k(4));
      this.olharSuave.lerp(_l, k(4));
      FOV.palco = e.fov;
    } else if (this.modo === 'loja') {
      // Loja: câmera diante do cavaleiro da vitrine (foco = tronco), vai e vem lento.
      // Tela larga: painel à esquerda → olha à esquerda do foco, cavaleiro fica à direita.
      // Tela em pé: painel embaixo → olha abaixo do foco, cavaleiro fica no alto.
      const largo = this.camera.aspect > 1.2;
      const ang = 0.55 + Math.sin(this.tempo * 0.22) * 0.4;
      const dist = largo ? 5.6 : 7.2;
      const meiaAltura = dist * Math.tan(THREE.MathUtils.degToRad(FOV.loja / 2));
      _p.set(foco.x + Math.sin(ang) * dist, foco.y + 0.5, foco.z + Math.cos(ang) * dist);
      _l.copy(foco).setY(foco.y - 0.35);
      if (largo) _l.addScaledVector(_o.set(Math.cos(ang), 0, -Math.sin(ang)), -meiaAltura * this.camera.aspect * 0.4);
      else _l.y -= meiaAltura * 0.5;
      this.posSuave.lerp(_p, k(3));
      this.olharSuave.lerp(_l, k(3));
    } else if (this.modo === 'menu' || !conjunto) {
      // Establishing shot of the inhabited arena, with a clear view down the lists.
      const largo = this.camera.aspect > 1.2;
      const balanco = Math.sin(this.tempo * 0.13);
      if (largo) {
        _l.set(foco.x - 5, foco.y, foco.z - 18);
        _p.set(foco.x + 21 + balanco * 2, foco.y + this.alturaMenu, foco.z + 49);
      } else {
        _l.set(foco.x, foco.y, foco.z - 10);
        _p.set(foco.x + 12, foco.y + 14, foco.z + 44);
      }
      this.posSuave.lerp(_p, k(2));
      this.olharSuave.lerp(_l, k(2));
    } else if (this.modo === 'queda' || this.modo === 'resultado') {
      this.orbita += dt * (this.modo === 'queda' ? 0.35 : 0.12);
      // Fica do lado de fora da faixa de quem caiu, longe dos cavalos que passam.
      const lado = foco.x >= 0 ? 1 : -1;
      _o.set(lado * 7.5, 2.6, -2.5 * Math.sign(conjunto.position.z || 1)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.orbita * 0.5 * -lado);
      _p.copy(foco).add(_o);
      _p.y = Math.max(0.6, _p.y);
      this.posSuave.lerp(_p, k(3));
      this.olharSuave.lerp(foco, k(5));
    } else {
      const alvoOffset = this.modo === 'mira' ? OFFSET_MIRA : OFFSET_CARGA;
      this.offset.lerp(alvoOffset, k(2.5));
      // Posição rígida no cavalo (sem atraso) + offset suavizado.
      _p.copy(this.offset).applyQuaternion(conjunto.quaternion).add(conjunto.position);
      _l.copy(OLHAR_CARGA).applyQuaternion(conjunto.quaternion).add(conjunto.position);
      if (this.modo === 'mira') _l.lerp(foco, 0.55);
      this.posSuave.copy(_p);
      this.olhar.lerp(_l, k(6));
      if (this.primeiro) this.olhar.copy(_l);
      this.olharSuave.copy(this.olhar);
    }

    this.camera.position.copy(this.posSuave);
    this.camera.lookAt(this.olharSuave);

    // Tremor (trauma²) com ruído determinístico.
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAI * dt);
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma;
      const f = this.tempo * 30;
      this.camera.position.x += DESLOC_MAX * s * ruido(f, 1);
      this.camera.position.y += DESLOC_MAX * s * ruido(f, 2);
      this.camera.rotateZ(ROLL_MAX * s * ruido(f, 3));
    }

    this.fovBase += (FOV[this.modo] - this.fovBase) * k(3);
    this.fovSoco *= Math.exp(-dt / 0.2);
    const fov = this.fovBase + this.fovSoco;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.primeiro = false;
  }
}
