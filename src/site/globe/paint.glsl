// Noise, color and the paints of the globe (globe.frag).
// Every paint takes a place u, about one screen high per unit, and gives back linear light.
uniform vec3 uPal[6];      // shadow to highlight, OKLab
uniform float uFlow;       // where the colors have drifted to: time plus scroll

// Smooth noise from about -0.8 to 0.8, with its slope. The globe reads it out of cubes made once on the
// graphics card (noise.js), which costs a tenth of working it out; without them it is worked out.
// `swell` is the same thing kept for wide, slow shapes, where the steps of a small cube would show, and
// `fine` for shapes only a few pixels across
#ifdef NOISE_CUBE
uniform highp sampler3D uNoise,uSwell;
float noise(vec3 v,out vec3 grad){vec4 t=textureLod(uNoise,v*NOISE_CUBE,0.0);grad=t.xyz;return t.w;}
float noise(vec3 v){return textureLod(uNoise,v*NOISE_CUBE,0.0).w;}
float fine(vec3 v,out vec3 grad){vec4 t=textureLod(uNoise,v*NOISE_CUBE,1.0);grad=t.xyz;return t.w;}
float swell(vec3 v,out vec3 grad){vec4 t=textureLod(uSwell,v*NOISE_CUBE*2.0,0.0);grad=t.xyz;return t.w;}
float swell(vec3 v){return textureLod(uSwell,v*NOISE_CUBE*2.0,0.0).w;}
#else
vec3 mod289(vec3 x){return x-floor(x/289.0)*289.0;}
vec4 mod289(vec4 x){return x-floor(x/289.0)*289.0;}
vec4 permute(vec4 x){return mod289((x*34.0+1.0)*x);}
// Simplex noise, Ashima Arts / Stefan Gustavson (MIT)
float noise(vec3 v,out vec3 grad){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  vec3 i=floor(v+dot(v,C.yyy)),x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz),l=1.0-g,i1=min(g.xyz,l.zxy),i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx,x2=x0-i2+C.yyy,x3=x0-0.5;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  vec4 j=p-49.0*floor(p/49.0),x_=floor(j/7.0),y_=floor(j-7.0*x_);
  vec4 x=(x_*2.0+0.5)/7.0-1.0,y=(y_*2.0+0.5)/7.0-1.0,h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy),b1=vec4(x.zw,y.zw),s0=floor(b0)*2.0+1.0,s1=floor(b1)*2.0+1.0,sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy,a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 g0=vec3(a0.xy,h.x),g1=vec3(a0.zw,h.y),g2=vec3(a1.xy,h.z),g3=vec3(a1.zw,h.w);
  vec4 n=1.79284291400159-0.85373472095314*vec4(dot(g0,g0),dot(g1,g1),dot(g2,g2),dot(g3,g3));
  g0*=n.x;g1*=n.y;g2*=n.z;g3*=n.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0),m2=m*m,m4=m2*m2;
  vec4 along=vec4(dot(g0,x0),dot(g1,x1),dot(g2,x2),dot(g3,x3)),t=m2*m*along;
  grad=42.0*(-8.0*(t.x*x0+t.y*x1+t.z*x2+t.w*x3)+m4.x*g0+m4.y*g1+m4.z*g2+m4.w*g3);
  return 42.0*dot(m4,along);
}
float noise(vec3 v){vec3 g;return noise(v,g);}
float fine(vec3 v,out vec3 g){return noise(v,g);}
float swell(vec3 v,out vec3 g){return noise(v,g);}
float swell(vec3 v){return noise(v);}
#endif

float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}

vec3 pal(float t){
  t=clamp(t,0.0,1.0)*5.0;
  int i=int(min(floor(t),4.0));
  float f=t-float(i);
  return mix(uPal[i],uPal[i+1],f*f*(3.0-2.0*f));
}
vec3 toLinear(vec3 c){
  float l=c.x+0.3963377774*c.y+0.2158037573*c.z,m=c.x-0.1055613458*c.y-0.0638541728*c.z,s=c.x-0.0894841775*c.y-1.2914855480*c.z;
  l=l*l*l;m=m*m*m;s=s*s*s;
  return vec3(4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s);
}
// The screen's own curve and back again, by roots and products, which are quicker than powers and as close
vec3 encode(vec3 c){c=max(c,0.0);vec3 a=sqrt(c),b=sqrt(a);return mix(12.92*c,0.585122381*a+0.783140355*b-0.368262736*sqrt(b),step(0.0031308,c));}
vec3 decode(vec3 c){return c*(c*(c*0.305306011+0.682171111)+0.012522878);}

mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float luma(vec3 c){return dot(c,vec3(0.2126,0.7152,0.0722));}
vec3 oklch(float l,float c,float h){return toLinear(vec3(l,c*cos(h),c*sin(h)));}

// A soft shoulder on the brightest channel, so highlights roll off without changing hue
vec3 shoulder(vec3 c){float p=max(max(c.r,c.g),max(c.b,1e-4)),k=0.7;float q=p<k?p:k+(1.0-k)*(1.0-exp(-(p-k)/(1.0-k)));return max(c,0.0)*q/p;}

// The tooth of the paper, so pigment settles unevenly
float tooth(vec2 px){
  vec2 k=floor(px*0.5),f=fract(px*0.5);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash(k),hash(k+vec2(1,0)),f.x),mix(hash(k+vec2(0,1)),hash(k+vec2(1,1)),f.x),f.y);
}

