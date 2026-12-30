// The Drowned Choir: the approved figures (28 December 2026) as distance fields, in metres, y up, facing +z.
// id 0 the man in the long coat, 1 the woman in the Sunday dress, 2 the youth in the cap. pose 0 stands, 1 and 2 are strides, 3 reaches out, 4 is on its knees.
uniform int pose;
uniform bool drops;
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float rc(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
float el(vec3 p,vec3 r){float k=length(p/r),q=length(p/(r*r));return k*(k-1.)/max(q,1e-4);}
mat2 rt(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
// a stack of ellipses: k = (y, rx, rz)
float st(vec3 p,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e,vec3 g){
 vec2 r=a.yz;r=mix(r,b.yz,smoothstep(a.x,b.x,p.y));r=mix(r,c.yz,smoothstep(b.x,c.x,p.y));r=mix(r,d.yz,smoothstep(c.x,d.x,p.y));r=mix(r,e.yz,smoothstep(d.x,e.x,p.y));r=mix(r,g.yz,smoothstep(e.x,g.x,p.y));
 float k=length(p.xz/r);float q=(k-1.)*min(r.x,r.y);return max(q,max(a.x-p.y,p.y-g.x));}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
// materials 1 cloth 2 skin 3 hair/dark 4 shirt 5 drop 6 trousers 7 flower 8 dress
float hand(vec3 p,float s,float curl){ // hanging, wrist at the origin, fingers down -y
 float d=el(p-vec3(0,-.05,0),vec3(.02,.052,.036));
 for(int i=0;i<4;i++){float z=(float(i)-1.5)*.017;float L=.085-.008*abs(float(i)-1.3);vec3 k=vec3(-s*.006,-.092,z);vec3 m=k+vec3(-s*curl*.4,-L*.5,z*.1);
  d=smin(d,rc(p,k,m,.0095,.0085),.012);d=smin(d,rc(p,m,m+vec3(-s*curl,-L*.5,0),.0085,.006),.006);}
 return smin(d,rc(p,vec3(0,-.03,.03),vec3(-s*.02,-.09,.052),.011,.007),.015);}
vec2 head(vec3 q,int id){
 float d=el(q-vec3(0,.02,-.012),vec3(.074,.098,.092));
 d=smin(d,el(q-vec3(0,-.052,.022),vec3(.05,.062,.058)),.05);
 d=smin(d,el(q-vec3(0,-.1,.045),vec3(.022,.016,.02)),.03);
 for(float s=-1.;s<2.;s+=2.){d=smin(d,el(q-vec3(s*.044,-.018,.045),vec3(.022,.018,.022)),.03);
  d=smax(d,-(length((q-vec3(s*.031,.004,.096))/vec3(1.25,.8,1.))-.019),.034);
  d=smin(d,el(q-vec3(s*.077,-.008,-.012),vec3(.009,.029,.018)),.008);}
 d=smin(d,rc(q,vec3(0,.012,.078),vec3(0,-.03,.096),.007,.0115),.026);
 d=smax(d,-(length((q-vec3(0,-.066,.09))/vec3(3.,.6,1.))-.008),.022);
 vec2 r=vec2(d,2.);
 return r;}
// a hand held out, palm down, the fingers forward and hanging a little: the hanging hand, turned
vec3 out_(vec3 p,float s){p.yz=vec2(-p.z,p.y);p.yz*=rt(-.3);p.xz*=rt(-s*1.35);return p;}
vec2 fig(vec3 p,int id){
 vec2 r=vec2(9.);float s=sign(p.x);vec3 o=p;
 float sc=id==2?.93:1.;p/=sc;
 float k=pose==1?1.:pose==2?-1.:pose==3?.55:0.;
 bool reach=pose==3,kneel=pose==4;
 if(kneel){p.y+=.44;p.z-=.34*max(p.y-.86,0.);}
 if(reach)p.z-=.12*max(p.y-.9,0.);
 p.z-=k*tanh(p.x/.07)*.21*clamp(1.-p.y/.95,0.,1.);
 p.z-=abs(k)*.16*max(p.y-.9,0.);
 float bend=max(p.y-1.02,0.);p.z-=.3*bend*bend+.02;
 float a=atan(p.x,p.z+.0001);
 float fold=ns(vec3(p.x*17.,p.y*1.7,p.z*17.)+float(id)*7.),fine=ns(vec3(p.x*46.,p.y*7.,p.z*46.));
 float cl=(fold-.5)*.026+(fine-.5)*.006;
 float lw=smoothstep(1.35,.4,p.y);
 if(id==0){
  float c=st(p,vec3(.34,.25,.175),vec3(.72,.205,.145),vec3(1.03,.172,.118),vec3(1.25,.2,.13),vec3(1.375,.168,.105),vec3(1.5,.05,.055));
  c+=cl*(.35+lw*1.1);
  float front=smoothstep(-.02,.06,p.z);
  c-=front*.012*smoothstep(.004,-.004,p.x-.03-.02*(1.-p.y));              // one front over the other
  float v=abs(p.x)-(p.y-1.12)*.27;                                          // the open neck
  float inV=front*step(1.12,p.y);
  c+=inV*.017*smoothstep(.006,-.006,v);
  c-=inV*.012*smoothstep(.0,.006,v)*smoothstep(.062,.05,v);
  float m=1.;if(inV>.5&&v<0.)m=abs(p.x)<.017+.012*(1.45-p.y)?3.:4.;
  r=vec2(c,m);
  for(int i=0;i<3;i++)r=U(r,vec2(el(p-vec3(.0,1.04-float(i)*.13,.128+.007*float(i)),vec3(.012,.012,.006)),3.));
  vec3 fl=p-vec3(-.105,1.27,.122);r=U(r,vec2(el(fl,vec3(.024,.021,.013))+.006*sin(atan(fl.y,fl.x)*6.),7.));
  for(float s=-1.;s<2.;s+=2.){
   r=U(r,vec2(rc(p,vec3(s*.085,.5,0),vec3(s*.09,.08,0),.075,.06)+cl*.6,6.));
   r=U(r,vec2(el(p-vec3(s*.095,.04,.05),vec3(.05,.045,.125)),3.));
   vec3 e=reach?vec3(s*.225,1.2,.2):vec3(s*.235,1.08,-.015),w=reach?vec3(s*.15,1.3,.43):vec3(s*.262,.8,.047);
   float ar=smin(rc(p,vec3(s*.165,1.345,0),e,.066,.054),rc(p,e,mix(e,w,.95),.054,.057),.05)+cl*.75;
   ar=reach?max(ar,dot(p-w,normalize(w-e))+.015):max(ar,.815-p.y);r.x=smin(r.x,ar,.035);if(ar<r.x+.004)r.y=1.;
   r=U(r,vec2(rc(p,mix(e,w,.82),w,.041,.04),4.));
   vec3 hp=p-w;if(reach)hp=out_(hp,s);r=U(r,vec2(hand(hp,s,reach?.02:.008),2.));}
  r=U(r,vec2(rc(p,vec3(0,1.44,-.01),vec3(0,1.56,.02),.052,.05),2.));
  r=U(r,vec2(max(st(p-vec3(0,0,.0),vec3(1.44,.075,.068),vec3(1.46,.074,.067),vec3(1.48,.07,.064),vec3(1.49,.068,.062),vec3(1.5,.066,.061),vec3(1.52,.064,.06)),v+.03>0.&&p.z>0.?p.y-1.5+abs(p.x)*.0:-1.),4.));
 }else if(id==1){
  float plt=sin(a*13.+ns(vec3(a*2.,p.y*1.3,3.))*5.);
  float c=st(p,vec3(.0,.25,.225),vec3(.45,.2,.175),vec3(.86,.168,.135),vec3(1.02,.125,.1),vec3(1.26,.158,.118),vec3(1.39,.13,.09));
  c+=plt*.013*smoothstep(1.,.2,p.y)+cl*(.25+lw*.9);
  float up=st(p,vec3(1.37,.13,.092),vec3(1.40,.108,.083),vec3(1.43,.08,.07),vec3(1.46,.06,.058),vec3(1.49,.052,.052),vec3(1.53,.05,.05));
  c=smin(c,up,.03);c+=.006*smoothstep(.02,.0,abs(p.y-1.02));
  r=vec2(c,p.y>1.445?4.:8.);
  for(int i=0;i<6;i++)r=U(r,vec2(length(p-vec3(0,1.39-float(i)*.055,.105+.0125*float(i>1?1:0)+.004))-.0065,4.));
  for(float s=-1.;s<2.;s+=2.){
   vec3 e=reach?vec3(s*.19,1.2,.19):vec3(s*.195,1.09,-.005),w=reach?vec3(s*.12,1.29,.41):vec3(s*.05,.94,.168);
   float ar=smin(rc(p,vec3(s*.128,1.335,0),e,.055,.043),rc(p,e,w,.043,.034),.025)+cl*.45;
   r.x=smin(r.x,ar,.02);if(ar<r.x+.004)r.y=8.;
   vec3 hp=p-w;if(reach)hp=out_(hp,s);else{hp.xy*=rt(s*.75);hp.yz*=rt(.25);}r=U(r,vec2(hand(hp,s,.012),2.));
   r=U(r,vec2(rc(p,mix(e,w,.95),w,.037,.036),4.));}
  r=U(r,vec2(rc(p,vec3(0,1.44,-.005),vec3(0,1.58,.02),.043,.043),2.));
 }else{
  float c=st(p,vec3(.76,.19,.135),vec3(.9,.182,.13),vec3(1.05,.165,.115),vec3(1.25,.185,.122),vec3(1.375,.155,.098),vec3(1.5,.05,.052));
  c+=cl*(.5+lw);float front=smoothstep(-.02,.06,p.z);
  c-=front*.01*smoothstep(.004,-.004,p.x-.012);float v=abs(p.x)-(p.y-1.3)*.4;float inV=front*step(1.3,p.y);
  c+=inV*.014*smoothstep(.006,-.006,v);
  r=vec2(c,inV>.5&&v<0.?4.:1.);
  for(int i=0;i<4;i++)r=U(r,vec2(el(p-vec3(-.018,1.25-float(i)*.115,.129-.004*float(i)),vec3(.01,.01,.006)),3.));
  for(float s=-1.;s<2.;s+=2.){
   r=U(r,vec2(rc(p,vec3(s*.085,.84,0),vec3(s*.1,.07,.0),.088,.07)+cl*1.1,6.));
   r=U(r,vec2(el(p-vec3(s*.105,.04,.05),vec3(.048,.045,.12)),3.));
   vec3 e=reach?vec3(s*.21,1.21,.19):vec3(s*.22,1.09,-.02),w=reach?vec3(s*.14,1.32,.41):vec3(s*.238,.84,.05);
   float ar=smin(rc(p,vec3(s*.152,1.35,0),e,.06,.05),rc(p,e,w,.05,.052),.05)+cl*.7;
   r.x=smin(r.x,ar,.018);if(ar<r.x+.004)r.y=1.;
   vec3 hp=p-w;if(reach)hp=out_(hp,s);r=U(r,vec2(hand(hp,s,.012),2.));}
  r=U(r,vec2(rc(p,vec3(0,1.44,-.01),vec3(0,1.56,.02),.046,.045),2.));
 }
 // on its knees: what is below them is gone, the shins lie behind, and the wet hem spreads on the ground
 if(kneel){
  r.x=max(r.x,.447-p.y);
  if(id!=1)for(float s=-1.;s<2.;s+=2.){r=U(r,vec2(rc(p,vec3(s*.09,.51,.02),vec3(s*.1,.49,-.33),.07,.05)+cl*.6,6.));r=U(r,vec2(el(p-vec3(s*.1,.5,-.4),vec3(.046,.055,.075)),3.));}
  if(id==0)r=U(r,vec2(smin(r.x,el(p-vec3(0,.455,-.07),vec3(.3,.055,.27))+cl*1.6,.1),r.y>5.5?r.y:1.));
  if(id==1)r=U(r,vec2(smin(r.x,el(p-vec3(0,.455,-.1),vec3(.33,.06,.32))+cl*1.6+sin(a*13.)*.008,.12),8.));
  r.x=max(r.x,.442-p.y);}
 // the head, bowed
 vec3 q=p-vec3(id==1?-.012:.008,1.592,.062);q.xy*=rt((id==0?-.13:id==1?.17:-.07)+k*.34);q.yz*=rt((id==0?-.36:id==1?-.4:-.3)-(kneel?.35:0.)+(reach?.3:0.));
 if(length(q)<.4){
  r=U(r,head(q,id));
  float str=ns(vec3(q.x*95.,q.y*9.,q.z*95.)),sw=ns(vec3(q.x*30.,q.y*5.,q.z*30.));
  if(id==0){float h=el(q-vec3(0,.03,-.018),vec3(.08,.1,.098))+(str-.5)*.007+(sw-.5)*.008;
   float edge=.062-.02*sin(q.x*40.)-.03*sw+smoothstep(.03,.07,abs(q.x))*-.07;h=smax(h,min(edge-q.y,q.z-.02+.0*q.y),.008);
   h=smax(h,-(q.y+.07),.01);r=U(r,vec2(h,3.));}
  if(id==1){float h=el(q-vec3(0,.026,-.02),vec3(.082,.104,.1))+(str-.5)*.007;
   float part=.03+.022*sw+.45*max(.055-abs(q.y-.02)*.5,0.);
   h=smax(h,-max(max(abs(q.x)-.052-.012*sw,q.y-.078+abs(q.x)*.5),.0-q.z),.008);r=U(r,vec2(h,3.));}
  if(id==2){float h=el(q-vec3(0,.02,-.02),vec3(.081,.1,.097))+(str-.5)*.008;h=smax(h,min(.05-q.y,q.z+.0),.008);h=smax(h,-(q.y+.075),.01);r=U(r,vec2(h,3.));
   float k=el(q-vec3(0,.085,-.012),vec3(.112,.042,.122))+(fine-.5)*.006;k=smax(k,.058-q.y,.02);
   vec3 b=q-vec3(0,.058,.095);b.yz*=rt(-.35);k=smin(k,el(b,vec3(.076,.009,.052)),.014);r=U(r,vec2(k,6.));}
 }
 if(id==1&&p.y>1.0){float st1=ns(vec3(p.x*85.,p.y*6.,p.z*85.)),st2=ns(vec3(p.x*28.,p.y*3.,p.z*28.));vec3 z=p*vec3(1.,1.,1.6);float L=9.;
  for(float s=-1.;s<2.;s+=2.)for(int k=0;k<4;k++){float f=float(k);float w=sin(f*2.3+s);
   vec3 A=vec3(s*(.05+.008*f)-.022,1.655-.012*f,.115-.026*f),B=vec3(s*(.066+.010*f)-.01,1.50+.01*w,.150-.036*f),C=vec3(s*(.062+.022*f)+.006*w,1.27+.05*w,.158-.03*f),E=C+vec3(s*.008*w,-.10-.05*w,-.004);
   float l=smin(rc(p,A,B,.013,.016),smin(rc(p,B,C,.016,.010),rc(p,C,E,.010,.0025),.012),.014);L=smin(L,l,.012);}
  L=smin(L,rc(p,vec3(0,1.6,-.02),vec3(0,1.3,-.07),.075,.06),.03);
  r=U(r,vec2(L+(st1-.5)*.007+(st2-.5)*.009*smoothstep(.0,.03,abs(p.x)-.03),3.));}
 r.x*=sc;
 // water running off sleeves and hem
 if(drops)for(int i=0;i<6;i++){float t=float(i);vec2 b=id==0?vec2(i%2==0?.262:-.262,.05):id==1?vec2(.015*(t-2.5),.23):vec2(i%2==0?.222:-.222,.05);
  float top=id==0?.61:id==1?.8:i%2==0?.59:.58;float y=top-.05-fract(t*.618+.2)*(top-.2);r=U(r,vec2(el(o-vec3(b.x+.008*sin(t*4.),y,b.y+.012*cos(t*3.)),vec3(.0032,.02+.012*fract(t*.37),.0032)),5.));}
 return r;}
vec3 albedo(vec3 p,float m){
 vec3 A=m<1.5?vec3(.115,.15,.18):m<2.5?vec3(.50,.565,.545):m<3.5?vec3(.03,.038,.045):m<4.5?vec3(.36,.40,.40):m<5.5?vec3(.8):m<6.5?vec3(.075,.095,.115):m<7.5?vec3(.62,.6,.52):vec3(.19,.235,.265);
 float g=ns(p*9.)*.6+ns(p*31.)*.4;if(m!=5.)A*=.65+.6*g;if(m==2.)A=mix(A,vec3(.27,.36,.38),.6*smoothstep(.45,.75,ns(p*19.)));
 return A;}
