import { shadows, surfaceFor } from './carcaca.js?v=5';
import { drawScreen } from './visor.js?v=1';

// A foto continua sendo a superfície em repouso. Só criamos a malha e as
// texturas ao usar o controle de giro. Sem WebGL ou com movimento reduzido, a troca
// de face permanece disponível, sem depender da animação.
const vertex = `#version 300 es
layout(location=0) in vec4 place;
layout(location=1) in vec4 relief;
uniform vec2 turn;
uniform float nudge;
uniform float wide;
uniform vec4 frame;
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
  // O visor ocupa a moldura informada e acompanha a face da frente.
  if (part == 3) {
    edge.xy = mix(frame.xy, frame.zw, place.xy);
    edge.zw = edge.xy - vec2(5.016,0.);
  }
  // As fotos não são espelhos exatos. O contorno passa de uma para a outra.
  float facing = .5 + .5*c;
  vec3 p = vec3(mix(edge.zw,edge.xy,facing), relief.x);
  p.x += nudge*facing;
  p.y -= 627.;
  spot = vec2(edge.x + 588.126, edge.y);
  coord = (rear ? vec2(627. - edge.z, edge.w) : spot)/1254.;
  if (part == 3) coord = place.xy;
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
  // A área da cena vai um pouco além do palco à direita, onde fica a argola.
  gl_Position = vec4(((p.x*c + p.z*s)/627. + 1.)/wide - 1., -p.y/627., (p.x*s - p.z*c)/900., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec3 plastic;
uniform vec2 turn;
uniform highp int part;
uniform bool rear;
uniform bool resting;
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
  if (resting && surface.a < .996) discard;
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
  vec3 light = normalize(vec3(-.56,-.75,.64));
  float diffuse = clamp(.79 + .25*dot(N,light),.52,1.06);
  if (part == 3) {
    color = vec4(surface.rgb*mix(1.,diffuse,turn.y)*surface.a,surface.a);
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

// As sombras de contato acompanham a silhueta do quadro. Os pontos seguem uma
// distribuição normal: o desvio é o mesmo usado na foto em repouso.
const shadowVertex = `#version 300 es
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2.;
  gl_Position = vec4(at*2. - 1., 0., 1.);
}`;
const shadowFragment = `#version 300 es
precision highp float;
uniform sampler2D shape;
uniform float wide;
uniform vec4 spread[2];
uniform vec4 tint[2];
in vec2 at;
out vec4 color;
float cover(vec4 shade) {
  float sum = 0.;
  for (int i=0; i<24; i++) {
    float r = shade.z*sqrt(-2.*log(1. - (float(i)+.5)/24.)), a = float(i)*2.39996;
    vec2 p = vec2(cos(a),sin(a))*r - shade.xy;
    sum += textureLod(shape, at + vec2(p.x/wide,-p.y)/1254., shade.w).a;
  }
  return sum/24.;
}
void main() {
  float near = cover(spread[0])*tint[0].a, far = cover(spread[1])*tint[1].a;
  color = vec4(tint[0].rgb*near + tint[1].rgb*far*(1.-near), near + far*(1.-near));
}`;

// Raio da silhueta a cada 7,5°, a partir do topo e em sentido horário, medido
// nas fotos de 1254 px. O verso está espelhado para casar com a frente.
const silhouettes = [
  [391,393,400,408,415,420,426,426,426,424,431,448,463,472,472,467,
    457,445,430,418,404,396,390,387,386,387,390,396,404,418,430,446,
    458,467,472,472,464,448,431,426,427,427,426,420,410,401,396,391],
  [387,391,397,403,412,421,426,428,426,425,430,448,464,472,472,466,
    458,446,430,418,405,396,390,387,385,387,390,396,406,418,432,446,
    457,467,472,472,464,448,431,426,426,428,425,420,415,408,400,392]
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
      data.push(x*scale, 792 + y*scale, u*scale - 5.016, 792 + v*scale,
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
  // O visor fica rente à face e gira preso a ela.
  const screenStart = indices.length, first = data.length / 8;
  indices.push(first, first+1, first+2, first, first+2, first+3);
  for (const [x,y] of [[0,0],[1,0],[1,1],[0,1]]) data.push(x, y, 0, 0, 150.6, 0, 0, 1);
  return { screenStart, vertices: new Float32Array(data), indices: new Uint16Array(indices), countPerFace, ringStart };
}

function link(gl, sources) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER,sources[0]],[gl.FRAGMENT_SHADER,sources[1]]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function build(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = link(gl, [vertex, fragment]);
  const shade = link(gl, [shadowVertex, shadowFragment]);
  if (!program || !shade) return null;
  const [turn, nudge, wide, frame, part, rear, resting, plastic] = ['turn','nudge','wide','frame','part','rear','resting','plastic']
    .map(name => gl.getUniformLocation(program,name));
  const { vertices, indices, countPerFace, ringStart, screenStart } = geometry();
  const ringCount = screenStart - ringStart;
  const stride = indices.BYTES_PER_ELEMENT;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const slot of [0,1]) {
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 32, slot*16);
    gl.enableVertexAttribArray(slot);
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const textures = [gl.createTexture(),gl.createTexture()];
  const screen = gl.createTexture();
  function upload(texture, source) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  // A silhueta reduzida basta para as sombras, que são sempre difusas.
  const side = 512;
  const silhouette = gl.createTexture(), buffer = gl.createFramebuffer(), depth = gl.createRenderbuffer();
  gl.bindTexture(gl.TEXTURE_2D, silhouette);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, side, side);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, side, side);
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, silhouette, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.useProgram(shade);
  gl.uniform4fv(gl.getUniformLocation(shade,'spread'), shadows.flatMap(({ x, y, blur }) => [x, y, blur, Math.max(0,Math.log2(blur/4))]));
  gl.uniform4fv(gl.getUniformLocation(shade,'tint'), shadows.flatMap(({ color }) => color.map(value => value/255)));
  const shadeWide = gl.getUniformLocation(shade,'wide');

  function toy(c, s, width, height) {
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(turn,c,s);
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
  }

  const front = canvas.parentElement.querySelector('.front');
  let finish, staleScreen, bounds;
  // Com overPhoto, a foto está logo abaixo. A cena cobre só o miolo dela e
  // deixa por conta da foto o contorno e as sombras, que assim não dobram.
  return (shell, c, s, { overPhoto = false, newScreen = false } = {}) => {
    if (gl.isContextLost()) return false;
    gl.useProgram(program);
    // Na resolução da cena, a textura parada é a própria foto, ponto a ponto.
    const look = shell.dataset.color + canvas.height;
    if (finish !== look) {
      for (let i = 0; i < 2; i++) {
        const surface = surfaceFor(i, canvas.height);
        if (!surface) return false;
        upload(textures[i], surface);
      }
      const hex = getComputedStyle(shell).getPropertyValue('--base').trim();
      gl.uniform3fv(plastic, hex.match(/\w\w/g).map(pair => parseInt(pair,16)/255));
      finish = look;
    }
    staleScreen ||= newScreen;
    if (staleScreen && c > 0) {
      const { canvas: image, frame } = drawScreen(canvas);
      upload(screen, image);
      bounds = frame.map(value => value*1254/canvas.height);
      staleScreen = false;
    }
    const extent = canvas.offsetWidth/shell.offsetWidth;
    gl.uniform1f(wide, extent);
    // O CSS encaixa a frente em um pixel inteiro. Siga a posição aplicada.
    const shift = front.offsetLeft/shell.clientWidth*1254 - 38.874;
    gl.uniform1f(nudge, shift);
    if (bounds) gl.uniform4f(frame, bounds[0]-627-shift, bounds[1], bounds[2]-627-shift, bounds[3]);
    gl.uniform1i(resting, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (!overPhoto) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      toy(c, s, side, side);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, silhouette);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.uniform1i(resting, overPhoto);
    toy(c, s, canvas.width, canvas.height);
    gl.enable(gl.BLEND);
    if (c > 0) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(part,3);
      gl.uniform1i(rear,0);
      gl.bindTexture(gl.TEXTURE_2D,screen);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, screenStart*stride);
    }
    if (overPhoto) return true;
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    gl.useProgram(shade);
    gl.uniform1f(shadeWide, extent);
    gl.bindTexture(gl.TEXTURE_2D, silhouette);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
}

let draw, request, angle = 0, screenChanged = false;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// O visor continua funcionando durante o giro. Redesenhe a textura só quando
// o conteúdo dele mudar.
export function refreshScreen() {
  screenChanged = true;
}

function fit(shell, canvas) {
  const scale = Math.min(Math.max(1.5,devicePixelRatio), 1254/shell.offsetWidth);
  const width = Math.round(canvas.offsetWidth*scale), height = Math.round(canvas.offsetHeight*scale);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}

export function prepareRotation(shell) {
  if (draw !== undefined || reduceMotion.matches) return;
  const canvas = shell.querySelector('.turn-view');
  draw = build(canvas);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    draw = null;
  });
  canvas.addEventListener('webglcontextrestored', () => { draw = undefined; });
  // Compile e envie as texturas agora, com a cena ainda invisível.
  fit(shell, canvas);
  draw?.(shell, 1, 0, { newScreen: true });
}

export function rotateShell(shell, reversed) {
  const canvas = shell.querySelector('.turn-view');
  const ground = shell.parentElement.querySelector('.ground');
  const faces = [shell.querySelector('.front'), shell.querySelector('.back')];
  const target = reversed ? Math.PI : 0;
  cancelAnimationFrame(request);

  // Durante o giro, só uma face pode aparecer, e sempre por baixo da cena.
  function reveal(face) {
    for (const each of faces) each.style.visibility = each === face ? 'visible' : 'hidden';
  }
  function finish() {
    angle = target;
    shell.classList.remove('turning');
    ground.style.removeProperty('transform');
    for (const face of faces) face.style.removeProperty('visibility');
  }
  if (reduceMotion.matches || angle === target) return finish();
  prepareRotation(shell);
  if (!draw) return finish();
  fit(shell, canvas);
  const from = angle;
  const duration = 820 * Math.sqrt(Math.abs(target-from)/Math.PI);
  let elapsed = 0, last, overlap = 0;
  function paint(overPhoto = false) {
    const newScreen = screenChanged || (overPhoto && !overlap);
    screenChanged = false;
    return draw?.(shell, Math.cos(angle), Math.abs(Math.sin(angle)), { overPhoto, newScreen });
  }
  // Troque a cena pela foto só depois de as duas coincidirem por dois quadros.
  // O Safari pode atrasar a primeira exibição do WebGL ou da foto, e assim
  // nenhuma das duas trocas deixa o palco vazio.
  function land() {
    if (overlap === 2) return finish();
    if (!overlap) reveal(faces[reversed ? 1 : 0]);
    if (!paint(true)) return finish();
    overlap++;
    request = requestAnimationFrame(land);
  }
  function step(now) {
    // Um quadro atrasado não pode saltar parte do giro.
    elapsed += Math.min(34, now - (last ?? now - 16));
    last = now;
    const t = Math.min(1, elapsed/duration);
    angle = t === 1 ? target : from + (target-from)*(.5-.5*Math.cos(t*Math.PI));
    if (!paint()) return finish();
    ground.style.transform = `scaleX(${Math.hypot(Math.cos(angle),.32*Math.sin(angle))})`;
    reveal(null);
    request = requestAnimationFrame(t === 1 ? land : step);
  }
  function takeOff() {
    if (!paint(true)) return finish();
    overlap++;
    request = requestAnimationFrame(overlap === 2 ? now => { overlap = 0; step(now); } : takeOff);
  }
  shell.classList.add('turning');
  if (from % Math.PI === 0) {
    reveal(faces[reversed ? 0 : 1]);
    takeOff();
  } else {
    // O botão foi tocado no meio do giro: volte de onde está.
    request = requestAnimationFrame(step);
  }
}
