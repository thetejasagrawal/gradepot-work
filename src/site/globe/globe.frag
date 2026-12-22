#version 300 es
// One light, drawn in one full-screen pass behind the page's words. Most of the time it is a globe,
// but its shape is only a distance field, so it can also be the corners of the screen, a beam, a
// picture frame, or letters. What it is made of changes inside it: three lights, starch grains, dyes,
// a photograph, a wall of film frames, or one of the paints in paint.glsl.
//
// programs.js makes a few programs out of this file. Each leaves out what it never shows, by the switches
// WORD, PAINTS, STORY, PICTURE, WALL and BEAM; with all of them on, one program can show everything.
precision highp float;
precision highp sampler3D;
precision highp sampler2DArray;

uniform vec2 uRes;
uniform vec3 uBall;        // centre x, centre y (from the top), and the length its glow is measured in, in pixels
uniform vec3 uBox;         // half its width, half its height, and how round its corners are. A globe is all three alike
uniform float uSquare;     // 0: a globe, 1: flat sided
uniform float uHid;       // 1: the globe is out of sight, only the word is there
uniform vec3 uIris;        // a round opening onto all this: centre x, y, and how wide it is. 0 wide: there is none
uniform vec4 uWord;        // the letters: centre x, y, how many have come (0 to 1), how far they flood (pixels)
uniform vec3 uWide;        // how wide word A and word B are, and how far A has melted into B
uniform vec4 uField;       // the size of their two fields, in widths
uniform vec2 uDeep;        // half the thickness of a stroke, and how tall the word is, in widths
uniform vec4 uGlyph[6];    // the middle of each letter, and half its size, in widths
uniform int uGlyphs;       // how many letters
uniform vec3 uGround[3];   // the colors behind everything, OKLab
uniform float uPale;       // 1: the ground is light
uniform vec2 uSpread;      // on the way to another page: how far the light's ground reaches out from it (1: everywhere), and whether that is the old ground, closing in (1), or the new one (0)
uniform vec3 uGroundWas[3];  // the ground of the page being left
uniform vec2 uPaleWas;       // whether the two grounds are light: the old, the new
uniform vec2 uUnit;        // a paint's unit of length on the globe and on the flat, in pixels
uniform float uWater,uNeon,uPastel,uPrint,uPixels,uFilm;   // the paints, each 0 to 1. A later one covers an earlier one
uniform float uSwirl;      // how strongly the colors fold, higher while scrolling
uniform vec3 uLight;       // where the light comes from
uniform float uLit;        // how much of the light is on
uniform float uAir;        // glow around the globe
uniform float uTable;      // 1: a look is laid over the globe
uniform float uHeld;       // 0: as a fixed table, 1: adapting to the exposure
uniform float uEV;         // stops of extra exposure
uniform vec2 uMood;        // cool to warm, dense to airy
uniform float uColor;      // 0: silver, 1: the colors have filled in
uniform float uRGB;        // three lights: how far apart the red, green and blue lamps stand
uniform float uGrain;      // 1: the picture is made of dyed grains
uniform float uGrainSize;  // in pixels
uniform float uPlate;      // 1: the photograph is laid over the top of the globe
uniform float uDye;        // 0 to 3: how many of cyan, magenta and yellow have been printed
uniform float uTurn;       // 1: the greens have been turned to gold, pixel by pixel
uniform float uGraded;     // 1: the looks are laid over the globe itself
uniform float uKeep;       // 1: a silver globe with one color glowing through it
uniform float uBand;       // the tones that color sits in, 0 (shadow) to 1 (highlight)
uniform vec3 uTint;        // that color, OKLab
uniform float uDim;        // darkens everything, for words on top of a full screen of color
uniform float uShade;      // darkens only the lower left, where words lie on a picture
uniform float uPhoto;      // 1: the globe holds a photograph
uniform vec2 uPhotoSize;
uniform vec3 uLooks;       // look from, look to, how far the second has come in
uniform float uEclipse;    // 1: a dark vessel, only its ring lit; on the way to 0 light fills it from below
uniform sampler3D uTables;
uniform sampler2D uPicture,uPictureB;  // two photographs, and how far the second has come in
uniform vec2 uPhotoSizeB;
uniform float uPhotoMix;
uniform sampler2D uWordA,uWordB;
uniform sampler2D uStir;    // how far the color at each point has been pushed, in screen heights
uniform float uWet;
uniform float uSeed;        // moves the film grain
uniform float uWall;        // 1: the wall of film frames is behind the light
uniform float uWallDim;     // darkens it softly behind the words
uniform float uReel;        // 1: the film paint shows the wall instead of a photograph
uniform vec4 uFrames;       // the wall: how many frames, how far apart rows are in the order, how much of it has loaded, unused
uniform sampler2DArray uFrame;
uniform sampler2D uChance;    // four random numbers to a place
out vec4 frag;

const float N = 17.0, TABLES = 12.0;

#include paint

vec3 look(vec3 c,float id){
  if(id<0.0)return c;                       // before any look
  c=clamp(c,0.0,1.0)*(N-1.0)+0.5;
  return texture(uTables,vec3(c.r/N,c.g/N,(id*N+c.b)/(N*TABLES))).rgb;
}

vec2 toward(vec2 v){float d=length(v);return d>1e-4?v/d:vec2(0.0);}

const vec3 SILVER=vec3(0.95,0.99,1.06);

// 1861: red light from the left, green from above, blue from the right. Together they are white
vec3 lamps(vec3 n,float shade){
  vec3 r=normalize(mix(uLight,vec3(-0.92,0.42,0.16),uRGB)),g=normalize(mix(uLight,vec3(0.0,0.96,0.10),uRGB)),b=normalize(mix(uLight,vec3(0.92,0.42,0.16),uRGB));
  vec3 on=smoothstep(vec3(-0.25+0.60*uRGB),vec3(1.0),vec3(dot(n,r),dot(n,g),dot(n,b)));
  on=(pow(on,vec3(1.5))+0.045)*shade*vec3(1.25,0.85,1.6);
  return on.r*vec3(1.0,0.05,0.03)+on.g*vec3(0.04,0.92,0.10)+on.b*vec3(0.05,0.12,1.0);
}

