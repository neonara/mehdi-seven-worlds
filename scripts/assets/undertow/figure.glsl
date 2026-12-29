// The Undertow, the approved Net-Hauler (29 December 2026), as a distance field, in metres, y up, facing +z.
// id 0 the body: pose 0 stands, 1 one arm flung out for the chain, 2 both arms driven down. id 1 an arm coming up out of the water.
// Its cage, the stolen lamps and the chains are built in code (src/levels/level02/undertow/body.ts), because they move.
uniform int pose;
uniform bool drops;
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float rc(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
float el(vec3 p,vec3 r){float k=length(p/r),q=length(p/(r*r));return k*(k-1.)/max(q,1e-4);}
mat2 rt(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
float st(vec3 p,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e,vec3 g){
 vec2 r=a.yz;r=mix(r,b.yz,smoothstep(a.x,b.x,p.y));r=mix(r,c.yz,smoothstep(b.x,c.x,p.y));r=mix(r,d.yz,smoothstep(c.x,d.x,p.y));r=mix(r,e.yz,smoothstep(d.x,e.x,p.y));r=mix(r,g.yz,smoothstep(e.x,g.x,p.y));
 float k=length(p.xz/r);float q=(k-1.)*min(r.x,r.y);return max(q,max(a.x-p.y,p.y-g.x));}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
// materials 1 weed and net, 2 skin, 3 iron, 4 cork
float bighand(vec3 p,float s,float o){ // wrist at 0, reaching -y. pale and smooth, long fingers
 float d=el(p-vec3(0,-.12,0),vec3(.11,.15,.055));
 for(int i=0;i<4;i++){float f=float(i)-1.5;vec3 k=vec3(f*.052,-.23+.012*f*f,0.),m=k+vec3(f*.03*o,-.15,.03),e=m+vec3(f*.012,-.13,.10);d=smin(d,rc(p,k,m,.027,.023),.03);d=smin(d,rc(p,m,e,.023,.012),.015);}
 vec3 k=vec3(-s*.09,-.09,.0),m=k+vec3(-s*.09,-.09,.05);d=smin(d,rc(p,k,m,.03,.023),.04);d=smin(d,rc(p,m,m+vec3(-s*.01,-.10,.05),.022,.012),.015);return d;}

const vec3 CC=vec3(0.,1.95,.40),CR=vec3(.42,.50,.36);
void arm(float s,out vec3 S,out vec3 E,out vec3 W){S=vec3(s*.56,2.50,.18);E=vec3(s*.98,1.72,.10+.12*s);W=vec3(s*.92,1.00,.62+.1*s);
 if(pose==1&&s>0.){E=vec3(1.16,2.20,.12);W=vec3(1.74,1.78,.42);}
 if(pose==2){S=vec3(s*.54,2.42,.34);E=vec3(s*.90,1.42,.98);W=vec3(s*.62,.72,1.42);}}
vec2 body(vec3 p){
 vec2 r=vec2(9.);vec3 o=p;float lean=pose==2?.17:.13;float b=max(p.y-1.3,0.);p.z-=lean*b*b;
 float a=atan(p.x,p.z);float n1=ns(vec3(a*3.,p.y*.8,3.)),n2=ns(vec3(p.x*13.,p.y*1.3,p.z*13.)),n3=ns(p*vec3(34.,5.,34.));
 float hang=smoothstep(2.9,.2,p.y);
 float c=st(p,vec3(-.1,1.0,.85),vec3(.55,.66,.56),vec3(1.25,.50,.42),vec3(1.95,.62,.46),vec3(2.5,.66,.40),vec3(3.0,.16,.16));
 c+=(n2-.5)*.17*(.35+hang)+(n3-.5)*.035+.05*sin(a*9.+p.y*1.2+n1*5.)*hang;
 c=smax(c,-el(o-CC-vec3(0,0,.12),CR*vec3(1.05,1.05,1.25)),.10);
 r=vec2(c*.62,1.);
 vec3 q=o-vec3(.03,2.92,.70+(lean-.13)*2.6);q.yz*=rt(-.55);q.xy*=rt(.16);float hn=ns(q*vec3(38.,4.,38.));
 float hd=el(q,vec3(.24,.33,.27))+(hn-.5)*.05;hd=smax(hd,-el(q-vec3(0,-.07,.22),vec3(.135,.22,.16)),.05);r=U(r,vec2(hd*.6,1.));
 float dz=(lean-.13)*2.8;
 for(int i=0;i<9;i++){float f=float(i)-4.;vec3 A=vec3(f*.052,2.98-.012*f*f,.93-.018*f*f+dz),B=A+vec3(f*.012,-.42-.12*sin(f*2.7),.03),C=B+vec3(.03*sin(f*5.),-.38-.2*cos(f*3.1),-.05);
  r=U(r,vec2((smin(rc(o,A,B,.035,.026),rc(o,B,C,.026,.006),.02)+(hn-.5)*.012)*.7,1.));}
 for(float s=-1.;s<2.;s+=2.){vec3 S,E,W;arm(s,S,E,W);
  float ar=smin(rc(o,S,E,.21,.13),rc(o,E,W,.13,.085),.10);ar+=(n2-.5)*.06+(ns(o*vec3(9.,2.,9.))-.5)*.10*smoothstep(.0,.3,length(o-W)-.1);r=U(r,vec2(ar*.65,1.));
  for(int i=0;i<6;i++){float f=float(i)/5.;vec3 A=f>.55?mix(E,W,(f-.55)*1.7):mix(S,E,f/.55);r=U(r,vec2(rc(o,A,A+vec3(.05*sin(f*17.),-.5-.4*fract(f*7.3),.04*cos(f*9.)),.05,.008)*.7,1.));}
  vec3 h=o-W;
  if(pose==0||(pose==1&&s<0.)){h.xy*=rt(s*.10);h.yz*=rt(-.35);h.xz*=rt(s*.5);}
  else{vec3 Y=-normalize(W-E),X=normalize(cross(Y,pose==1?vec3(0.,.9,-.5):vec3(0.,.2,1.))),Z=cross(X,Y);h=vec3(dot(h,X),dot(h,Y),dot(h,Z));}
  r=U(r,vec2(bighand(h,s,1.)*.8,2.));
  vec3 f=normalize(W-E);vec3 w=o-(W-f*.05);float ax=dot(w,f);r=U(r,vec2(length(vec2(length(w-f*ax)-.10,ax))-.028,3.));}
 for(int i=0;i<7;i++){float f=float(i);float an=f*2.1+.7;float y=.5+fract(f*.618)*1.9;float R=mix(.80,.60,clamp(y/1.6,0.,1.));float k2=max(y-1.3,0.);vec3 k=vec3(sin(an)*R,y,cos(an)*R*.8+lean*k2*k2);if(length(k.xy-CC.xy)<.6)continue;r=U(r,vec2(el(o-k,vec3(.075,.06,.075)),4.));}
 return r;}
// An arm up out of the water, weed on it, the hand open at its top.
vec2 reach(vec3 p){vec3 W=vec3(.03,.72,.05);float d=smin(rc(p,vec3(-.05,-.3,-.05),vec3(-.02,.25,-.02),.105,.088),rc(p,vec3(-.02,.25,-.02),W,.088,.062),.06);
 vec2 r=vec2(d*.9,2.);vec3 h=p-W;h.y=-h.y;h.z=-h.z;h.yz*=rt(.25);r=U(r,vec2(bighand(h,1.,1.5)*.8,2.));
 float n=ns(p*vec3(38.,4.,38.));for(int i=0;i<6;i++){float a=float(i)*1.05;vec3 A=vec3(cos(a)*.07-.02,.36+.06*sin(a*3.),sin(a)*.07-.01);r=U(r,vec2((rc(p,A,A+vec3(cos(a)*.05,-.42,sin(a)*.05),.030,.012)+(n-.5)*.015)*.7,1.));}
 return r;}
vec2 fig(vec3 p,int id){return id==0?body(p):reach(p);}
vec3 albedo(vec3 q,float m){float g=ns(q*7.)*.6+ns(q*27.)*.4;
 if(m<1.5){vec3 c=mix(vec3(.028,.045,.038),vec3(.085,.10,.062),g);float a=atan(q.x,q.z);vec2 u=vec2(a*11.,q.y*13.);u=vec2(u.x+u.y,u.x-u.y);vec2 f=abs(fract(u*.5)-.5);return mix(c,vec3(.16,.15,.115),smoothstep(.07,.03,min(f.x,f.y))*.55);}
 if(m<2.5)return mix(vec3(.40,.47,.46),vec3(.25,.33,.34),g);if(m<3.5)return mix(vec3(.10,.085,.07),vec3(.22,.115,.055),smoothstep(.4,.7,g));return mix(vec3(.10,.085,.065),vec3(.20,.18,.14),g);}
