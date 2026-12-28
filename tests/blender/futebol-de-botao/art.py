from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, glob, random, math
F='fonts/'
TIT=F+'titan-one-mFTzWbsGxbbS_J5cQcjClDgm-khykw.ttf'
import os
B={}
for f in glob.glob(F+'barlow-*.ttf'):
    n=ImageFont.truetype(f,20).getname()
    if ord('ã') in __import__('fontTools.ttLib',fromlist=['TTFont']).TTFont(f).getBestCmap(): B[n[1]]=f
print(B)
BOLD=B.get('Bold') or B.get('SemiBold') or list(B.values())[0]; REG=B.get('Regular') or B.get('Medium') or list(B.values())[0]
def ft(p,s): return ImageFont.truetype(p,s)
def paper(im,amt=7,seed=1,tint=(250,238,210),fade=.12):
    a=np.asarray(im.convert('RGB')).astype(float); r=np.random.default_rng(seed)
    n=r.normal(0,amt,a.shape[:2]); n=np.asarray(Image.fromarray(n).resize((a.shape[1],a.shape[0])))
    big=np.asarray(Image.fromarray(r.normal(0,1,(9,9)).astype('float32')).resize((a.shape[1],a.shape[0]),Image.BICUBIC))*5
    a=a*(1-fade)+np.array(tint)*fade+n[...,None]*.6+big[...,None]
    return Image.fromarray(a.clip(0,255).astype('uint8'))
def cen(d,xy,t,f,fill,**k): d.text(xy,t,font=f,fill=fill,anchor='mm',**k)
# calendário
W,H=720,1080; im=Image.new('RGB',(W,H),'#f4ead2'); d=ImageDraw.Draw(im)
for y in range(560):
    t=y/560; c=[int(a+(b-a)*t) for a,b in zip((44,120,170),(250,205,140))]; d.line([(0,y),(W,y)],fill=tuple(c))
d.ellipse([450,220,570,340],fill='#fff0c0')
def ridge(base,amp,col,s,f=1.):
    r=random.Random(s); ph=[r.random()*6 for _ in range(5)]
    p=[(0,560)]+[(x,base-amp*(.5+.5*math.sin(x*.006*f+ph[0]))-amp*.35*math.sin(x*.017*f+ph[1])-3*math.sin(x*.07+ph[2])) for x in range(0,W+6,6)]+[(W,560)]
    d.polygon(p,fill=col)
ridge(400,150,'#6d86a0',3); ridge(440,110,'#47697a',8); ridge(475,60,'#2d5457',5)
for y in range(478,560):
    t=(y-478)/82; d.line([(0,y),(W,y)],fill=tuple(int(a+(b-a)*t) for a,b in zip((222,186,142),(38,104,120))))
r=random.Random(4)
for _ in range(220):
    x=r.randrange(W); y=r.randrange(484,556); w=r.randrange(8,50); d.line([(x,y),(x+w,y)],fill=r.choice(['#f7dcaa','#2f7788','#8fb7b2']),width=1)
d.polygon([(120,520),(250,520),(228,542),(142,542)],fill='#7c2a1d'); d.polygon([(178,516),(178,400),(238,506)],fill='#f7efdf'); d.polygon([(170,512),(170,420),(130,508)],fill='#efe2c4')
d.rectangle([0,560,W,655],fill='#a02a1c'); cen(d,(W/2,596),'MERCEARIA DO TONHO',ft(TIT,46),'#fff4d8'); cen(d,(W/2,634),'secos, molhados e fiado só amanhã',ft(BOLD,24),'#ffd58a')
cen(d,(W/2,700),'JUNHO 1986',ft(TIT,48),'#1f4b5c')
for i,n in enumerate('DSTQQSS'): cen(d,(78+i*94,756),n,ft(BOLD,30),'#a02a1c' if i==0 else '#41372c')
for day in range(1,31):
    i=(day-1)%7; j=(day-1)//7; x=78+i*94; y=808+j*56; cen(d,(x,y),str(day),ft(BOLD,38),'#b22c1c' if i==0 else '#2c2620')