// The light's own body where its surface faces n: a few wide, slow masses of color under a clear skin, with a
// fine grain in them that shows where the light comes along the surface, near the edge, and is hardly there
// in the middle. `size` is its radius in pixels, `quiet` takes the grain away (1: all of it)
vec3 surface(vec3 n,vec3 from,float size,float quiet){
  mat2 tip=rot(-0.35),turn=rot(uFlow*0.45);
  vec3 p=from;
  p.xy=tip*p.xy;
  p.xz=turn*p.xz;
  // the wide masses, bent a little by a slow current
  vec3 g,q=p*vec3(1.0,1.25,1.0);
  float a=swell(p*0.50+vec3(0.0,uFlow*0.28,3.1),g);
  q+=cross(g,p)*0.060*(0.5+uSwirl);
  float broad=swell(q*vec3(0.62,0.85,0.62)+vec3(2.0,uFlow*0.20,a*0.4),g),h=broad*0.60;
  vec3 slope=g*0.30;
  // the grain, from folds to threads. Where it is too fine for the screen it is left out
  vec3 across=max(abs(dFdx(q)),abs(dFdy(q)));
  float rim=1.0-n.z,px=max(max(across.x,across.y),max(across.z,1.0/size));
  float along=(0.42+0.58*smoothstep(0.10,0.75,rim))*(1.0-0.88*quiet),near=1.0-0.48*smoothstep(0.5,1.1,size/uRes.y);   // calmer still seen from close by
  float seen=(1.0-smoothstep(0.10,0.30,px*2.2))*along;
  float mid=noise(q.yzx*vec3(2.5,1.4,1.4)+vec3(uFlow*0.16,9.0,broad*0.5),g);
  h+=mid*0.20*seen;slope+=g.zxy*0.17*seen*near;
  seen=(1.0-smoothstep(0.10,0.30,px*6.0))*along;
  float v=noise(q.yzx*vec3(6.6,3.0,3.0)+vec3(3.0,uFlow*0.14,mid*0.5),g);
  h+=v*0.09*seen;slope+=g.zxy*0.115*seen*near;
  seen=(1.0-smoothstep(0.10,0.30,px*17.0))*along;
  float small=fine(q.yzx*vec3(19.0,8.0,8.0)+vec3(1.0,v*0.8,uFlow*0.16),g);
  h+=small*0.05*seen;slope+=g.zxy*0.17*seen*near;
  seen=(1.0-smoothstep(0.08,0.26,px*48.0))*along;
  float thread=fine(q.yzx*vec3(56.0,20.0,20.0)+vec3(small*0.7,v,0.0),g);
  h+=thread*0.025*seen;slope+=g.zxy*0.20*seen;
  // back to where the light is
  slope.xz=slope.xz*turn;
  slope.xy=slope.xy*tip;
  vec3 up=slope-n*dot(slope,n),m=normalize(n-up*0.40);
  float facing=dot(n,uLight),raking=dot(m,uLight);
  // the light goes a little way round, then falls quietly into the dark
  float lit=smoothstep(-0.30,1.0,facing),dusk=1.0-smoothstep(-0.05,0.70,facing);
  float relief=clamp(raking-facing,-0.6,0.6)*(0.70+0.35*dusk);
  float deep=smoothstep(-0.45,0.45,h);                 // 0 in a fold, 1 on its crest
  // in a fold the light has further to come, so it is a deeper color, not a grayer one
  float t=0.05+lit*sqrt(lit)*0.78+broad*0.20*smoothstep(0.0,0.35,lit)*(1.0-0.35*lit)-(1.0-deep)*0.06*lit+relief*0.085;
  float power=mix(0.016,1.12,lit*lit)*mix(0.84,1.05,deep)*(1.0+relief*0.70);
  vec3 col=toLinear(pal(t))*max(power,0.0);
  // a second mass of light, further in, seen through the first
  float inner=smoothstep(-0.25,0.75,swell(p*0.70+vec3(4.0,uFlow*0.24,8.0)+a*0.3));
  col+=toLinear(pal(0.26+0.46*lit))*inner*(0.03+0.97*lit*lit)*0.20;
  // grains that catch the light: the few places where a thread turns its side to it
  float turned=max(raking-facing-0.10,0.0)*seen;
  col+=toLinear(pal(min(t+0.20,0.97)))*min(turned*turned*9.0,1.0)*smoothstep(0.05,0.35,lit)*(1.0-0.5*lit);
  // the clear skin: nothing at the middle, thicker toward the edge, where the light comes along it and
  // lies over everything behind like haze
  float haze=rim*rim*rim,edge=haze*lit;
  col=mix(col,toLinear(pal(mix(0.26,0.82,smoothstep(0.05,0.8,lit))+0.08*broad))*(0.10+1.05*lit*lit),min(haze*rim*0.80*smoothstep(0.1,0.7,lit),1.0));
  col+=toLinear(pal(mix(0.42,0.88,smoothstep(0.0,0.75,lit))+broad*0.06))*edge*0.42+toLinear(pal(0.98))*pow(rim,16.0)*pow(lit,1.5)*1.25;
  // its source, reflected in the skin
  float gloss=max(dot(normalize(mix(n,m,0.10)),normalize(uLight+vec3(0.0,0.0,1.05))),0.0);
  gloss*=gloss;gloss*=gloss;gloss*=gloss;gloss*=gloss;
  float spot=gloss*gloss;spot*=spot;spot*=spot;
  col+=(toLinear(pal(0.95))*spot*0.10+toLinear(pal(min(t+0.12,0.95)))*gloss*0.035)*smoothstep(0.1,0.6,lit);

  float y=luma(col);
  vec3 silver=SILVER*pow(y,0.92)*1.12;
  // color arrives, and leaves, as one broad soft wave from where the light is
  float w=smoothstep(0.0,0.75,uColor*1.85-0.55*(1.0-facing)-0.10*(1.0+broad));
#if STORY
  if(uKeep>0.001){
    float near=1.0-smoothstep(0.03,0.40,abs(clamp(t,0.0,1.0)-uBand));
    vec3 one=toLinear(uTint);
    one*=(pow(y,1.25)*0.95+0.022*(1.0-uBand))/max(luma(one),1e-3)*(1.0+0.9*pow(1.0-uBand,3.0));
    one+=SILVER*edge*0.22;
    silver*=mix(1.0,0.62,uKeep);
    col=mix(col,mix(silver,min(one,vec3(1.6)),near),uKeep);
  }
#endif
  col=mix(silver,col,w);
#if STORY
  if(uRGB>0.001)col=mix(col,lamps(mix(n,m,0.8),(0.62+0.5*deep)*(1.0+relief*0.7))+edge*0.2*lamps(n,1.0),smoothstep(0.0,0.30,uRGB));
#endif
  return col;
}