// Watercolor: wet washes over white paper. Each takes light away, and gathers dark at its own edge
vec3 water(vec2 u,vec2 px){
  float t=tooth(px)*0.6+tooth(px*0.31+40.0)*0.4;
  vec3 taken=vec3(0.0);
  float bend=swell(vec3(u*0.8,uFlow*0.22));
  for(int i=0;i<4;i++){
    float k=float(i);
    vec2 o=vec2(k*7.31,-k*4.17);
    float a=swell(vec3(u*(0.62+k*0.11)+o+bend*0.45,uFlow*0.26+k*3.0));
    float b=noise(vec3(u*2.3+o*2.0+a*0.8,uFlow*0.16));
    float f=a*0.62+b*0.20+(t-0.5)*0.035+0.12-k*0.045;
    float wash=smoothstep(0.0,0.035,f),rim=exp2(-max(f,0.0)*43.0)*wash;
    float load=wash*(0.42+0.55*smoothstep(0.0,0.75,f)+0.55*b*b+rim*0.75)*(0.80+0.40*t);
    vec3 ink=toLinear(pal(i==0?0.72:i==1?0.52:i==2?0.86:0.34)+vec3(0.10,0.0,0.0));
    taken+=log2(clamp(ink,0.02,1.0))*load*0.92;
  }
  return vec3(0.90,0.885,0.85)*(0.965+0.05*t)*exp2(taken);
}

// Neon: three long glass tubes, each one pure color, bent by hand into slow curves in the dark
vec3 neon(vec2 u,float unit){
  float s=unit*0.0085;                               // half the thickness of a tube, in pixels
  vec3 c=toLinear(pal(0.06))*0.22;
  for(int i=0;i<3;i++){
    float k=float(i);
    vec3 g;
    // a straight line across, lifted and lowered by one wide swell
    vec2 v=rot(-0.42+k*0.23)*u+vec2(k*1.7,0.0);
    float w=swell(vec3(v.x*0.60,v.y*0.16+k*2.1,uFlow*0.14+k*5.0),g);
    float y=v.y-(k-1.0)*0.30-w*0.55,d=abs(y)/length(vec2(g.x*0.33,1.0-g.y*0.088))*unit;
    vec3 hue=toLinear(uPal[i==0?2:i==1?4:3]);
    hue/=max(max(hue.r,hue.g),max(hue.b,1e-3));
    hue*=hue*0.5+0.5;
    float t=d/s,r=sqrt(max(1.0-t*t,0.0)),in_=1.0-smoothstep(0.86,1.10,t);
    vec3 gas=mix(hue*1.15,vec3(1.0,0.97,0.95)*1.9,smoothstep(0.25,0.95,r)*0.86);
    float h=s*3.4,far=s*17.0;
    // the nearer tube stands in front of the light of the others
    c=mix(c+hue*(0.66*h*h/(d*d+h*h)*exp2(-d/(s*20.0))+0.13*far*far/(d*d+far*far)),gas,in_);
  }
  return c;
}

// Pastel: light silk, all of it bright, only the hue moving
vec3 pastel(vec2 u){
  vec3 g;
  float a=swell(vec3(u*0.50,uFlow*0.24)),b=swell(vec3(u*0.62+a*0.7+5.0,uFlow*0.20),g);
  float turn=(a*0.9+b*1.35)*3.1416+uPal[3].z*4.0;
  float fold=dot(normalize(vec3(-g.xy*0.35,1.0)),normalize(vec3(-0.35,-0.75,0.75)));
  return oklch(0.875+0.075*(fold-0.55)*2.0+0.02*b,0.088+0.02*a,turn);
}

// Print: a picture made of cyan, magenta and yellow dots, each turned to its own angle
vec3 halftone(vec2 u,vec2 px,float size){
  float a=swell(vec3(u*0.55,uFlow*0.26)),b=swell(vec3(u*0.75+a*0.65,uFlow*0.18+9.0));
  vec3 c=toLinear(pal(0.55+0.80*b)+vec3(0.05,0.0,0.0));
  vec3 need=clamp(1.0-sqrt(clamp(c,0.0,1.0)),0.0,1.0);
  vec3 out3=vec3(0.90,0.88,0.835);
  for(int i=0;i<3;i++){
    vec2 q=fract(rot(i==0?0.26:i==1?1.31:0.0)*px/size)-0.5;
    float r=sqrt(need[i])*0.74,e=1.0/size;
    float on=smoothstep(r+e,r-e,length(q));
    out3*=mix(vec3(1.0),i==0?vec3(0.03,0.50,0.80):i==1?vec3(0.86,0.05,0.36):vec3(1.0,0.80,0.05),on);
  }
  return out3;
}

// Pixels: the same field, decided one square at a time
vec3 pixels(vec2 u,vec2 q,float size){
  vec2 k=floor(q);
  float a=noise(vec3(k*size*0.7,uFlow*0.34)),b=noise(vec3(k*size*1.15+a*0.6,uFlow*0.24+3.0));
  float dither=hash(k)-0.5,t=0.52+0.62*b;
  t=(floor(t*7.0+dither*0.9)+0.5)/7.0;
  vec3 c=toLinear(pal(t))*(0.80+0.45*hash(k+7.0));
  float blink=smoothstep(0.985,1.0,sin(uFlow*1.6+hash(k+3.0)*6.2832));
  c+=toLinear(pal(0.95))*blink*0.8;
  vec2 e=abs(fract(q)-0.5);
  return c*(1.0-0.55*smoothstep(0.43,0.49,max(e.x,e.y)));
}
