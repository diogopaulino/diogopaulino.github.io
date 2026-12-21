"""Blender 4.3 • blender -b -t 2 -P tests/blender/forest.py"""
from math import cos, sin, pi, exp, sqrt
from mathutils import Vector, Euler, noise
from pathlib import Path
from random import Random
import bpy

ROOT = Path(__file__).resolve().parents[2] / 'labs'
rng = Random(31)
tau = 2 * pi
bpy.ops.wm.read_factory_settings(use_empty=True)


def color(hexcode):
    return [(k / 255) ** 2.2 for k in bytes.fromhex(hexcode)]


class Shape:
    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def grid(self, sides, rings, point, pigment):
        offset = len(self.v)
        base = color(pigment)
        for row in range(rings + 1):
            t = row / rings
            for i in range(sides):
                pos, shade = point(i * tau / sides, t)
                self.v.append(pos)
                self.c.append((*[min(1, max(0, v * shade)) for v in base], 1))
                if row:
                    a = offset + (row - 1) * sides + i
                    b = offset + (row - 1) * sides + (i + 1) % sides
                    self.f.append((a, b, b + sides, a + sides))

    def oval(self, center, radii, pigment, rot=(0, 0, 0), n=10, k=6, taper=0):
        axis = Euler(rot).to_matrix()
        def sample(u, t):
            z = -cos(t * pi)
            r = max(.001, sin(t * pi)) * (1 + z * taper)
            p = Vector((cos(u)*r*radii[0], sin(u)*r*radii[1], z*radii[2]))
            return Vector(center) + axis @ p, .85 + z*.22 + .07*cos(2*u)
        self.grid(n, k, sample, pigment)

    def branch(self, start, end, r0, r1, pigment, n=12):
        v = Vector(end) - Vector(start)
        axis = v.to_track_quat('Z', 'Y').to_matrix()
        def sample(u, t):
            r = (r0*(1-t) + r1*t) * (1 + .045*sin(5*u + t))
            p = Vector((r*cos(u), r*sin(u), 0))
            return Vector(start) + v*t + axis @ p, .95 + .18*cos(7*u + t)
        self.grid(n, 3, sample, pigment)

    def mesh(self, name, origin=(0, 0, 0)):
        geo = bpy.data.meshes.new(name)
        geo.from_pydata(self.v, [], self.f)
        geo.update()
        for poly in geo.polygons:
            poly.use_smooth = True
        attr = geo.color_attributes.new('Tinta', 'BYTE_COLOR', 'POINT')
        attr.data.foreach_set('color', [channel for rgba in self.c for channel in rgba])
        obj = bpy.data.objects.new(name, geo)
        obj.location = origin
        bpy.context.collection.objects.link(obj)
        return obj


def export(path):
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_texcoords=False,
        export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
        export_animations=False, export_cameras=False, export_lights=False, export_yup=True)


# Tronco torcido, caneluras de casca, topo partido e anéis de crescimento.
log = Shape()
def bark(u, t):
    r = (.125 + .12 * (1 - t)**4) * (1 + .07*sin(10*u + 2*t) + .05*cos(6*u - t))
    return (r*cos(u) - .07*sin(t*pi), r*sin(u), -.095 + t*(.9 + .012*cos(7*u))), .72+.28*cos(17*u + t) + t*.2
log.grid(42, 8, bark, '764936')
log.grid(32, 9, lambda u,t: ((.13*(1-t)*cos(u),.13*(1-t)*sin(u),.805+.008*cos(7*u)*(1-t)),.89+.22*cos(32*t)), 'ad7442')
log.branch((-.04,0,.51),(.37,.025,.73),.085,.035,'6f4125')
log.branch((-.06,.01,.31),(-.34,.04,.49),.065,.018,'8e5b34')
for side in [-1,1]:
    for k in range(5):
        a = tau*k/5
        log.oval((side*.32 + .07*cos(a),.04+.065*sin(a),.49 if side<0 else .73),
                 (.045,.022,.10),rng.choice(['809947','6e8739','a8b54c']),(.62*sin(a),.95*cos(a),a),7,4,-.4)
for i in range(14):
    a = tau*i/14
    r = .165 + rng.random()*.11
    log.oval((r*cos(a),r*sin(a),.015),(.12,.11,.105),rng.choice(['576231','759041','465833']),n=7,k=4)
