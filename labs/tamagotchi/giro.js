import { surfaceFor } from './carcaca.js?v=2';

// A foto continua sendo a superfície em repouso. Só criamos a malha e as
// texturas ao usar o controle de giro. Sem WebGL ou com movimento reduzido, a troca
// de face permanece disponível, sem depender da animação.
const vertex = `#version 300 es
layout(location=0) in vec4 place;
layout(location=1) in vec4 relief;
uniform vec2 turn;
uniform float nudge;
uniform highp int part;
uniform bool rear;
out vec2 coord;
out vec2 spot;
out vec3 n;
out float depth;
void main() {
  float c = turn.x, s = turn.y;
  vec3 normal = relief.yzw;
  // Parada, a malha passa um pouco da silhueta e o alfa da foto faz o recorte.
  // A face de trás não participa, senão apareceria na fresta entre as duas.
  bool away = part == 0 && rear == (c > 0.);
  vec4 edge = place + normal.xyxy * 6. * (1. - smoothstep(.02,.1,away ? 1. : s));
  // As fotos não são espelhos exatos. O contorno passa de uma para a outra.
  float facing = .5 + .5*c;
  vec3 p = vec3(mix(edge.zw,edge.xy,facing), relief.x);
  p.x += nudge*facing;
  p.y -= 627.;
  spot = vec2(edge.x + 588.126, edge.y);
  coord = (rear ? vec2(627. - edge.z, edge.w) : spot)/1254.;
  if (part == 1) {
    // A lingueta e o fecho são recortes finos presos ao eixo.
    float layers = abs(c) < .17 ? 16. : 8.;
    p.z = (float(gl_InstanceID)/layers - .5) * 27.2;
    // A espessura mínima acompanha o eixo diagonal do fecho. Assim a
    // extremidade de baixo continua presa à caixa de um lado ao outro.
    float axis = clamp(-p.y - 274., 0., 232.) + 19.6*c;
    float projection = (c < 0. ? -1. : 1.) * max(.055, abs(c));
    p.x += axis*(c/projection - 1.);
    // Em perfil a lingueta termina na emenda, sem invadir a tampa.
    p.y -= (1. - smoothstep(.025,.17,abs(c))) * max(0.,p.y + 225.);
    c = projection;
  }
  depth = p.z;
  n = vec3(normal.x*c + normal.z*s, normal.y, normal.z*c - normal.x*s);
  gl_Position = vec4((p.x*c + p.z*s)/627., -p.y/627., (p.x*s - p.z*c)/900., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec3 plastic;
uniform vec2 turn;
uniform highp int part;
uniform bool rear;
in vec2 coord;
in vec2 spot;
in vec3 n;
in float depth;
out vec4 color;
void main() {
  vec4 surface = texture(photo, coord);
  // O filtro das texturas trabalha com alfa pré-multiplicado. Desfaça a
  // multiplicação só após a amostragem, inclusive nos níveis menores.
  surface.rgb /= max(surface.a, .001);
  // De frente, cor e alfa são os da foto. O volume entra conforme a peça gira.
  bool away = part == 0 && rear == (turn.x > 0.);
  float solid = away ? 1. : smoothstep(.05,.24,turn.y);
  vec3 N = normalize(n);
  if (away && N.z <= 0.) discard;
  if (part == 1) {
    float alpha = mix(surface.a,step(.48,surface.a),solid);
    if (alpha < .004) discard;
    // O anel é modelado à parte. Mantemos o pequeno elo que o atravessa.
    if (spot.x > 806. && spot.y < 202. && (rear ? -depth : depth) < 11.) discard;
    float edge = 1. - step(13.,abs(depth));
    vec3 loop = texture(photo,vec2(rear ? .53 : .47,.312)).rgb;
    vec3 ferrule = mix(vec3(.55,.52,.48),loop,step(309.,spot.y));
    vec3 metal = mix(surface.rgb,ferrule,edge)*mix(1.,.93+.07*cos(depth*.32),solid);
    color = vec4(metal*alpha,alpha);
    return;
  }
  float alpha = mix(surface.a,1.,solid);
  if (alpha < .004) discard;
  if (part == 2) {
    // Duas faixas de luz acompanham a curvatura do metal, inclusive de perfil.
    vec3 r = reflect(vec3(0,0,-1), N);
    float gleam = .51 + .25*sin(6.*r.y + 3.*r.x) + .17*cos(11.*r.x + r.z);
    vec3 chrome = vec3(1.,.965,.91)*gleam + .28*pow(abs(r.z),8.);
    float mask = max(solid*(1.-smoothstep(.5,1.,surface.a)),smoothstep(.16,.8,turn.y));
    color = vec4(mix(surface.rgb,chrome,mask)*alpha,alpha);
    return;
  }
  float side = 1. - smoothstep(39., 90., abs(depth));
  vec3 light = normalize(vec3(-.56,-.75,.64));
  float diffuse = clamp(.79 + .25*dot(N,light),.52,1.06);
  float shine = pow(max(0., dot(N,normalize(light+vec3(0,0,1)))), 34.);
  // A foto termina um pouco antes da malha no ombro. Onde a cobertura
  // acaba, complete com o pigmento da caixa em vez do fundo do recorte.
  float coverage = mix(1.,smoothstep(.5,.98,surface.a),solid);
  vec3 paint = mix(plastic, surface.rgb, coverage*(1. - side*(away ? 1. : smoothstep(.0,.44,turn.y))));
  paint *= mix(1., diffuse, turn.y);
  paint += (shine*.32 + .05*pow(1.-abs(N.z),3.))*turn.y;
  // A emenda só aparece quando a lateral de fato está voltada à câmera.
  float seam = smoothstep(.10,.55,turn.y)*smoothstep(.08,.55,N.z);
  paint *= 1. - seam*.38*(1. - smoothstep(.5,4.,abs(depth)));
  paint += seam*.09*exp(-abs(depth-6.)*.42);
  color = vec4(clamp(paint,0.,1.)*alpha,alpha);
}`;

