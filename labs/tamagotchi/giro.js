import { surfaceFor } from './carcaca.js?v=2';

// A foto continua sendo a superfície em repouso. Só criamos a malha e as
// texturas ao usar o controle de giro. Sem WebGL ou com movimento reduzido, a troca
// de face permanece disponível, sem depender da animação.
const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform vec2 turn;
uniform highp int part;
out vec2 coord;
out vec3 n;
out float depth;
void main() {
  float c = turn.x, s = turn.y;
  vec3 p = point;
  if (part > 0) p.x += 19. * (1. + c);
  if (part == 1) {
    // A lingueta e o fecho são recortes finos presos ao eixo.
    p.z = (float(gl_InstanceID) - 4.) * 3.4;
    // Fecho e argola compartilham o pivô. A largura mínima do fecho
    // mantém os elos visíveis no instante em que a caixa fica de perfil.
    float projection = (c < 0. ? -1. : 1.) * max(.16, abs(c));
    p.x += 115.*(c/projection - 1.);
    c = projection;
  }
  coord = uv;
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
in vec2 coord;
in vec3 n;
in float depth;
out vec4 color;
void main() {
  vec4 surface = texture(photo, coord);
  vec3 N = normalize(n);
  if (part == 1) {
    if (surface.a < .48) discard;
    // O anel é modelado à parte. Mantemos o pequeno elo que o atravessa.
    vec2 p = coord*1254.;
    if (p.x > 806. && p.y < 202. && depth < 11.) discard;
    float edge = 1. - step(13.,abs(depth));
    vec3 ferrule = mix(vec3(.55,.52,.48), texture(photo,vec2(.44,.312)).rgb,step(309.,p.y));
    color = vec4(mix(surface.rgb,ferrule,edge)*(.93+.07*cos(depth*.32)),1.);
    return;
  }
  if (part == 2) {
    // Duas faixas de luz acompanham a curvatura do metal, inclusive de perfil.
    vec3 r = reflect(vec3(0,0,-1), N);
    float gleam = .51 + .25*sin(6.*r.y + 3.*r.x) + .17*cos(11.*r.x + r.z);
    vec3 chrome = vec3(1.,.965,.91)*gleam + .28*pow(abs(r.z),8.);
    float mask = max(1.-smoothstep(.5,1.,surface.a),smoothstep(.16,.8,turn.y));
    color = vec4(mix(surface.rgb,chrome,mask),1.);
    return;
  }
  float side = 1. - smoothstep(39., 90., abs(depth));
  vec3 light = normalize(vec3(-.56,-.75,.64));
  float diffuse = clamp(.79 + .25*dot(N,light),.52,1.06);
  float shine = pow(max(0., dot(N,normalize(light+vec3(0,0,1)))), 34.);
  vec3 paint = mix(surface.rgb, plastic, side*smoothstep(.0,.44,turn.y));
  paint *= mix(1., diffuse, max(side, turn.y));
  paint += (shine*.44 + .08*pow(1.-abs(N.z),3.))*turn.y;
  // Vinco rebaixado e as duas arestas polidas do encaixe das tampas.
  paint *= .32 + .68*smoothstep(1.,5.,abs(depth));
  paint += .12*exp(-abs(depth-7.)*.42);
  color = vec4(paint,1.);
}`;

// Meia silhueta em coordenadas da foto de 1254 px, do topo à base.
// A face plana acomoda o LCD. Arredondamos o ombro até a emenda, com
// 300 pontos de espessura para 930 de largura (aprox. 15 × 48 mm).
function geometry() {
  const edge = [[0,402],[56,403],[112,408],[168,421],[221,444],[268,478],
    [309,518],[344,563],[372,612],[392,665],[410,717],[439,769],[458,827],
    [465,888],[460,950],[443,1010],[415,1067],[376,1116],[330,1157],
    [277,1188],[222,1212],[167,1231],[112,1243],[56,1249],[0,1250]];
  const outline = edge.concat(edge.slice(1,-1).reverse().map(([x,y]) => [-x,y]));
  const data = [];
  const count = outline.length;
  const at = i => outline[(i + count) % count];

  // Interpolação de Catmull-Rom para evitar facetas visíveis no contorno.
  function sample(i) {
    const j = Math.floor(i), t = i - j;
    return [0,1].map(k => {
      const [a,b,c,d] = [at(j-1)[k], at(j)[k], at(j+1)[k], at(j+2)[k]];
      return b + .5*t*(c-a + t*(2*a-5*b+4*c-d + t*(3*(b-c)+d-a)));
    });
  }
  const points = Array.from({ length: count * 4 }, (_, i) => {
    const [x,y] = sample(i/4);
    const [x1,y1] = sample(i/4+.02);
    const length = Math.hypot(x1-x,y1-y);
    return [x,y,(y1-y)/length,(x-x1)/length];
  });
  points.push(points[0]);
  for (const face of [1,-1]) {
    const row = (point, level) => {
      const theta = Math.max(0, level-1) / 16 * Math.PI / 2;
      const flat = face > 0 ? .68 : .81;
      const radius = level ? flat + (1-flat)*Math.sin(theta) : 0;
      const [x,y,nx,ny] = points[point];
      const normal = Math.sin(theta);
      const u = x*radius, v = 827 + (y-827)*radius;
      data.push(u, v-627, face*150*Math.cos(theta),
        nx*normal, ny*normal, face*Math.cos(theta),
        ((face > 0 ? 588 : 632) + u*face)/1254, v/1254);
    };
    for (let j=0; j<17; j++) {
      for (let i=0; i<count*4; i++) {
        row(i,j); row(i,j+1); row(i+1,j+1);
        row(i,j); row(i+1,j+1); row(i+1,j);
      }
    }
  }
  const countPerFace = data.length/16;
  // União por baixo da caixa e gancho acima do aro.
  function quad(right, top, bottom) {
    for (const [x,y] of [[500,top],[right,top],[right,bottom],[500,top],[right,bottom],[500,bottom]]) {
      data.push(x-627, y-627, 0, 0,0,1, x/1254,y/1254);
    }
  }
  quad(894, 104, 199);
  quad(814, 199, 410);
  const ringStart = data.length/8;
  // Toro elíptico com seção circular. A foto fornece o reflexo em repouso.
  function ring(i,j) {
    const a = i*Math.PI/56, b = j*Math.PI/8;
    const dx = Math.cos(a), dy = Math.sin(a), dr = Math.cos(b);
    const x = 1018 + (182 + 20*dr)*dx, y = 217 + (187 + 21*dr)*dy;
    data.push(x-627,y-627,21*Math.sin(b), dx*dr,dy*dr,Math.sin(b), x/1254,y/1254);
  }
  for (let i=0; i<112; i++) {
    for (let j=0; j<16; j++) {
      ring(i,j); ring(i+1,j); ring(i,j+1);
      ring(i+1,j+1); ring(i,j+1); ring(i+1,j);
    }
  }
  return { vertices: new Float32Array(data), countPerFace, ringStart };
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
  const part = gl.getUniformLocation(program,'part');
  const plastic = gl.getUniformLocation(program,'plastic');
  const { vertices, countPerFace, ringStart } = geometry();
  const ringCount = vertices.length/8 - ringStart;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const [slot, size, start] of [[0,3,0],[1,3,12],[2,2,24]]) {
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 32, start);
    gl.enableVertexAttribArray(slot);
  }
  gl.enable(gl.DEPTH_TEST);
  const textures = [gl.createTexture(),gl.createTexture()];
  let finish;
  return (shell, c, s) => {
    if (gl.isContextLost()) return false;
    if (finish !== shell.dataset.color) {
      for (let i = 0; i < 2; i++) {
        const surface = surfaceFor(i);
        if (surface instanceof HTMLImageElement && !surface.naturalWidth) return false;
        gl.bindTexture(gl.TEXTURE_2D, textures[i]);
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
    gl.uniform1i(part,0);
    for (let i=0; i<2; i++) {
      gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.drawArrays(gl.TRIANGLES,i*countPerFace,countPerFace);
    }
    gl.uniform1i(part,1);
    gl.bindTexture(gl.TEXTURE_2D,textures[0]);
    gl.drawArraysInstanced(gl.TRIANGLES,countPerFace*2,12,9);
    gl.uniform1i(part,2);
    gl.drawArrays(gl.TRIANGLES,ringStart,ringCount);
    return true;
  };
}

let draw, request, angle = 0;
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
  cancelAnimationFrame(request);

  function finish() {
    angle = target;
    canvas.hidden = true;
    shell.classList.remove('turning');
    stage.style.removeProperty('--shadow-width');
    lcd.style.removeProperty('transform');
    lcd.style.removeProperty('visibility');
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
    const t = Math.min(1,(now-start)/duration);
    angle = from + (target-from)*(.5-.5*Math.cos(t*Math.PI));
    const c = Math.cos(angle), s = Math.sin(angle);
    if (t === 1 || !draw?.(shell, c, s)) return finish();
    stage.style.setProperty('--shadow-width', Math.hypot(c,.32*s));
    // A matriz continua viva e coplanar à frente durante a rotação.
    lcd.style.visibility = c > .05 ? 'visible' : 'hidden';
    lcd.style.transform = 'translateX(' + s*150/1254*100 + 'cqw) scaleX(' + c + ')';
    request = requestAnimationFrame(step);
  }
  shell.classList.add('turning');
  canvas.hidden = false;
  request = requestAnimationFrame(step);
}
