"""Sala brasileira de 1986 em volta da mesa. Metros, z para cima, centro da mesa em (0, 0) e tampo em z = 0,78."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix
W=os.path.dirname(os.path.abspath(__file__)); PH=W+'/ph/'; ART=W+'/art/'
X0,X1,Y0,Y1,ZC=-2.55,2.65,-2.35,2.35,2.72
TOP=.78
QUINTAL=5.

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(o,parent=None):
    bpy.context.scene.collection.objects.link(o); o.parent=parent; return o

def img(path,data=False):
    i=bpy.data.images.load(path,check_existing=True)
    if data: i.colorspace_settings.name='Non-Color'
    return i

def mat(name,tex=None,color=(1,1,1),rough=.5,scale=1.,metal=0,image=None,spec=.5,alpha=False,coat=0,bump=1.,tint=None,trans=0,ior=1.45):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Specular IOR Level'].default_value=spec; b.inputs['Coat Weight'].default_value=coat; b.inputs['Transmission Weight'].default_value=trans; b.inputs['IOR'].default_value=ior
    def tx(p,data):
        t=n.new('ShaderNodeTexImage'); t.image=img(p,data)
        if scale!=1:
            mp=n.new('ShaderNodeMapping'); uv=n.new('ShaderNodeUVMap'); uv.uv_map='UVMap'; mp.inputs['Scale'].default_value=(scale,scale,1); l.new(uv.outputs[0],mp.inputs[0]); l.new(mp.outputs[0],t.inputs[0])
        return t
    if tex:
        c=tx(PH+f'tex/{tex}_diff.jpg',False)
        if tint:
            mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; l.new(c.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*tint,1); l.new(mx.outputs[2],b.inputs['Base Color']); m['tint']=tint
        else: l.new(c.outputs[0],b.inputs['Base Color'])
        r=tx(PH+f'tex/{tex}_rough.jpg',True); l.new(r.outputs[0],b.inputs['Roughness'])
        nm=tx(PH+f'tex/{tex}_nor.jpg',True); k=n.new('ShaderNodeNormalMap'); k.uv_map='UVMap'; k.inputs[0].default_value=bump; l.new(nm.outputs[0],k.inputs[1]); l.new(k.outputs[0],b.inputs['Normal'])
        m['pbr']=tex; m['escala']=scale
    if image:
        c=tx(image,False); l.new(c.outputs[0],b.inputs['Base Color'])
        if alpha: l.new(c.outputs[1],b.inputs['Alpha'])
    return m

def boxuv(me,s=1.):
    """Projeção cúbica em metros: textura com a mesma escala em toda a marcenaria, com o veio no eixo maior."""
    uv=me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    dims=[max(v.co[i] for v in me.vertices)-min(v.co[i] for v in me.vertices) for i in range(3)]; long=dims.index(max(dims))
    for p in me.polygons:
        a=max(range(3),key=lambda i:abs(p.normal[i])); ax=[i for i in range(3) if i!=a]
        if ax[1]==long: ax=ax[::-1]
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv=(c[ax[0]]*s,c[ax[1]]*s)

def smooth(me,angle=None):
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if angle: me.set_sharp_from_angle(angle=angle)

def box(name,c,s,m,bev=.004,rot=(0,0,0),uv=1.,seg=2,parent=None):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bev,min(s)*.45),segments=seg,profile=.7,affect='EDGES')
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); boxuv(me,uv); o=bpy.data.objects.new(name,me); me.materials.append(m)
    if bev: smooth(me,.6)
    o.location=c; o.rotation_euler=rot; return link(o,parent)

def plane(name,pts,m,uvs=((0,0),(1,0),(1,1),(0,1))):
    me=bpy.data.meshes.new(name); me.from_pydata(pts,[],[tuple(range(len(pts)))]); u=me.uv_layers.new(name='UVMap')
    for i,q in enumerate(uvs): u.data[i].uv=q
    me.materials.append(m); return link(bpy.data.objects.new(name,me))

def sheet(name,nx,ny,fn,uvfn,m):
    """Malha regular (nx por ny) com posição e UV dados por função de (i, j)."""
    vs=[fn(i,j) for j in range(ny+1) for i in range(nx+1)]; fs=[]
    for j in range(ny):
        for i in range(nx): q=j*(nx+1)+i; fs.append((q,q+1,q+nx+2,q+nx+1))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); u=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices: v=me.loops[li].vertex_index; u.data[li].uv=uvfn(v%(nx+1),v//(nx+1))
    smooth(me); me.materials.append(m); return link(bpy.data.objects.new(name,me))

def lathe(name,prof,m,seg=48,loc=(0,0,0),flute=None,uv=1.,sharp=.7):
    vs=[];fs=[]
    for j,(r,z) in enumerate(prof):
        for i in range(seg):
            t=i/seg*2*math.pi; k=flute(t,z) if flute else 1; vs.append((r*k*math.cos(t),r*k*math.sin(t),z))
    for j in range(len(prof)-1):
        for i in range(seg): fs.append((j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); u=me.uv_layers.new(name='UVMap'); L=0; acc=[0]
    for a,b in zip(prof,prof[1:]): L+=math.hypot(a[0]-b[0],a[1]-b[1]); acc.append(L)
    for f,p in enumerate(me.polygons):
        j=f//seg;i=f%seg
        for li,(ii,jj) in zip(p.loop_indices,((i,j),(i+1,j),(i+1,j+1),(i,j+1))): u.data[li].uv=(ii/seg*uv*2,acc[jj]*uv*4)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    smooth(me,sharp); me.materials.append(m)
    o=bpy.data.objects.new(name,me); o.location=loc; return link(o)

def rod(name,r,L,loc,rot,m,seg=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=L,location=loc,rotation=rot,vertices=seg); o=bpy.context.object; o.name=name; o.data.materials.append(m); o.data.uv_layers[0].name='UVMap'; smooth(o.data,.8); return o

def model(name,loc,rot=0,scale=1.,only=None,dec=None,swap=None):
    pre=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=PH+f'{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in pre]
    root=bpy.data.objects.new(name+'_raiz',None); link(root); keep=[]
    for o in new:
        if o.type=='MESH' and only and o.name.split('.')[0] not in only: bpy.data.objects.remove(o); continue
        keep.append(o)
    for o in keep:
        if o.parent is None: o.parent=root
        if o.type!='MESH': continue
        if o.data.uv_layers: o.data.uv_layers[0].name='UVMap'
        ratio=next((v for k,v in (dec or {}).items() if k in o.name),None)
        if ratio: o.modifiers.new('d','DECIMATE').ratio=ratio
        if swap:
            for s in o.material_slots:
                for nd in s.material.node_tree.nodes:
                    if nd.type=='TEX_IMAGE' and '_diff' in nd.image.name: nd.image=img(swap)
    root.location=loc; root.rotation_euler=(0,0,math.radians(rot)); root.scale=(scale,)*3; return root

def build():
    reset(); random.seed(5)
    floor=mat('piso','diagonal_parquet',tint=(.80,.62,.48)); wall=mat('parede','beige_wall_001',tint=(1.22,1.16,.95)); ceil=mat('teto','beige_wall_001',tint=(1.4,1.4,1.34))
    wood=mat('imbuia','rosewood_veneer1',tint=(.62,.5,.42),bump=.5); dark=mat('jacaranda','wood_table_001',tint=(.8,.72,.66),bump=.5); pine=mat('pinho','oak_wood_planks',tint=(.95,.85,.7))
    white=mat('esmalte',color=(.78,.76,.69),rough=.38); clay=mat('barro','painted_plaster_wall',tint=(.78,.34,.18),bump=.6); metal=mat('inox',color=(.75,.74,.72),rough=.22,metal=1); black=mat('ferro',color=(.03,.03,.032),rough=.42)
    k=.62
    plane('piso',[(X0,Y0,0),(X1,Y0,0),(X1,Y1,0),(X0,Y1,0)],floor,[(X0*k,Y0*k),(X1*k,Y0*k),(X1*k,Y1*k),(X0*k,Y1*k)])
    plane('teto',[(X0,Y1,ZC),(X1,Y1,ZC),(X1,Y0,ZC),(X0,Y0,ZC)],ceil,[(0,0),(3,0),(3,3),(0,3)])
    def wallrect(n,o,du,u0,u1,z0,z1,m=wall):
        o=Vector(o);du=Vector(du); p=[o+du*u0+Vector((0,0,z0)),o+du*u1+Vector((0,0,z0)),o+du*u1+Vector((0,0,z1)),o+du*u0+Vector((0,0,z1))]
        return plane(n,p,m,[(u0*.6,z0*.6),(u1*.6,z0*.6),(u1*.6,z1*.6),(u0*.6,z1*.6)])
    L=X1-X0; D=Y1-Y0
    wallrect('par_fundo',(X0,Y1,0),(1,0,0),0,L,0,ZC); wallrect('par_frente',(X1,Y0,0),(-1,0,0),0,L,0,ZC)
    # parede esquerda com a janela (u = y − Y0)
    wy0,wy1,wz0,wz1=1.0,3.45,.92,2.18; o=(X0,Y0,0); du=(0,1,0)
    for n,a in (('pe1',(0,wy0,0,ZC)),('pe2',(wy1,D,0,ZC)),('pe3',(wy0,wy1,0,wz0)),('pe4',(wy0,wy1,wz1,ZC))): wallrect('par_'+n,o,du,*a)
    ya,yb=Y0+wy0,Y0+wy1; dp=.16; ym=(ya+yb)/2; zm=(wz0+wz1)/2; yl=yb-ya; zl=wz1-wz0
    stone=mat('marmorite','terrazzo_tiles',tint=(1.1,1,.9),scale=2)
    box('peitoril',(X0-dp/2+.03,ym,wz0-.015),(dp+.09,yl+.08,.035),stone,.005); box('verga',(X0-dp/2,ym,wz1+.015),(dp,yl,.03),white,.005)
    for s in (-1,1): box('ombreira',(X0-dp/2,ym+s*(yl/2+.015),zm),(dp,.03,zl),white,.005)
    # caixilho de quatro folhas com bandeira
    fx=X0-.09
    for i in range(5): box('montante',(fx,ya+yl*i/4,zm),(.045,.05,zl),white,.006)
    for z in (wz0+.025,wz1-.36,wz1-.025): box('travessa',(fx,ym,z),(.044,yl,.048),white,.006)
    for i in range(4): box('pinasio',(fx,ya+yl*(i+.5)/4,wz0+.46),(.028,yl/4-.05,.022),white,.004)
    for s in (-1,1): box('guarnicao',(X0+.012,ym+s*(yl/2+.05),zm),(.024,.08,zl+.18),white,.006)
    box('guarnicao',(X0+.012,ym,wz1+.05),(.024,yl+.18,.08),white,.006)
    # cortina de algodão recolhida nos lados
    cloth=mat('algodao','fabric_pattern_05',tint=(1.7,1.62,1.62),scale=1.6,bump=.5)
    def curtain(n,y0,y1,z0,z1,folds):
        nx,nz=folds*8,14; r=random.Random(n); ph=[r.uniform(-.5,.5) for _ in range(folds+1)]
        def pos(i,j):
            t=j/nz;u=i/nx;w=u*folds*2*math.pi; amp=.018+.03*t
            return (X0+.085+amp*math.sin(w+ph[int(u*folds)%len(ph)]*.6)+.008*math.sin(9*t+5*u),y0+(y1-y0)*(u+.012*math.sin(w*.5+2)*t),z1+(z0-z1)*t)
        sheet('cortina',nx,nz,pos,lambda i,j:(i/nx*folds*.16,(z1+(z0-z1)*j/nz)*.8),cloth)
    curtain(1,ya-.30,ya+.20,.12,wz1+.16,7); curtain(2,yb-.20,yb+.30,.12,wz1+.16,7)
    rod('varao',.013,yl+.85,(X0+.085,ym,wz1+.18),(math.pi/2,0,0),dark)
    for s in (-1,1): lathe('ponteira',[(0,-.02),(.02,-.012),(.026,.004),(.02,.02),(0,.03)],dark,20,(X0+.085,ym+s*((yl+.85)/2+.01),wz1+.18))
    cobogo(wallrect,D)
    # rodapé e lambri
    xm=(X0+X1)/2
    for c,s in (((xm,Y1-.009,.05),(L,.018,.1)),((X0+.009,0,.05),(.018,D,.1)),((X1-.009,0,.05),(.018,D,.1)),((xm,Y0+.009,.05),(L,.018,.1))): box('rodape',c,s,wood,.006)
    q=int(L/.1155)
    for i in range(q): box('lambri',(X0+(i+.5)*L/q,Y1-.012,.56),(L/q-.004,.020,.92),wood,.005,seg=1)
    box('arremate',(xm,Y1-.018,1.035),(L,.042,.034),wood,.008)
    # porta na parede da frente
    box('porta',(-1.4,Y0+.02,1.03),(.8,.04,2.06),wood,.006)
    for z in (.55,1.5): box('almofada',(-1.4,Y0+.045,z),(.56,.02,.8),wood,.012)
    for s in (-1,1): box('batente',(-1.4+.44*s,Y0+.03,1.06),(.07,.06,2.14),wood,.006)
    box('batente',(-1.4,Y0+.03,2.1),(.95,.06,.07),wood,.006); lathe('macaneta',[(0,0),(.026,.004),(.03,.02),(.022,.036),(0,.042)],metal,24,(-1.07,Y0+.05,1.02)).rotation_euler=(-math.pi/2,0,0)
    # estante baixa, TV e companhia
    model('modern_wooden_cabinet',(.15,2.02,0)); ch=.683
    model('Television_01',(.18,2.0,ch),0,1.12,swap=ART+'tv.jpg'); crochet((.18,1.985,ch+.518),.23)
    for s in (-1,1):
        t=math.radians(28*s); ln=.52; rod('antena',.0032,ln,(.18+math.sin(t)*ln/2,2.06,ch+.545+math.cos(t)*ln/2),(0,t,0),metal,8)
    box('antena_base',(.18,2.06,ch+.535),(.09,.055,.032),black,.01)
    model('boombox',(-.72,2.02,ch),6,.82); model('jug_01',(1.12,2.03,ch),200,.95); model('potted_plant_04',(.78,1.98,ch),30,1.05)
    model('wall_clock',(1.72,Y1-.002,1.86),0,1.05,swap=ART+'relogio.jpg')
    def flat(n,file,cx,cz,w,h,y=Y1-.004,rot=0,al=True):
        m=mat(n,image=ART+file,rough=.85,alpha=al,spec=.2); c,s=math.cos(rot),math.sin(rot)
        plane(n,[(cx+u*c-v*s,y-(.012 if u>0 and al else 0),cz+u*s+v*c) for u,v in ((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2))],m)
    flat('flamula0','flamula0.png',-1.02,1.93,.74,.37,rot=-.07); flat('flamula1','flamula1.png',-1.05,1.50,.74,.37,rot=.05); flat('flamula2','flamula2.png',-.30,1.98,.66,.33,rot=-.03)
    box('quadro',(.86,Y1-.014,1.72),(.545,.028,.715),dark,.008); flat('regras','regras.png',.86,1.72,.465,.62,y=Y1-.0295,al=False)
    flat('calendario','calendario.png',2.22,1.66,.36,.54,y=Y1-.006,al=False); box('regua',(2.22,Y1-.008,1.93),(.37,.012,.018),metal,.003)
    filtro(2.22,1.93,clay)
    model('vintage_day_bed',(2.18,-.62,0),-90); model('throw_pillows_01',(2.12,-.2,.44),-80,.72)
    model('mid_century_lounge_chair',(-1.72,1.42,0),42,.95)
    model('potted_plant_02',(-2.12,.45,0),20,1.15,dec=dict(dirt=.03,pot=.5)); model('potted_plant_01',(-2.2,2.0,0),0,1.12,dec=dict(leaves=.16,pebbles=.03,stem=.12,pot=.2))
    model('football',(-1.55,-.62,0),70,only=('football_inflated',)); model('painted_wooden_chair_01',(-1.75,-1.35,0),205)
    sx,sy=1.42,.42; model('wooden_stool_01',(sx,sy,0),15,1.08); st=.475
    copo(sx-.05,sy-.07,st); lata(sx+.07,sy+.05,st,metal)
    cavaletes(pine)
    model('modern_ceiling_lamp_01',(0,0,ZC-1.17*.8),0,.8)
    exterior()

def cobogo(wallrect,D):
    c0,c1=2.75,4.15
    for i,a in enumerate(((0,D-c1,0,ZC),(D-c0,D,0,ZC),(D-c1,D-c0,2.36,ZC),(D-c1,D-c0,0,.26))): wallrect('par_d%d'%i,(X1,Y1,0),(0,-1,0),*a)
    m=mat('cobogo','painted_plaster_wall',tint=(.95,.88,.74),bump=.5)
    n=7;h=(c1-c0)/n; nz=round(2.10/h); hz=2.10/nz; d=.075; t=.016; bm=bmesh.new()
    def ring(outer,inner):
        k=len(outer); a,b,c,e=[[bm.verts.new((sx*d/2,p[0],p[1])) for p in pts] for sx in (-1,1) for pts in (outer,inner)]
        for i in range(k):
            j=(i+1)%k
            for q in ((a[i],a[j],b[j],b[i]),(c[i],e[i],e[j],c[j]),(a[i],c[i],c[j],a[j]),(b[i],b[j],e[j],e[i])): bm.faces.new(q)
    S=[(-h/2,-hz/2),(h/2,-hz/2),(h/2,hz/2),(-h/2,hz/2)]; ring(S,[(p[0]*(1-2*t/h),p[1]*(1-2*t/hz)) for p in S])
    # folha: dois arcos de canto a canto, espessura constante para dentro
    leaf=[(-h/2+t*.6+(h-1.2*t)*math.cos(q/16*math.pi/2),-hz/2+t*.6+(hz-1.2*t)*math.sin(q/16*math.pi/2)) for q in range(17)]
    leaf+=[(h/2-t*.6-(h-1.2*t)*math.cos(q/16*math.pi/2),hz/2-t*.6-(hz-1.2*t)*math.sin(q/16*math.pi/2)) for q in range(1,16)]
    inner=[]
    for x,y in leaf: l=math.hypot(x,y) or 1; f=max(0,1-t/l*1.15); inner.append((x*f,y*f))
    ring(leaf,inner)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('cobogo'); bm.to_mesh(me); bm.free(); boxuv(me,2); smooth(me,.6); me.materials.append(m)
    for i in range(n):
        for j in range(nz):
            q=bpy.data.objects.new('cobogo',me); q.location=(X1+.03,Y0+c0+h*(i+.5),.26+hz*(j+.5)); q.rotation_euler=(0,0,math.pi if (i+j)%2 else 0); link(q)

def crochet(loc,R):
    """Toalhinha de crochê: roseta recortada em rodas de pontos, com caimento na borda da TV."""
    from PIL import Image, ImageDraw
    p=ART+'croche.png'
    if not os.path.exists(p):
        S=1024; im=Image.new('RGBA',(S,S),(246,240,224,0)); d=ImageDraw.Draw(im); c=S/2; col=(246,240,224,255)
        for r in (30,70,120,185,250,320,390,430): d.ellipse([c-r,c-r,c+r,c+r],outline=col,width=13)
        for r,n in ((50,12),(95,18),(152,24),(218,32),(285,40),(355,46),(410,54)):
            for i in range(n):
                t=i/n*2*math.pi; q=26; d.line([c+(r-q)*math.cos(t),c+(r-q)*math.sin(t),c+(r+q)*math.cos(t+.06),c+(r+q)*math.sin(t+.06)],fill=col,width=10)
        for i in range(34):
            t=i/34*2*math.pi; x=c+456*math.cos(t);y=c+456*math.sin(t); d.ellipse([x-40,y-40,x+40,y+40],outline=col,width=12)
        im.save(p)
    m=mat('croche',image=p,rough=.95,alpha=True,spec=.1); n=40; x0,y0,z0=loc; hx,hy=.31,.19
    def pos(i,j):
        x=(i/n*2-1)*R*1.55;y=(j/n*2-1)*R*1.25; ox=max(0,abs(x)-hx);oy=max(0,abs(y)-hy)
        return (x0+math.copysign(min(abs(x),hx+.006+ox*.08),x),y0+math.copysign(min(abs(y),hy+.006+oy*.08),y),z0+.003-(ox+oy)*.97+.0012*math.sin(i*1.7)*math.cos(j*1.9))
    sheet('croche',n,n,pos,lambda i,j:(i/n,j/n),m)

def filtro(x,y,clay):
    model('side_table_tall_01',(x,y,0)); z=.762
    lathe('filtro_base',[(0,0),(.105,0),(.118,.01),(.128,.05),(.136,.12),(.134,.19),(.126,.215),(.13,.222),(.134,.232),(.126,.240),(0,.24)],clay,56,(x,y,z),uv=1.2)
    lathe('filtro_topo',[(0,.236),(.122,.238),(.13,.246),(.136,.30),(.138,.36),(.132,.415),(.136,.422),(.138,.432),(.130,.440),(0,.44)],clay,56,(x,y,z),uv=1.2)
    lathe('filtro_tampa',[(0,.505),(.018,.503),(.024,.492),(.018,.480),(.02,.472),(.075,.462),(.128,.449),(.136,.442),(.128,.438),(0,.438)],clay,56,(x,y,z),uv=1.2)
    pl=mat('torneira',color=(.12,.22,.42),rough=.35); rod('torneira',.011,.05,(x-.02,y-.148,z+.05),(math.pi/2,0,0),pl,20)
    lathe('bico',[(.006,-.026),(.009,-.026),(.010,0),(.013,.004),(.013,.02),(0,.022)],pl,20,(x-.02,y-.168,z+.05)); box('alavanca',(x-.02,y-.168,z+.08),(.034,.010,.008),pl,.003)

def copo(x,y,z):
    """Copo americano: 190 ml, base facetada e boca lisa."""
    g=mat('vidro',color=(.93,.97,.95),rough=.03,trans=1,ior=1.5)
    facet=lambda t,zz: 1-.055*abs(math.sin(8*t))**.7 if .012<zz<.062 else 1
    lathe('copo',[(0,0),(.0235,0),(.0255,.003),(.0262,.014),(.029,.04),(.031,.061),(.0315,.064),(.0335,.09),(.0322,.0905),(.030,.064),(.0265,.04),(.0235,.012),(0,.010)],g,128,(x,y,z),flute=facet)
    t=mat('guarana',color=(.60,.22,.03),rough=.05,trans=.85,ior=1.34); lathe('guarana',[(0,.0105),(.0230,.0125),(.0262,.04),(.0296,.064),(.0301,.070),(0,.070)],t,64,(x,y,z))

def lata(x,y,z,inox):
    from PIL import Image, ImageDraw, ImageFont
    p=ART+'lata.png'; T=W+'/fonts/titan-one-mFTzWbsGxbbS_J5cQcjClDgm-khykw.ttf'
    if not os.path.exists(p):
        im=Image.new('RGB',(1024,256),'#1c5a8a'); d=ImageDraw.Draw(im)
        for i in range(32): d.rectangle([i*32,0,i*32+15,28],fill='#f3e3bd'); d.rectangle([i*32,228,i*32+15,256],fill='#f3e3bd')
        for cx in (256,768): d.ellipse([cx-210,44,cx+210,212],fill='#f3e3bd'); d.text((cx,108),'GOIABADA',font=ImageFont.truetype(T,60),fill='#a0201c',anchor='mm'); d.text((cx,164),'DA VÓ NENA',font=ImageFont.truetype(T,38),fill='#1c5a8a',anchor='mm')
        im.save(p)
    m=mat('lata',image=p,rough=.32,metal=.3); o=lathe('lata',[(.078,0),(.08,.002),(.08,.046),(.078,.048)],m,64,(x,y,z)); me=o.data; u=me.uv_layers['UVMap']
    for q in me.polygons:
        co=[me.vertices[me.loops[li].vertex_index].co for li in q.loop_indices]; a=[math.atan2(c.y,c.x)/(2*math.pi)%1 for c in co]
        if max(a)-min(a)>.5: a=[t+1 if t<.5 else t for t in a]
        for li,t,c in zip(q.loop_indices,a,co): u.data[li].uv=(t,c.z/.048)
    lathe('lata_aro',[(.074,.004),(.0775,.045),(.0815,.0475),(.0815,.050),(.0765,.050),(.073,.006),(0,.004)],inox,64,(x,y,z))
    cores=[(.45,.03,.03),(.02,.12,.35),(.75,.6,.1),(.05,.28,.12),(.6,.58,.5),(.03,.03,.03)]; r=random.Random(2)
    for i in range(16):
        mm=mat('ficha%d'%(i%6),color=cores[i%6],rough=.12,coat=1); t=i*2.4; rr=.045*math.sqrt((i%8)/8)
        b=lathe('ficha',[(0,0),(.0225,0),(.0225,.001),(.021,.0065),(.018,.007),(.015,.006),(0,.006)],mm,32,(x+rr*math.cos(t),y+rr*math.sin(t),z+.012+i*.0032)); b.rotation_euler=(r.uniform(-.35,.35),r.uniform(-.35,.35),0)

def cavaletes(pine):
    for sx in (-.58,.58):
        box('cav_topo',(sx,0,TOP-.075),(.09,1.06,.06),pine,.005)
        for sy in (-.45,.45):
            for k in (-1,1): box('cav_perna',(sx+k*.092,sy,.345),(.032,.065,.70),pine,.004,rot=(0,-math.radians(12*k),0))
            box('cav_trava',(sx,sy,.24),(.30,.022,.055),pine,.003)
        box('cav_long',(sx,0,.24),(.03,.92,.05),pine,.003)
    for sx in (-.86,.86): box('mesa_quadro',(sx,0,TOP-.034),(.022,1.13,.03),pine,.003)

def exterior():
    """Quintal visto pela janela e pelo cobogó: recorte do HDRI. A luz vem das áreas em `lights`."""
    m=mat('quintal',image=ART+'quintal.png',rough=1,spec=0); n=m.node_tree; t=[q for q in n.nodes if q.type=='TEX_IMAGE'][0]
    e=n.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value=QUINTAL; n.links.new(t.outputs[0],e.inputs[0]); n.links.new(e.outputs[0],n.nodes['Material Output'].inputs[0]); m['emissivo']=1
    x=X0-1.9; a=plane('quintal',[(x,-4.6,-.9),(x,5.2,-.9),(x,5.2,4.0),(x,-4.6,4.0)],m)
    x=X1+1.5; b=plane('quintal2',[(x,5.0,-.9),(x,-1.4,-.9),(x,-1.4,4),(x,5.0,4)],m,((.2,0),(.9,0),(.9,1),(.2,1)))
    for o in (a,b): o.visible_diffuse=False; o.visible_shadow=False

def lights():
    s=bpy.context.scene; w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links
    e=n.new('ShaderNodeTexEnvironment'); e.image=img(PH+'garden_nook_2k.hdr'); mp=n.new('ShaderNodeMapping'); tc=n.new('ShaderNodeTexCoord'); l.new(tc.outputs[0],mp.inputs[0]); l.new(mp.outputs[0],e.inputs[0]); mp.inputs['Rotation'].default_value=(0,0,math.radians(150))
    l.new(e.outputs[0],n['Background'].inputs[0]); n['Background'].inputs[1].default_value=1.
    def area(name,loc,ry,sx,sy,power,col):
        a=bpy.data.lights.new(name,'AREA'); a.shape='RECTANGLE'; a.size=sx;a.size_y=sy;a.energy=power;a.color=col; o=bpy.data.objects.new(name,a); o.location=loc;o.rotation_euler=(0,ry,0); link(o); o.visible_camera=False; o.visible_glossy=False
    # claridade do quintal, sem depender do ruído do HDRI
    area('janela',(X0-.25,-.12,1.56),-math.pi/2,1.3,2.4,210,(.86,.93,1.0)); area('cob',(X1+.35,1.1,1.35),math.pi/2,2.0,1.4,60,(1,.95,.86))
    sun=bpy.data.lights.new('sol','SUN'); sun.energy=26; sun.angle=math.radians(.8); sun.color=(1,.76,.5); o=bpy.data.objects.new('sol',sun); o.rotation_euler=Vector((.86,.50,-.62)).to_track_quat('-Z','Y').to_euler(); link(o)
    b=bpy.data.lights.new('globo','POINT'); b.energy=16; b.shadow_soft_size=.085; b.color=(1,.80,.55); o=bpy.data.objects.new('globo',b); o.location=(0,0,ZC-1.17*.8+.36); link(o); o.visible_camera=False

def quintal():
    """Recorta o jardim do HDRI e aplica a curva de exposição da janela."""
    import cv2, numpy as np
    h=cv2.imread(PH+'garden_nook_2k.hdr',cv2.IMREAD_UNCHANGED)[...,::-1]; H,Wd=h.shape[:2]; a=h[int(H*.24):int(H*.70),int(Wd*.52):int(Wd*.94)]
    a=a/np.percentile(a,90)*.85; a=np.clip(a/(1+a*.35),0,1)**(1/2.2); cv2.imwrite(ART+'quintal.png',(cv2.resize(a,(1024,512),interpolation=cv2.INTER_AREA)[...,::-1]*255).astype('uint8'))

def table():
    """Mesa só para o render e para a luz: no navegador ela é desenhada em separado."""
    g=mat('formica',color=(.018,.115,.045),rough=.33); w=mat('imbuia','rosewood_veneer1')
    o=[box('mesa_tampo',(0,0,TOP-.0095),(1.83,1.2,.019),g,0)]
    for c,s in (((0,.609,TOP-.004),(1.866,.018,.048)),((0,-.609,TOP-.004),(1.866,.018,.048)),((.924,0,TOP-.004),(.018,1.2,.048)),((-.924,0,TOP-.004),(.018,1.2,.048))): o.append(box('mesa_borda',c,s,w,.004))
    return o

def render(path,cam,look,fov=45,res=(960,600),spp=48,ev=0):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=8
    c=bpy.data.objects.get('cam') or link(bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))); s.camera=c; c.data.clip_start=.02; c.data.sensor_fit='VERTICAL'; c.data.angle_y=math.radians(fov); c.location=cam; c.rotation_euler=(Vector(look)-Vector(cam)).to_track_quat('-Z','Y').to_euler()
    s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=ev; s.render.filepath=path; bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    quintal(); build(); lights(); table(); bpy.ops.wm.save_as_mainfile(filepath=W+'/sala.blend')
    for i,(c,l,f) in enumerate((((.9,-2.0,1.55),(-.1,.7,.95),48),((1.9,-1.9,1.6),(-2.2,.6,1.0),55),((-2.1,2.0,1.7),(.6,-1.4,.7),60),((1.35,-.15,1.0),(1.75,1.1,.72),50))): render(W+f'/r{i+1}.png',c,l,f,(800,500),32)