// A look arrives as a broad soft wave of light, from the upper left
float wave(vec2 p,float along){return smoothstep(0.0,0.55,along*1.75-0.12-length(p-vec2(-0.35,-0.55))*0.60);}

// A paint, or a picture, crosses from left to right as one soft, even front. x: 0 where it comes in, 1 where it ends
float front(float x,float along){return along<=0.0?0.0:along>=0.999?1.0:smoothstep(0.0,1.0,(along*1.26-x)/0.26);}

#if PICTURE
// A photograph a little larger than its own pixels keeps its edges: nine readings done as five (Catmull-Rom)
vec3 crisp(sampler2D tex,vec2 at,vec2 size,float lod){
  if(lod>0.35)return textureLod(tex,at,lod-0.35).rgb;
  vec2 s=at*size,c=floor(s-0.5)+0.5,f=s-c;
  vec2 w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f);
  vec2 w=w1+w2,o=(c+w2/w)/size,a=(c-1.0)/size,b=(c+2.0)/size;
  vec3 sum=textureLod(tex,o,0.0).rgb*w.x*w.y+textureLod(tex,vec2(o.x,a.y),0.0).rgb*w.x*w0.y+textureLod(tex,vec2(o.x,b.y),0.0).rgb*w.x*w3.y+textureLod(tex,vec2(a.x,o.y),0.0).rgb*w0.x*w.y+textureLod(tex,vec2(b.x,o.y),0.0).rgb*w3.x*w.y;
  return max(sum/(w.x*w.y+w.x*(w0.y+w3.y)+w.y*(w0.x+w3.x)),0.0);
}
// A photograph: held in the globe as in a glass ball, or lying flat in whatever else the light has become
vec3 photo(vec2 q,vec2 half_,float flat_){
  float d=dot(q,q),shape=half_.x/half_.y;
  vec3 c=vec3(0.0);
  for(int i=0;i<2;i++){
    if((i==0&&uPhotoMix>0.999)||(i==1&&uPhotoMix<0.001))continue;
    vec2 size=i==0?uPhotoSize:uPhotoSizeB;
    float b=size.x/size.y;
    vec2 fit=b>shape?vec2(shape/b,1.0):vec2(1.0,b/shape);
    vec2 at=q*mix(0.80+0.2037*(1.0-exp(-1.8*d)),0.97,flat_)*0.5*fit+0.5;
    float lod=log2(max(size.y*fit.y*0.485/half_.y,1e-3));
    vec3 one=i==0?crisp(uPicture,at,size,lod):crisp(uPictureB,at,size,lod);
    c=i==0?one:mix(c,one,uPhotoMix<0.999?wave(q,uPhotoMix):1.0);
  }
  float w=wave(q,uLooks.z),crest=w*(1.0-w)*step(0.5,abs(uLooks.x-uLooks.y));
  c=decode(mix(look(c,uLooks.x),look(c,uLooks.y),w))*(1.0+1.1*crest)+toLinear(pal(0.74))*crest*0.22;
  return c*(1.0-0.62*pow(min(d,1.0),5.0)*(1.0-smoothstep(0.0,0.25,flat_)));
}
#endif

#if WALL
// The wall: film frames on the inside of a wide drum, with us a little in front of its middle. Rows drift past
// one another, and scrolling moves them on. `in_` comes back 1 on a frame and 0 in the gaps
vec3 wall(vec2 px,float near,out float in_,out float far){
  const float BACK=0.42,EACH=0.275,SHAPE=704.0/296.0,GAP=0.030,ROUND=0.055;
  vec3 d=vec3((px-uRes*vec2(0.5,0.47))/uRes.y,near);
  float dd=dot(d.xz,d.xz),bz=BACK*d.z;
  float s=(sqrt(max(bz*bz+dd*(1.0-BACK*BACK),0.0))-bz)/dd;
  vec3 hit=d*s;
  far=length(hit)/(1.0-BACK);                                   // 1 straight ahead, more toward the sides
  float each=EACH*clamp(uRes.x/uRes.y/1.5,0.55,1.0);
  vec2 at=vec2(atan(hit.x,hit.z+BACK)/each,hit.y/each*SHAPE);
  float row=floor(at.y);
  float way=mod(row,2.0)<0.5?1.0:-1.0;
  vec2 dx=dFdx(at),dy=dFdy(at);
  at.x+=fract(row*0.37)+way*uFlow*(0.30+0.06*sin(row*2.4));
  vec2 cell=vec2(floor(at.x),row),f=fract(at);
  // the frame itself, with a small even gap round it and one corner radius
  vec2 e=abs(f-0.5)*vec2(SHAPE,1.0)-(vec2(SHAPE,1.0)*0.5-GAP-ROUND);
  float edge=length(max(e,0.0))+min(max(e.x,e.y),0.0)-ROUND;
  float soft=0.75*max(length(dx)*SHAPE,length(dy));
  in_=1.0-smoothstep(-soft,soft,edge);
  float layer=mod(cell.x+cell.y*uFrames.y+44.0,uFrames.x);       // 44: the most colorful of them first
  vec2 uv=(f-0.5)/(1.0-2.0*GAP*vec2(1.0/SHAPE,1.0))+0.5;
  return textureGrad(uFrame,vec3(uv,layer),dx*0.8,dy*0.8).rgb;
}
#endif

// How dark the vessel still is at height y (-1 top, 1 bottom): light fills it from below
float empty(float y){return 1.0-smoothstep(0.0,0.75,(1.0-uEclipse)*1.75-(0.5-y*0.5));}

// The light around it. o: how far outside, in glow lengths; dir: which way out
vec3 air(float o,vec2 dir,float word){
  float side=smoothstep(-0.55,0.95,dot(vec2(dir.x,-dir.y),normalize(uLight.xy+vec2(1e-4))));
  side=mix(mix(side,0.55+0.45*side,max(uEclipse,word)),1.0,uSquare);
  float tone=0.60+0.15*swell(vec3(dir*0.9,uFlow*0.5));
  float glow=exp(-o*30.0)*0.80+exp(-o*8.5)*0.20+exp(-o*2.6)*0.035;
  vec3 c=toLinear(pal(tone-o*0.28))*glow;
  // the thin bright line where the air is thickest
  c+=toLinear(pal(0.97))*exp(-o*150.0)*0.85*side*side*(1.0-word);
#if STORY
  if(uKeep>0.001)c=mix(c,mix(SILVER*luma(c),toLinear(uTint)*glow,0.8)*0.75,uKeep);
#endif
  c=mix(SILVER*luma(c)*1.1,c,smoothstep(0.15,0.75,uColor));
#if STORY
  if(uRGB>0.001)c=mix(c,lamps(vec3(dir.x,-dir.y,0.0),0.9)*glow,smoothstep(0.0,0.30,uRGB));
#endif
  return c*side*uAir*(1.0-uPhoto*0.45);
}

