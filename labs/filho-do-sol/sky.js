import * as T from 'three'
import {
  RoomEnvironment
} from 'three/addons/environments/RoomEnvironment.js'
const V = (...v) => new T.Vector3(...v)
// A abóbada segue a câmera. Os discos aparentes do Sol e do ocultador
// compartilham a mesma direção usada para atenuar a luz direta e a IA.
export function sky(scene, renderer) {
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, .035).texture
  scene.environmentIntensity = .48
  room.dispose();
  pmrem.dispose()
  const key = new T.DirectionalLight(0xffe7bb, 3),
    fill = new T.HemisphereLight(0xceebff, 0xa18282, 1)
  const rim = new T.DirectionalLight(0x9bcaff, 1.5)
  rim.position.set(-30, 45, 55)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    near: 1,
    far: 250,
    left: -85,
    right: 85,
    top: 85,
    bottom: -85
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .025
  const loader = new T.TextureLoader()
  const tex = file => {
    const t = loader.load('../shared/assets/' + file + '.webp')
    t.colorSpace = T.SRGBColorSpace
    return t
  }
  const u = {
    sun: {
      value: V()
    },
    day: {
      value: 1
    },
    zone: {
      value: 0
    },
    cover: {
      value: 0
    },
    time: {
      value: 0
    },
    storm: {
      value: 0
    },
    land: {
      value: tex('earth')
    },
    night: {
      value: tex('earth-night')
    }
  }
  const dome = new T.Mesh(new T.SphereGeometry(2400, 40, 22), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: u,
    vertexShader: `
  varying vec3 d;
  void main(){d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
    fragmentShader: `
  varying vec3 d;
  uniform vec3 sun;
  uniform float day,zone,cover,time,storm;
  uniform sampler2D land,night;
  float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float noise(vec2 p){vec2 f=fract(p),i=floor(p); f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
  float fbm(vec2 p){return noise(p)*.53+noise(p*2.1)*.25+noise(p*4.3)*.135+noise(p*9.1)*.085;}
  void main(){
   vec3 n=normalize(d);
   float ds=length(n-sun),radius=zone==3.?0.36:.04;
   vec2 sky=vec2(atan(n.x,-n.z),asin(n.y));
   vec3 col=vec3(.001,.004,.014);
   if(zone==0.){
    col+=mix(vec3(.81,.54,.31),vec3(.038,.24,.55),smoothstep(-.12,.52,n.y))*day;
    if(n.y>.01){
     float clouds=fbm(n.xz*2./(n.y+.04)+time*.007);
     col=mix(col,vec3(1.13,1.04,.94)*day+.03,smoothstep(.47,.76,clouds)*smoothstep(.01,.18,n.y));
    }
    col=mix(col,col*vec3(.34,.42,.48),storm);
   }
   if(zone!=0.||day<.4){
    vec2 grid=sky*475.;
    float star=hash(floor(grid));
    col+=smoothstep(.988,1.,star)*(1.-smoothstep(.04,.44,length(fract(grid)-.5)))*2.2;
    col+=vec3(.017,.044,.078)*fbm(sky*4.)*(1.-smoothstep(0.,.36,abs(n.y-.28+n.x*.4)));
   }
   if(zone==1.||zone==2.){
    bool orbit=zone==1.;
    vec3 axis=normalize(orbit?vec3(-.22,-1.,-.82):vec3(.36,.12,-1.));
    float r=orbit?0.745:.115;
    float dotp=dot(n,axis);
    float h=dotp*dotp+r*r-1.;
    if(dotp>0.){
     float limb=exp(-abs(h)*(orbit?88.:320.))*smoothstep(0.,orbit?0.16:.045,dotp);
     col+=limb*vec3(.05,.42,1.8);
     if(h>0.){
      vec3 normal=normalize(n*(dotp-sqrt(h))-axis);
      if(orbit)normal=normal.xzy;
      vec2 uv=vec2(.30+atan(normal.x,normal.z)/6.283+sin(time*.002)*.02,.5+asin(normal.y)/3.14159);
      uv.x=fract(uv.x);
      vec3 surface=texture2D(land,uv).rgb;
      float phase=smoothstep(-.3,.36,dot(normal,orbit?vec3(-.78,-.5,.35):vec3(-.9,.2,.5)));
      vec3 lights=texture2D(night,uv).rgb;
      col=mix(lights*2.+vec3(.003,.009,.025),surface*1.4+vec3(.012,.06,.18),phase*day)+limb*vec3(.18,.57,1.5);
     }
    }
   }
   float arc=abs(ds-radius);
   float occult=length(n-normalize(sun+vec3((1.-cover)*radius*2.55,0.,0.)));
   vec3 orange=vec3(1.,.45,.14);
   float visible=cover>0.?1.-smoothstep(radius*.99,radius*1.01,occult):0.;
   if(zone!=0.||day>.25||cover>.01){
    float turb=.5;
    if(zone==3. && arc<.18+radius){
     // Textura em coordenadas da estrela. A rotação da câmera não
     // arrasta a granulação nem as plumas ao longo da superfície.
     vec2 uv=(n-sun).xy/radius;
     float heading=atan(uv.y,uv.x);
     float fine=fbm(uv*82.+vec2(time*.32,-time*.53));
     float convection=fbm(uv*13.+fine*.83+vec2(-time*.08,time*.12));
     turb=smoothstep(.21,.85,convection*.62+fine*.38);
     vec2 radial=vec2(cos(heading),sin(heading));
     float plumes=fbm(radial*16.+ds*8.-time*.46);
     float corona=exp(-arc*(24.+86.*(1.-plumes)));
     col+=vec3(2.,.46,.025)*corona*(.55+plumes*3.);
    }
    col+=orange*(exp(-arc*44.)*turb*3.+.005/(ds*ds+.008))*(.25+.75*day);
    if(ds<radius){
     float limb=1.-smoothstep(radius*.65,radius,ds);
     col=mix(vec3(1.55,.076,.003),vec3(8.,3.2,.55),turb)*(.64+.36*limb);
    }
    float streak=exp(-abs(n.y-sun.y)*310.)*exp(-ds*4.5);
    col+=vec3(.68,.31,.09)*streak*day;
    col=mix(col,vec3(.002,.003,.009),visible);
    col+=orange*exp(-arc*230.)*3.;
   }
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
  }))
  dome.renderOrder = -100
  scene.add(dome, fill, rim, key, key.target)
  scene.fog = new T.FogExp2()
  return (zone, camera, p, day, cover, time, storm) => {
    const mode = {
      orbit: 1,
      moon: 2,
      sun: 3
    } [zone] || 0
    u.zone.value = mode;
    u.day.value = day;
    u.cover.value = cover;
    u.time.value = time;
    u.storm.value = +storm
    u.sun.value.set(mode === 3 ? -.25 : -.48, mode === 1 ? 0.18 : .24, -1).normalize()
    key.position.copy(p).addScaledVector(u.sun.value, 110)
    key.target.position.copy(p)
    key.color.setHex(mode===3 ? 0xffbd73 : mode===2 ? 0xf6f3ee : 0xffe4bd)
    key.intensity = day * (storm ? 2 : 4.2)
    fill.intensity = (mode ? 0.35 : 1.2) * day + .26
    rim.intensity = .54 + day * .71
    scene.environmentIntensity = .18 + .32 * day
    dome.position.copy(camera.position)
    scene.fog.color.set(mode ? 0x0c172a : storm ? 0x788998 : 0xe0d7cc).multiplyScalar(day + .03)
    scene.fog.density = mode ? (mode === 2 ? 0.00048 : .00018) : (storm ? 0.005 : .00235)
  }
}