// Raio da silhueta a cada 7,5°, a partir do topo e em sentido horário, medido
// nas fotos de 1254 px. O verso está espelhado para casar com a frente.
const silhouettes = [
  [426,428,434,439,441,440,436,432,429,423,424,442,457,468,476,479,
    478,473,465,454,444,436,430,425,423,426,431,437,445,455,465,473,
    478,478,474,466,453,437,419,417,423,426,428,430,431,431,429,426],
  [422,426,431,433,433,431,428,426,423,418,420,440,459,473,481,484,
    483,477,468,458,447,438,429,423,421,422,427,434,443,454,465,475,
    481,483,479,471,459,442,425,424,429,433,436,439,440,440,435,427]
];

// A face plana acomoda o LCD. Arredondamos o ombro até a emenda, com
// 300 pontos de espessura para 930 de largura (aprox. 15 × 48 mm).
function geometry() {
  const data = [], indices = [];
  const count = 192;

  // Interpolação de Catmull-Rom para evitar facetas visíveis no contorno.
  function sample(i) {
    const j = Math.floor(i/4), t = i/4 - j;
    const angle = i/count * 2*Math.PI;
    return silhouettes.flatMap(radii => {
      const [a,b,c,d] = [47,48,49,50].map(k => radii[(j+k) % 48]);
      const radius = b + .5*t*(c-a + t*(2*a-5*b+4*c-d + t*(3*(b-c)+d-a)));
      return [Math.sin(angle)*radius, -Math.cos(angle)*radius];
    });
  }
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const [x,y,u,v] = sample(i);
    const [x1,y1,u1,v1] = sample(i+.08);
    const dx = x1-x + u1-u, dy = y1-y + v1-v, length = Math.hypot(dx,dy);
    return [x,y,u,v,dy/length,-dx/length];
  });
  // Indexe a grade para cada ponto curvo ser calculado apenas uma vez.
  function grid(rows, cols, vertexAt) {
    const start = data.length / 8;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        vertexAt(i, j);
        if (i === cols || j === rows) continue;
        const a = start + j * (cols + 1) + i, b = a + cols + 1;
        indices.push(a, b, b+1, a, b+1, a+1);
      }
    }
  }
  for (const face of [1,-1]) {
    const row = (point, level) => {
      const theta = Math.max(0, level-1) / 16 * Math.PI / 2;
      const flat = face > 0 ? .68 : .81;
      const normal = Math.sin(theta);
      const scale = level ? flat + (1-flat)*normal : 0;
      const [x,y,u,v,nx,ny] = points[point];
      data.push(x*scale, 827 + y*scale, u*scale - 5.016, 827 + v*scale,
        face*150*Math.cos(theta), nx*normal, ny*normal, face*Math.cos(theta));
    };
    grid(17, count, row);
  }
  const countPerFace = indices.length / 2;
  // Alça, fecho e argola ocupam posições um pouco diferentes em cada foto.
  function attach(x, y, ...relief) {
    const u = x - 588.126;
    data.push(u, y, .9944*u - 39.14, 1.0025*y - 1, ...relief);
  }
  // União por baixo da caixa e gancho acima do aro.
  function quad(right, top, bottom) {
    const first = data.length / 8;
    indices.push(first, first+1, first+2, first, first+2, first+3);
    for (const [x,y] of [[500,top],[right,top],[right,bottom],[500,bottom]]) attach(x,y,0,0,0,1);
  }
  quad(894, 104, 199);
  quad(814, 199, 410);
  const ringStart = indices.length;
  // Toro elíptico com seção circular. A foto fornece o reflexo em repouso.
  function ring(i,j) {
    const a = i*Math.PI/56, b = j*Math.PI/8;
    const dx = Math.cos(a), dy = Math.sin(a), dr = Math.cos(b);
    attach(1017.5 + (183 + 20*dr)*dx, 218.4 + (188.5 + 18.5*dr)*dy,
      20*Math.sin(b), dx*dr, dy*dr, Math.sin(b));
  }
  grid(16, 112, ring);
  return { vertices: new Float32Array(data), indices: new Uint16Array(indices), countPerFace, ringStart };
}