#if BEAM
// The light round a beam: pulses run along it, and thin streaks run beside it
vec3 rays(vec2 px,float o){
  float x=px.x/uRes.y,y=(px.y-uBall.y)/uRes.y;
  float run=noise(vec3(x*0.9-uFlow*7.0,2.0,uFlow)),pulse=smoothstep(-0.5,0.7,noise(vec3(x*1.4-uFlow*11.0,8.0,uFlow)));
  float wide=noise(vec3(x*0.30-uFlow*2.0,5.0,uFlow*0.6));
  vec3 c=toLinear(pal(0.50+0.26*run))*(exp(-o*26.0)*1.5+exp(-o*8.0)*0.42)*(0.35+1.15*pulse)+toLinear(pal(0.46+0.24*wide))*(exp(-o*4.2)*0.30+exp(-o*1.9)*0.13);
  for(int i=0;i<12;i++){
    float k=float(i),off=(hash(vec2(k,3.0))-0.36)*0.50,far=abs(y-off);
    if(far>0.05)continue;
    float s=hash(vec2(k,3.0)),v=1.0+2.2*hash(vec2(k,7.0)),at=fract(px.x/uRes.x*0.55-uFlow*v*2.6+s*7.0);
    float line=exp(-far/0.0011)+exp(-far/0.008)*0.16;
    c+=toLinear(pal(0.45+0.5*fract(k*0.618)))*line*pow(at,7.0)*smoothstep(1.0,0.985,at)*(1.0-1.3*abs(off))*0.95;
  }
  return c*uAir*0.62;
}
#endif

// A ground: one color, or a slow wash of three
vec3 wash(vec2 px,vec3 three[3]){
  if(dot(abs(three[0]-three[1])+abs(three[0]-three[2]),vec3(1.0))<1e-4)return toLinear(three[0]);
  vec2 u=px/uRes.y;
  float a=swell(vec3(u*0.55,uFlow*0.16+20.0)),b=swell(vec3(u*0.45+7.0,uFlow*0.13));
  vec3 c=mix(three[0],three[1],smoothstep(-0.55,0.55,a));
  return toLinear(mix(c,three[2],smoothstep(-0.25,0.75,b)));
}
// What is behind everything. On the way to another page one ground gives way to the other as light does:
// from the edge of the globe outward. pale: 1 where it is light
vec3 ground(vec2 px,out float pale){
  pale=uPale;
  vec3 c;
  if(uSpread.x>0.9999&&uSpread.y<0.5)c=wash(px,uGround);
  else{
    float far=max(length(px-uBall.xy)-uBall.z,0.0)/length(uRes),edge=uSpread.x*1.55;
    float near=1.0-smoothstep(edge-0.55,edge,far),new_=mix(near,1.0-near,uSpread.y);
    pale=mix(uPaleWas.x,uPaleWas.y,new_);
    if(new_<0.001)c=wash(px,uGroundWas);
    else if(new_>0.999)c=wash(px,uGround);
    // the eye sees the front as even when it is mixed as the eye sees, not as light adds up
    else c=decode(mix(encode(wash(px,uGroundWas)),encode(wash(px,uGround)),new_));
  }
#if PAINTS
  if(uWater>0.001)c*=1.0+uWater*0.06*(tooth(px)-0.5);
#endif
  return c;
}

// The light itself: s is where that is on a globe (0 middle, 1 edge), from where its color was before it
// was stirred, deep how far inside the edge (in glow lengths), size its radius in pixels
vec3 body(vec2 s,vec2 from,float deep,float size){
  float d=length(s),e=length(from);
  if(d>0.9999)s*=0.9999/d;
  if(e>0.9999)from*=0.9999/e;
  float dark=0.0;
  if(uEclipse>0.001)dark=empty(s.y);
  vec3 n=vec3(s.x,-s.y,sqrt(max(1.0-dot(s,s),0.0))),c=vec3(0.0);
  // a full eclipse as the corners of the screen shows nothing of the globe itself
  if(uSquare*dark<0.999)c=surface(n,vec3(from.x,-from.y,sqrt(max(1.0-dot(from,from),0.0))),size,dark);
  if(uEclipse>0.001){
    vec2 out_=toward(s);
    float side=0.55+0.45*smoothstep(-0.55,0.95,dot(vec2(out_.x,-out_.y),normalize(uLight.xy+vec2(1e-4))));
    float rim=pow(clamp(1.0-deep,0.0,1.0),38.0)*1.1;
    if(uSquare>0.01){
      // as the corners of the screen it runs round the edge, and reaches a long way in
      float run=swell(vec3(s*0.95,uFlow*0.55)),far=0.75+0.45*noise(vec3(s*1.7+9.0,uFlow*0.8));
      vec3 lit=toLinear(pal(0.60+0.42*run));
      lit=mix(SILVER*luma(lit),lit,smoothstep(0.1,0.8,uColor));
      vec3 frame=lit*(exp(-deep*46.0)*1.15+exp(-deep*13.0)*0.30*far+exp(-deep*4.6)*0.085*far);
      c=mix(c*mix(1.0,rim*side,dark),frame,uSquare*dark);
    }else c*=mix(1.0,rim*side,dark);
    c+=c*dark*(1.0-dark)*0.8*(1.0-uSquare);
  }
  return c;
}