for day in (1,6,12): 
    i=(day-1)%7; j=(day-1)//7; x=78+i*94; y=808+j*56; d.arc([x-30,y-28,x+30,y+28],20,372,fill='#2450a0',width=4)
paper(im,6,1).save('art/calendario.png')
# flâmulas
teams=[('CARAMELO','VIRA-LATA F.C.','#c98236','#3a1f10'),('MADRUGADA','REAL','#4a2a72','#f2e8ff'),('SOFÁ','ATLÉTICO','#1f6b46','#f6ecd0')]
for k,(a,b,c1,c2) in enumerate(teams):
    im=Image.new('RGBA',(1024,512),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.polygon([(0,20),(1014,256),(0,492)],fill=c1); d.polygon([(0,20),(56,33),(56,479),(0,492)],fill=c2)
    d.line([(60,48),(960,256),(60,464)],fill=c2,width=7)
    fz=150 if len(a)<6 else 112
    d.text((92,262),a,font=ft(TIT,fz),fill=c2,anchor='lm'); d.text((96,168 if fz<130 else 160),b,font=ft(BOLD,48),fill=c2,anchor='lm'); d.text((96,352),'desde ontem',font=ft(BOLD,34),fill=c2,anchor='lm')
    al=im.getchannel('A'); p=paper(im.convert('RGB'),10,k+3,fade=.06).convert('RGBA'); p.putalpha(al); p.save(f'art/flamula{k}.png')
# regras da casa
W,H=900,1200; im=Image.new('RGB',(W,H),'#efe6cf'); d=ImageDraw.Draw(im)
d.rectangle([34,34,W-34,H-34],outline='#1d5a3c',width=10); d.rectangle([54,54,W-54,H-54],outline='#1d5a3c',width=3)
cen(d,(W/2,150),'REGRAS DA CASA',ft(TIT,82),'#1d5a3c'); 
L=['Furou, perdeu a vez.','Doze toques e a bola é do outro.','Bateu antes da bola, é falta.','A gol tem que gritar.','Goleiro não anda.','Ficha caiu no chão, volta.','Quem perde lava a louça.']
for i,t in enumerate(L):
    y=290+i*112; d.ellipse([96,y-32,160,y+32],fill='#b5341f'); cen(d,(128,y),str(i+1),ft(TIT,40),'#fff'); d.text((190,y),t,font=ft(BOLD,44),fill='#2b2b26',anchor='lm')
cen(d,(W/2,1108),'a diretoria',ft(REG,36),'#6a6250')
paper(im,6,9).save('art/regras.png')
# relógio e TV sem marca real
p='ph/wall_clock/textures/wall_clock_diff_1k.jpg'; im=Image.open(p).convert('RGB'); d=ImageDraw.Draw(im)
im.paste(im.crop((250,820,310,866)),(250,612)); d=ImageDraw.Draw(im); cen(d,(280,636),'Pontual',ft(BOLD,26),'#222'); im.save('art/relogio.jpg',quality=95)
p='ph/Television_01/textures/Television_01_diff_1k.jpg'; im=Image.open(p).convert('RGB')
im.paste(im.crop((384,890,474,896)).resize((94,20)).resize((94,20)),(381,711)) if False else None
d=ImageDraw.Draw(im); d.rectangle([381,711,473,730],fill=(176,175,173)); cen(d,(427,721),'TELEVIX',ft(BOLD,18),'#4b4845'); d.rectangle([513,762,532,848],fill=(38,38,38)); im.save('art/tv.jpg',quality=95)
W=Image.new('RGB',(1500,620),'#777')
x=8
for f in ['calendario','flamula0','flamula1','regras']:
    i=Image.open(f'art/{f}.png').convert('RGBA'); i.thumbnail((500,600)); W.paste(i,(x,8),i); x+=i.width+10
W.save('art_m.png')