function build(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const turn = gl.getUniformLocation(program,'turn');
  const nudge = gl.getUniformLocation(program,'nudge');
  const part = gl.getUniformLocation(program,'part');
  const rear = gl.getUniformLocation(program,'rear');
  const plastic = gl.getUniformLocation(program,'plastic');
  const { vertices, indices, countPerFace, ringStart } = geometry();
  const ringCount = indices.length - ringStart;
  const stride = indices.BYTES_PER_ELEMENT;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const slot of [0,1]) {
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, slot*16);
    gl.enableVertexAttribArray(slot);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const textures = [gl.createTexture(),gl.createTexture()];
  const front = canvas.parentElement.querySelector('.front');
  let finish;
  return (shell, c, s) => {
    if (gl.isContextLost()) return false;
    if (finish !== shell.dataset.color) {
      for (let i = 0; i < 2; i++) {
        const surface = surfaceFor(i);
        if (surface instanceof HTMLImageElement && !surface.naturalWidth) return false;
        gl.bindTexture(gl.TEXTURE_2D, textures[i]);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      const hex = getComputedStyle(shell).getPropertyValue('--base').trim();
      gl.uniform3fv(plastic, hex.match(/\w\w/g).map(pair => parseInt(pair,16)/255));
      finish = shell.dataset.color;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(turn,c,s);
    // O CSS encaixa a frente em um pixel inteiro. Siga a posição aplicada.
    gl.uniform1f(nudge, front.offsetLeft/shell.clientWidth*1254 - 38.874);
    gl.uniform1i(part,0);
    for (let i=0; i<2; i++) {
      gl.uniform1i(rear,i);
      gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.drawElements(gl.TRIANGLES, countPerFace, gl.UNSIGNED_SHORT, i*countPerFace*stride);
    }
    const visible = c < 0 ? 1 : 0;
    gl.uniform1i(part,1);
    gl.uniform1i(rear,visible);
    gl.bindTexture(gl.TEXTURE_2D,textures[visible]);
    gl.drawElementsInstanced(gl.TRIANGLES, 12, gl.UNSIGNED_SHORT, countPerFace*2*stride, Math.abs(c) < .17 ? 17 : 9);
    gl.uniform1i(part,2);
    gl.drawElements(gl.TRIANGLES, ringCount, gl.UNSIGNED_SHORT, ringStart*stride);
    return true;
  };
}

let draw, request, turns = 0, angle = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function prepareRotation(shell) {
  if (draw !== undefined || reduceMotion.matches) return;
  const canvas = shell.querySelector('.turn-view');
  draw = build(canvas);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    draw = null;
  });
  canvas.addEventListener('webglcontextrestored', () => { draw = undefined; });
}

export function rotateShell(shell, reversed) {
  const canvas = shell.querySelector('.turn-view');
  const stage = shell.parentElement;
  const lcd = shell.querySelector('.lcd');
  const target = reversed ? Math.PI : 0;
  const turn = ++turns;
  cancelAnimationFrame(request);

  function finish() {
    angle = target;
    canvas.hidden = true;
    shell.classList.remove('turning');
    stage.style.removeProperty('--shadow-width');
    lcd.style.removeProperty('transform');
    lcd.style.removeProperty('visibility');
  }
  // O Safari só decodifica a foto quando ela aparece. O último quadro fica
  // embaixo dela até lá, senão a sombra da caixa surge sozinha na mesa.
  function settle() {
    finish();
    canvas.hidden = false;
    const photo = shell.querySelector((reversed ? '.back' : '.front') + ' img');
    photo.decode().catch(() => {}).then(() => {
      if (turn !== turns) return;
      request = requestAnimationFrame(() => {
        request = requestAnimationFrame(() => { canvas.hidden = true; });
      });
    });
  }
  if (reduceMotion.matches || angle === target) return finish();
  prepareRotation(shell);
  if (!draw) return finish();
  const size = Math.min(1254, Math.ceil(shell.offsetWidth*Math.max(1.5,devicePixelRatio)));
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const from = angle;
  const duration = 820 * Math.sqrt(Math.abs(target-from)/Math.PI);
  let start;
  function step(now) {
    start ??= now;
    const t = now === undefined ? 0 : Math.min(1, (now-start)/duration);
    angle = t === 1 ? target : from + (target-from)*(.5-.5*Math.cos(t*Math.PI));
    const c = Math.cos(angle), s = Math.abs(Math.sin(angle));
    if (!draw?.(shell, c, s)) return finish();
    if (t === 1) return settle();
    stage.style.setProperty('--shadow-width', Math.hypot(c,.32*s));
    // A matriz continua viva e coplanar à frente durante a rotação.
    lcd.style.visibility = c > 0 ? 'visible' : 'hidden';
    lcd.style.transform = 'translateX(' + s*150/1254*100 + 'cqw) scaleX(' + c + ')';
    request = requestAnimationFrame(step);
  }
  // Desenhe antes de ocultar a foto para não expor a sombra sozinha.
  step();
  if (angle !== target) {
    shell.classList.add('turning');
    canvas.hidden = false;
  }
}