#if WORD
// The letter a place in the word belongs to (its number, counted from the front), by which is nearest
int letterAt(vec2 q){
  int best=0;float least=1e9;
  for(int i=0;i<uGlyphs;i++){vec2 d=max(abs(q-uGlyph[i].xy)-uGlyph[i].zw,0.0);float e=dot(d,d);if(e<least){least=e;best=i;}}
  return best;
}
// Letters come, and go, one after another: how far letter i has come when `along` of the word has
float turnOf(int i,float along){float n=float(uGlyphs);return smoothstep(0.0,1.0,along*(1.0+(n-1.0)*0.42)-float(i)*0.42);}
#if PAINTS
// A sign is switched on letter by letter: off, a few uneven flickers, then steady. Also how far it has got
vec2 lampOf(float i,float along){
  float mine=clamp(along*(1.0+0.16*float(uGlyphs))-i*0.16,0.0,1.0),x=(mine-0.30)/0.70*9.0+hash(vec2(i,4.0))*1.2,f=hash(vec2(floor(x*2.0),i+2.0));
  float on=mine>=0.999?1.0:x<1.6?0.0:smoothstep(x<4.6?0.62:x<7.0?0.35:0.06,x<4.6?0.70:x<7.0?0.45:0.10,f)*(x<4.6?0.45:x<7.0?0.8:1.0);
  return vec2(on,smoothstep(0.0,0.30,mine));
}
#endif
// Light falls on everything near it, so between two letters it is a share of both. The dot counts as the first
vec2 between(vec2 q,float dot_,bool sign_){
  vec2 sum=vec2(0.0);float all=0.0;
  for(int i=-1;i<uGlyphs;i++){
    vec2 d=i<0?vec2(max(dot_,0.0),0.0):max(abs(q-uGlyph[i].xy)-uGlyph[i].zw,0.0);
    float w=1.0/(dot(d,d)+2e-5);
#if PAINTS
    sum+=w*(sign_?lampOf(float(i+1),uNeon):vec2(i<0?1.0:turnOf(i,uWord.z)));
#else
    sum+=w*(i<0?1.0:turnOf(i,uWord.z));
#endif
    all+=w;
  }
  return sum/all;
}
// How far q (in widths) is from a word's edge, from the line down the middle of its strokes, and from the line
// a tube takes round it. Off its field, the way back to the field is added
vec3 letters(sampler2D field,vec2 q,vec2 size){
  vec2 h=size*0.5-0.004,k=clamp(q,-h,h);
  return textureLod(field,k/size+0.5,0.0).rgb+length(q-k);
}
#endif

#if WORD&&PAINTS
// One glass tube of a sign. d: how far from its middle, r: how thick it is, on: how bright it burns
vec3 tube(float d,float r,vec3 hue,float on,float soft,float wide){
  float t=d/r,in_=1.0-smoothstep(1.0-soft,1.0+soft,t),round_=sqrt(max(1.0-min(t*t,1.0),0.0));
  // white-hot down the middle, its own color where the glass turns away
  vec3 gas=mix(hue*1.35,vec3(1.0,0.97,0.95)*2.0,smoothstep(0.62,0.98,round_)*0.92*(1.0-0.75*smoothstep(0.2,0.8,soft)));
  vec3 glass=vec3(0.026,0.026,0.032)+vec3(0.15)*exp2(-pow((t-0.42)*8.4,2.0));       // unlit, it is only glass
  float h=r*2.6,far=r*17.0;
  // what falls on the wall, by how far away the tube is
  vec3 glow=hue*(0.80*h*h/(d*d+h*h)*exp2(-d/(r*15.0))+wide*far*far/(d*d+far*far)*exp2(-d/(r*46.0)))+hue*exp2(-max(d-r,0.0)/(r*0.55))*0.70;
  return mix(glow*on,mix(glass,gas,on),in_*(1.0-0.45*soft));
}
#endif

float melt(float a,float b,float k){float h=max(k-abs(a-b),0.0)/k;return min(a,b)-h*h*k*0.25;}

#if STORY
vec4 chance(vec2 k){return texelFetch(uChance,ivec2(k)&255,0);}

// The photograph laid over the top of the globe, so its horizon follows the globe's own
vec3 plate(vec2 p){
  float wide=2.0*asin(min(uRes.x*0.5/uBall.z,0.96)),tall=max((uRes.y-uBall.y)/uBall.z+1.0,0.2);
  float b=uPhotoSize.x/uPhotoSize.y,s=max(wide/b,tall);      // the photograph's height, in radii
  // round the globe on a wide screen; on a tall one, where its middle shows, straight down from its edge
  vec2 lie=mix(vec2(atan(p.x,-p.y),1.0-length(p)),vec2(p.x*1.04,p.y+sqrt(max(1.0-p.x*p.x,0.0))),smoothstep(0.55,0.85,tall));
  vec2 at=vec2(lie.x/(s*b)+0.5,(lie.y-tall*0.5)/s+mix(0.5,0.60,smoothstep(1.0,2.5,wide/tall)));
  // no finer than the grains it is seen through
  float fine=max(1.0,uGrainSize*0.9*smoothstep(0.0,0.3,uGrain))*uPhotoSize.y/(s*uBall.z);
  vec3 c=decode(textureLod(uPicture,at,log2(max(fine,1.0))).rgb);
  float n=sqrt(max(1.0-dot(p,p),0.0));
  return c*(1.0+0.9*pow(1.0-n,5.0));
}

// One dye's grains around q, in grain widths: how much of its light comes through here
float beads(vec2 q,float seed,float blur,float here){
  vec2 id=floor(q);
  float sum=0.0;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 k=id+vec2(i,j);
    vec4 r4=chance(k+seed);
    float h=r4.x,h2=r4.y,turn=h*6.2832+uFlow*(1.2+h2);
    vec2 c=k+0.5+0.30*(vec2(h2,r4.z)*2.0-1.0)+0.07*vec2(cos(turn),sin(turn));
    // every grain swells up at its own moment, and lies at its own depth, a little in or out of focus
    float grown=smoothstep(0.0,1.0,(here-h*0.55)/0.45),r=(0.40+0.34*h2*h2)*grown+1e-3,soft=0.14+0.60*h*h+blur;
    float t=length(q-c)/r;
    // light gathers toward the rim of a clear bead
    sum+=(1.0-smoothstep(1.0-soft,1.0+soft*0.5,t))*(0.62+0.50*min(t*t,1.0))*(0.72+0.56*h2)*grown;
  }
  return sum;
}