for x, y, z, r in [(-.25,-.18,.23,.10),(-.12,-.29,.16,.065),(.20,-.22,.115,.055)]:
    log.branch((x,y,-.02),(x,y,z),r*.4,r*.21,'efd5ac',8)
    log.oval((x,y,z),(r,r,r*.64),'c54d23',taper=-.35)
    for k in range(5):
        a=k*tau/5
        log.oval((x+.58*r*cos(a),y+.58*r*sin(a),z+.45*r),(.115*r,.115*r,.075*r),'ffe3ac',n=6,k=3)
log.mesh('Mata')

# Coruja em três peças móveis. Coordenadas locais com pivôs no apoio e no pescoço.
feathers = ['b16737','85401f','ce8950','672d19']
body = Shape()
body.oval((0,.02,.25),(.225,.18,.285),'915332',n=20,k=13)
body.oval((0,-.082,.25),(.184,.117,.226),'ffcc8a',n=18,k=10)
for row in range(4):
    for col in range(5-row%2):
        x=(col-2+.5*(row%2))*.05
        z=.14+row*.057
        y=-.083-.117*sqrt(max(0,1-(x/.184)**2-((z-.25)/.226)**2))
        body.oval((x,y,z),(.018,.007,.023),rng.choice(feathers),(.1, -x*1.8, 0),6,4,.24)
for s in [-1,1]:
    body.oval((s*.18,.02,.245),(.088,.14,.207),'693821',(-.47,s*.18,0),12,8)
    for j in range(6):
        body.oval((s*(.189+j*.012),-.063+j*.025,.248-j*.012),(.021,.046,.14),feathers[j%4],(-.53,s*.07,0),8,4,.28)
    for j in [-1,0,1]:
        body.oval((s*.079+j*.03,-.084,.025),(.018,.057,.024),'e9952b',(.2,0,j*.21),7,4)
body.mesh('Plumagem',(0,0,.803))

face = Shape()
eyes = Shape()
face.oval((0,.004,.123),(.272,.211,.224),'854325',n=24,k=14)
for s in [-1,1]:
    face.oval((s*.193,.035,.274),(.063,.07,.137),'65331f',(-.25,s*.44,0),9,6,-.65)
    face.oval((s*.112,-.143,.107),(.145,.081,.16),'e2a461',n=18,k=11)
    face.oval((s*.113,-.17,.103),(.132,.07,.145),'ffe0a1',n=16,k=10)
    face.oval((s*.115,-.226,.213),(.138,.034,.034),'6e351a',(.04,-s*.24,0),12,6)
    for j in range(3):
        face.oval((s*(.035+j*.034),-.139+j*.008,.27+j*.013),(.018,.015,.044),'ffc98a',(-.65,s*.33,0),6,4)
    # Os anéis da íris preservam os reflexos durante o piscar.
    for y,r,d,pigment in [(-.214,.099,.055,'31190e'),(-.231,.085,.048,'f29111'),(-.245,.071,.044,'ffbd2d'),(-.269,.055,.035,'130f15')]:
        eyes.oval((s*.112,y,0),(r,d,r),pigment,n=17,k=10)
    eyes.oval((s*.112-.016,-.302,.023),(.016,.008,.016),'ffffff',n=8,k=5)
    eyes.oval((s*.112+.023,-.302,-.007),(.006,.004,.006),'ffedcc',n=6,k=4)
face.oval((0,-.237,.053),(.036,.046,.067),'ff991e',(-.24,0,0),10,6,.55)
face.mesh('Cabeca',(0,0,1.187))
eyes.mesh('Olhos',(0,0,1.30))
export(ROOT / 'shared/assets/coruja.glb')

# Dois satélites de Marte, com dimensões relativas inspiradas nos três eixos
# aproximados e uma cavidade maior, inspirada em Stickney, em Fobos.
bpy.ops.wm.read_factory_settings(use_empty=True)
for i,(name,scale) in enumerate([('phobos',(1.205,1,.835)),('deimos',(1.22,.98,.85))]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1)
    obj=bpy.context.object
    obj.name=name
    craters=[(Vector((.35,-.9,.2)).normalized(),.38 if not i else .18)]
    for _ in range(22):
        craters.append((Vector([rng.uniform(-1,1) for _ in range(3)]).normalized(),rng.uniform(.07,.155)))
    for vertex in obj.data.vertices:
        v = vertex.co.normalized()
        r=1+.088*noise.fractal(v*1.7+Vector((0,3*i,0)),.7,2.1,4)
        for center,size in craters:
            d=(v-center).length/size
            r += size*(.08*exp(-((d-.92)**2)*50)-.5*exp(-d*d*2.5))
        vertex.co=tuple(v[j]*scale[j]*r for j in range(3))
    for f in obj.data.polygons:
        f.use_smooth=True
export(ROOT / 'orbis/assets/marte.glb')