// 1907: the picture seen through dyed grains of starch. Each lets one part of its light through,
// so the closer they lie together the more they are the picture itself
vec3 starch(vec2 p,vec3 c){
  float d=length(p),face=sqrt(max(1.0-d*d,0.0)),one=uGrainSize/uBall.z;
  vec2 q=(p*(asin(d)/max(d,1e-4))+vec2(0.0,1.30))/one;          // lying on the globe, pulled back from near its top
  float px=uGrainSize*mix(face,1.0,0.25),blur=clamp(1.6/px,0.0,0.6);
  float here=clamp(uGrain*1.7-0.7*smoothstep(0.0,1.3,length(p-vec2(-0.1,-1.0))),0.0,1.0);
  vec3 let=vec3(beads(rot(0.35)*q,3.0,blur,here),beads(rot(1.15)*q+17.0,51.0,blur,here),beads(rot(2.05)*q-29.0,97.0,blur,here));
  // orange, green and violet, mixed so that equal parts of all three give the picture back
  vec3 lit=let/0.72*max(c,0.0);
  vec3 dots=lit.r*vec3(0.90,0.20,0.04)+lit.g*vec3(0.06,0.70,0.12)+lit.b*vec3(0.04,0.10,0.84);
  dots=mix(dots,c*(0.35+dot(let,vec3(0.30))),0.42);
  float close=smoothstep(2.2,7.0,px);
  return mix(c,dots,close*smoothstep(0.0,0.5,here));
}
#endif

void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y),wet=px;
#if PAINTS||PICTURE
  if(uWet>0.5)wet=px-texture(uStir,px/uRes).xy*uRes.y;
#endif
  vec2 p=(px-uBall.xy)/uBall.z;

  // the shape: a box with round corners, which is a globe when it is as round as it is wide
  vec2 a=abs(px-uBall.xy)-(uBox.xy-uBox.z);
  float ball=length(max(a,0.0))+min(max(a.x,a.y),0.0)-uBox.z,hole=uIris.z>0.0?1.0:0.0;
  // seen through a round opening, until that is wider than the box
  vec2 eye=uBall.xy;
  float round_=min(uBox.x,uBox.y);
  float box=ball;
  if(hole>0.5){eye=uIris.xy;round_=uIris.z;ball=max(ball,length(px-eye)-uIris.z);}
  if(uHid>0.5)ball=1e6;
  float sd=ball,halo=ball,flat_=uSquare,come=1.0,shine=1.0,across=0.5+0.5*mix((wet.x-eye.x)/round_,(wet.x-uBall.x)/uBox.x,uSquare);
#if WORD
  int mine=0;
  if(uWord.z>0.001){
    vec2 q=(px-uWord.xy)/uWide.x;
    across=q.x+0.5+q.y*0.10;
    float on=1.0,big=1.0;
    if(uWord.z<0.999){
      // each letter comes forward a little as its light comes on, the nearest to the dot first
      mine=letterAt(q);
      on=turnOf(mine,uWord.z);
      big=mix(0.94,1.0,on);
      shine=between(q,uHid>0.5?10.0:(length(px-uBall.xy)-uBall.z)/uWide.x,false).x;
      shine*=shine;
      q=uGlyph[mine].xy+(q-uGlyph[mine].xy)/big;
    }
    float w=letters(uWordA,q,uField.xy).r*big*uWide.x,whole=w;
    if(uWord.z<0.999){
      // their glow is that of the whole word, so it has no seams between two letters
      whole=letters(uWordA,(px-uWord.xy)/uWide.x,uField.xy).r*uWide.x;
      // nothing of the letters beside it
      vec2 own=abs(q-uGlyph[mine].xy)-uGlyph[mine].zw-0.002;
      w=max(w,max(own.x,own.y)*uWide.x);
    }
    if(uWide.z>0.001)w=mix(w,letters(uWordB,(px-uWord.xy)/uWide.y,uField.zw).r*uWide.y,uWide.z)+uWide.x*0.10*uWide.z*(1.0-uWide.z);
    w-=uWord.w;
    sd=min(ball,w);
    halo=uWord.z<0.999?min(ball,whole-uWord.w):sd;
    flat_=max(flat_,smoothstep(-6.0,6.0,ball-w));
    come=mix(1.0,on,flat_);
    shine=mix(1.0,shine,flat_);
  }
#endif
  float inside=(1.0-smoothstep(-0.75,0.75,sd))*come;
  vec2 at=(px-uBall.xy)/uBox.xy,from=(wet-uBall.xy)/uBox.xy;
  // a square laid smoothly over a round, by just as much as its corners stick out
  float out_=1.0-0.29289*uBox.z/min(uBox.x,uBox.y),lay=clamp((1.0-0.70711/out_)/max(1.0-sqrt(1.0-out_*out_*0.5),1e-4),0.0,1.0);
  vec2 s=mix(at,at*sqrt(max(1.0-at.yx*at.yx*0.5,0.0)),lay),t=mix(from,from*sqrt(max(1.0-from.yx*from.yx*0.5,0.0)),lay);
  if(hole>0.5){s=mix((px-eye)/round_,s,uSquare);t=mix((wet-eye)/round_,t,uSquare);}
  float d=length(s);
  vec3 col=vec3(0.0);

  float show=0.0;
#if PICTURE
  show=max(uPhoto,uFilm>0.001?front(across,uFilm):0.0);
#endif
#if WORD&&PAINTS
  // a sign's letters are not filled
  bool sign_=uNeon>0.001&&uWord.z>0.001,unlit=uNeon>0.999&&uWord.z>0.001&&uPastel+uPrint+uPixels+uFilm<0.001;
#else
  const bool sign_=false,unlit=false;
#endif
  if(inside>0.0&&!unlit&&(show<0.999||uSquare*uEclipse>0.001)){
    float size=round_;
#if WORD
    if(flat_>0.001&&uWord.z>0.001){
      // letters are a window onto one large globe behind them
      vec2 big=vec2(uRes.x*0.62,uRes.y*0.95),m=uRes*vec2(0.5,0.62);
      s=mix(s,(px-m)/big,flat_);
      t=mix(t,(wet-m)/big,flat_);
      size=mix(size,big.x,flat_);
    }
#endif
#if PAINTS
    // how far each paint has crossed here. What is quite covered by the next one is not worked out
    float wet_=front(across,uWater),tubes=uWord.z>0.001?0.0:front(across,uNeon),milk=front(across,uPastel),dots=front(across,uPrint),turned=0.0;
    vec2 on=hole>0.5?(wet-eye)/round_:from;
    float e=min(length(on),1.0),unit=mix(uUnit.x,uUnit.y,flat_);
    vec2 curved=on*mix(asin(e*0.98)/max(e,1e-3),1.0,uSquare)*(hole>0.5?vec2(round_):uBox.xy)/uUnit.x;
    vec2 u=mix(curved,(wet-uRes*0.5)/uUnit.y,flat_);
    float wide=max(uRes.y/58.0,7.0);
    // the squares turn over one by one as the front passes
    if(uPixels>0.001)turned=step(0.5,front(across+(hash(floor(u*unit/wide)+5.0)-0.5)*0.16,uPixels));
    float full=max(max(max(wet_,tubes),max(milk,dots)),turned),flatly=1.0-flat_;
    if(full<0.999||uSquare*uEclipse>0.001)col=body(s,t,-sd/uBall.z,size);
    if(full>0.0){
      vec3 c=col;
      if(wet_>0.0&&max(max(tubes,milk),max(dots,turned))<0.999)c=mix(c,water(u,wet),wet_);
      if(tubes>0.0&&max(milk,max(dots,turned))<0.999)c=mix(c,neon(u,unit),tubes);
      if(milk>0.0&&max(dots,turned)<0.999)c=mix(c,pastel(u),milk);
      if(dots>0.0&&turned<0.999)c=mix(c,halftone(u,wet,max(uRes.y/92.0,5.0)),dots);
      if(turned>0.0)c=pixels(u,u*unit/wide,wide/unit);
      // on the globe a paint still turns away from the light at its edge
      vec3 n=vec3(s.x,-s.y,sqrt(max(1.0-min(dot(s,s),1.0),0.0)));
      float lit=smoothstep(-0.75,0.9,dot(n,uLight));
      col=mix(c,mix(col,c*(0.32+0.78*lit)+c*pow(1.0-n.z,3.0)*0.5,full),flatly);
    }
#else
    col=body(s,t,-sd/uBall.z,size);
#endif
#if STORY
    vec2 lie=d>0.9999?p/max(length(p),1e-4)*0.9999:p;
    if(uPlate>0.001)col=mix(col,plate(lie),uPlate);
    if(uGrain>0.001)col=starch(lie,col);
#endif
  }
#if STORY
  if(uDye<2.999&&inside>0.0){
    // 1932: a white picture, then cyan, magenta and yellow dye soak in, one after another
    float top=max(max(col.r,col.g),max(col.b,1e-4)),from=0.5+0.5*dot(p,vec2(0.55,0.55));
    vec3 roll=smoothstep(0.0,0.40,clamp(vec3(uDye)-vec3(0.0,1.0,2.0),0.0,1.0)*1.5-from);
    col=mix(SILVER*mix(top,luma(col)*1.25,0.5),col,roll);
  }
  if(uTurn>0.001&&inside>0.0){
    // 2000: one color changed and the rest left alone, a pixel at a time
    float size=max(uRes.y/76.0,7.0);
    vec2 k=floor(px/size),c=((k+0.5)*size-uBall.xy)/uBall.z;
    float w=clamp((uTurn*1.75-0.25-length(c-vec2(-0.2,-1.0))*0.85+(hash(k)-0.5)*0.40)*6.0,0.0,1.0);
    float green=smoothstep(0.0,0.10,col.g-max(col.r*0.92,col.b*0.75))+smoothstep(0.02,0.30,col.g-col.b)*0.6;
    vec3 gold=vec3(col.g*0.98+col.r*0.18,col.g*0.58+col.r*0.10,col.b*0.30+col.g*0.05);
    col=mix(col,gold,w*clamp(green,0.0,1.0))*(1.0+0.35*w*(1.0-w)*4.0*hash(k+3.0));
  }
#endif
#if BEAM
  // a beam: flat, and hardly any height left
  float thin=uSquare*smoothstep(0.08,0.015,uBox.y/uRes.y);
  if(thin>0.001)col=mix(col,toLinear(pal(0.97))*1.7,thin);
#endif
  vec3 behind=vec3(0.0);
  if(inside<1.0||sign_){
    vec2 dir=toward(px-eye);
    if(uSquare>0.001)dir=mix(dir,toward((px-uBall.xy)/uBox.xy),uSquare);
#if WORD
    if(uWord.z>0.001)dir=mix(dir,toward((px-uWord.xy)/uRes*vec2(1.0,1.6)),flat_);
#endif
    float o=max(halo,0.0)/uBall.z;
    vec3 a=vec3(0.0);
#if BEAM
    if(thin<0.999)
#endif
    a=air(o,dir,uWord.z>0.001?flat_:0.0)*shine;
#if WORD
    // a letter that goes dark is dark, not full of its own glow
    if(uWord.z>0.001&&uWord.z<0.999)a*=1.0-(1.0-smoothstep(-0.75,0.75,sd))*flat_;
#endif
#if BEAM
    if(thin>0.001)a=mix(a,rays(px,o),thin);
#endif
#if STORY
    if(uTurn>0.001)a=mix(a,vec3(a.g*0.98+a.r*0.18,a.g*0.58+a.r*0.10,a.b*0.3),uTurn);
    if(uDye<2.999)a=mix(SILVER*luma(a)*1.1,a,uDye/3.0);
#endif
    float pale;
    vec3 g=ground(px,pale);
#if WALL
    if(uWall*uFrames.z>0.001){
      float in_,far;
      vec3 film=wall(px,0.92,in_,far);
      // lit by the light itself: strong and in its color close to it, faint and as it is further off
      float rise=max(sd,0.0)/uRes.y;
      vec3 warm=toLinear(pal(0.72));
      warm=mix(vec3(luma(warm)),warm,uColor);
      film*=(0.30+0.26*exp(-rise*2.0)+warm*exp(-rise*6.0)*1.3)*pow(far,-3.0);
      // darker toward the top and the sides, and dark behind the words, softly
      vec2 w=px/uRes-vec2(0.5,0.36),v=px/uRes-vec2(0.5,0.62);
      film*=(1.0-0.75*smoothstep(0.25,0.95,length(v*vec2(1.25,1.15))))*max(1.0-uWallDim*1.25*exp(-dot(w*w,vec2(3.2,8.0))),0.06);
      g=mix(g,g+film*in_,uWall*uFrames.z);
    }
#endif
    // over a light ground the glow is a stain, not more light
    float top=max(max(a.r,a.g),max(a.b,1e-4));
    behind=mix(g+a,mix(g,a/top,min(top,1.0)*0.55),pale);
#if WORD&&PAINTS
    // whatever paint comes after it crosses over it
    float later=max(max(front(across,uPastel),front(across,uPrint)),max(front(across,uPixels),front(across,uFilm)));
    if(sign_&&later<0.999){
      // the word as a sign: one tube round every letter and one down the middle of its strokes
      float floor_=uWord.y+uWide.x*(uDeep.y*0.5+0.050),under=max(px.y-floor_,0.0)/uRes.y;
      vec2 at2=px;
      float soft=0.10;
      if(under>0.0){
        // a wet floor: the sign again, upside down, drawn out and broken by the ripples
        vec3 rip;
        noise(vec3(px.x/uRes.y*2.2,sqrt(under+0.004)*22.0,uFlow*0.8),rip);
        at2.y=floor_-(px.y-floor_)*1.10+rip.y*under*uRes.y*0.050;
        at2.x+=rip.x*under*uRes.y*0.045;
        soft=min(0.45+under*2.6,1.0);
      }
      vec2 q=(at2-uWord.xy)/uWide.x;
      vec3 f=letters(uWordA,q,uField.xy)*uWide.x;
      float r=uDeep.x*uWide.x*0.125*(1.0+under*4.0);
      // the dot is a sign too: two rings
      float c=length(at2-uBall.xy)-uBall.z,edge=uBall.z*0.16,isDot=step(c,f.r);
      float outer=isDot>0.5?abs(c+edge):abs(f.b),inner=isDot>0.5?abs(c+uBall.z*0.62):f.g;
      vec2 lamp=uNeon>0.999?vec2(1.0):between(q,c/uWide.x,true);
      float on=lamp.x*(0.985+0.015*sin(uFlow*310.0));
      vec3 one=toLinear(uPal[3]),two=toLinear(uPal[4]);
      one/=max(max(one.r,one.g),max(one.b,1e-3));two/=max(max(two.r,two.g),max(two.b,1e-3));
      one*=one*0.5+0.5;two*=two*0.5+0.5;
      vec3 sign=(tube(outer,r,one,on,soft,0.13)+tube(inner,r*0.92,two,on,soft,0.035));
      // the wall it hangs on is plaster, not quite smooth, and darker than the ground was
      vec3 rough;
      float skin=fine(vec3(px/uRes.y*31.0,4.0),rough);
      sign*=under>0.0?0.46*exp(-under*4.2)*smoothstep(0.0,0.03,under):1.0+0.16*skin+0.05*rough.y;
      // first the room goes dark, then the letters lose what they were filled with, then they light up
      vec3 night=mix(behind,g*mix(0.42,0.20,smoothstep(0.0,0.03,under))*(1.0-0.75*pale),smoothstep(0.0,0.40,uNeon))+sign;
      col=mix(col,night,lamp.y*(1.0-later));
      behind=mix(night,behind,later);
    }
#endif
    col=mix(behind,col,inside);
  }
#if STORY
  if(uMood.x!=0.0||uMood.y!=0.0){
    vec3 c=col*exp2(uMood.y*0.95);
    float y=luma(c);
    c=mix(vec3(y),c,1.0-uMood.y*0.22)+max(uMood.y,0.0)*0.05*y;
    col=mix(col,c*exp2(uMood.x*vec3(0.62,0.02,-0.78)),inside);
  }
  if(uTable>0.001&&inside>0.0){
    // a fixed table is the same curve whatever comes in, cut off at white;
    // adapting reads the exposure, takes most of it back and rolls the rest off
    vec3 table=decode(clamp((encode(col*exp2(uEV))-0.5)*1.18+0.5,0.0,1.0));
    vec3 held=shoulder(col*exp2(uEV*0.12));
    col=mix(col,mix(shoulder(col),mix(table,held,wave(p,uHeld)),uTable),inside);
  }
#endif
  col*=uLit;
#if STORY
  if(uGraded>0.001&&inside>0.0){
    vec3 c=encode(shoulder(col)*0.66);
    col=mix(col,decode(mix(look(c,uLooks.x),look(c,uLooks.y),wave(p,uLooks.z)))*1.25,uGraded*inside);
  }
#endif
#if PICTURE
  if(show>0.001&&inside>0.0){
    vec2 q=from,half_=uBox.xy;
    float flat2=uSquare;
    if(hole>0.5){
      // the picture lies still, and settles from a little closer as the opening widens
      q=mix((wet-eye)/round_,q*mix(0.90,1.0,min(round_/length(uBox.xy),1.0)),uSquare);
      half_=mix(vec2(round_),half_,uSquare);
    }
    if(uWord.z>0.001){q=mix(q,(wet-uRes*0.5)/(uRes*0.5),flat_);half_=mix(half_,uRes*0.5,flat_);flat2=max(flat2,flat_);}
    vec3 c=vec3(0.0);
#if WALL
    if(uReel>0.001&&uFrames.z>0.001){
      float in_,far;
      c=wall(px,0.80,in_,far);
      c*=1.2*in_*uFrames.z;
    }
    if(uReel<0.999||uFrames.z<0.999)c=mix(photo(q,half_,flat2),c,uReel*uFrames.z);
#else
    c=photo(q,half_,flat2);
#endif
    c=c*uLit+col*uSquare*uEclipse;
    col=mix(col,c,show*inside);
  }
#endif
  if(hole>0.5){
    // a crisp rim of light round the opening, gone once it has left the screen
    float open=length(px-eye)-uIris.z,thinRim=exp(-abs(open)/max(uRes.y*0.0016,1.0))*1.5+exp(-abs(open)/(uRes.y*0.010))*0.28;
    vec3 rim=toLinear(pal(0.80+0.16*swell(vec3(toward(px-eye)*0.8,uFlow*0.5))));
    col+=mix(SILVER*luma(rim),rim,uColor)*thinRim*uSquare*uLit*(1.0-smoothstep(-1.0,1.0,box));
  }
  col*=1.0-uDim*(0.55+0.45*smoothstep(0.30,1.0,px.y/uRes.y));
  col*=1.0-uShade*smoothstep(0.38,0.86,px.y/uRes.y)*(1.0-0.42*smoothstep(0.25,0.9,px.x/uRes.x));

  vec3 e=encode(shoulder(col));
#if SMALL
  // drawn small: the edge and the grain are put in at full size (FINISH in globe.js), which needs to know how
  // far away the edge is. Dithered, so eight bits a color are enough
  frag=vec4(e+(hash(gl_FragCoord.xy+uSeed)-0.5)/255.0,sign_?1.0:sd*0.0625+0.5);
#else
  // film grain, strongest in the middle tones, and a dither so the dark never bands
  float g=hash(gl_FragCoord.xy+uSeed)+hash(gl_FragCoord.xy+uSeed+91.7)-1.0;
  float l=dot(e,vec3(0.3,0.6,0.1));
  e+=g*(0.006+0.026*sqrt(max(l,0.0))*(1.0-l));
  frag=vec4(e,1.0);
#endif
}
