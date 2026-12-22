// The prism's drawing programs: the strips of light, and the screen that puts them together with the glass, the lens
// and the paper they are caught on.
const STRIP = `#version 300 es
layout(location=0) in vec4 aAt;layout(location=1) in vec4 aColor;uniform vec2 uSize;out vec2 vT;out vec3 vC;
void main(){gl_Position=vec4(aAt.x/uSize.x*2.0-1.0,1.0-aAt.y/uSize.y*2.0,0,1);vT=aAt.zw;vC=aColor.rgb;}`
const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`
const LIGHT = `#version 300 es
precision highp float;in vec2 vT;in vec3 vC;uniform float uSoft;out vec4 o;
void main(){
  float a=exp(-vT.x*vT.x*uSoft)-exp(-uSoft);
  o=vec4(vC*a,1.0);
}`
const SCREEN = `#version 300 es
precision highp float;uniform sampler2D uSharp,uGlow;uniform vec2 uRes,uSize;uniform vec2 uA,uB,uC;uniform vec4 uLens,uVeil,uSpot;uniform float uStand;uniform vec3 uShow;uniform float uTime;out vec4 o;
${NOISE}
// one wavelength lies outside what a screen can show: it is brought to the edge by letting a little white in
vec3 inside(vec3 c){float low=min(min(c.r,c.g),min(c.b,0.0));return max(c-low*0.8,0.0);}
float tri(vec2 p){
  vec2 e0=uB-uA,e1=uC-uB,e2=uA-uC,v0=p-uA,v1=p-uB,v2=p-uC;
  vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.0,1.0),q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.0,1.0),q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.0,1.0);
  float s=sign(e0.x*e2.y-e0.y*e2.x);
  vec2 d=min(min(vec2(dot(q0,q0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),s*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes,px=vec2(uv.x,1.0-uv.y)*uSize;
  vec3 sharp=inside(texture(uSharp,uv).rgb),aura=texture(uGlow,uv).rgb*0.2;
  vec2 one=1.0/vec2(textureSize(uGlow,0));
  for(int i=0;i<8;i++){float a=float(i)*0.7854+0.3,r=i%2==0?1.6:3.4;aura+=texture(uGlow,uv+vec2(cos(a),sin(a))*r*one).rgb*0.1;}
  aura=inside(aura);
  if(uVeil.x>0.001){
    // the curtain: rays standing on the edge of the world, taller here and shorter there
    float dx=px.x-uVeil.y,foot=uVeil.z-sqrt(max(uVeil.w*uVeil.w-dx*dx,0.0)),h=max(foot-px.y,0.0)/(uSize.y*0.78),x=px.x/uSize.y;
    float tall=0.30+0.42*noise(vec2(x*2.3+uTime*0.05,uTime*0.06))+0.14*noise(vec2(x*7.0-uTime*0.07,3.0+uTime*0.09));
    float rays=0.55+0.75*noise(vec2(x*30.0+uTime*0.22,uTime*0.16+h*0.35))*noise(vec2(x*11.0-uTime*0.13,5.0+uTime*0.12))+0.22*noise(vec2(x*80.0,uTime*0.3+h*0.5));
    float f=h/tall,lift=exp(-f*f*2.2)*(0.40+0.60*exp(-h*6.0));
    sharp*=mix(1.0,lift*rays*1.75,uVeil.x);
    aura*=mix(1.0,lift*1.1,uVeil.x);
  }
  if(uStand>0.001){
    // nothing shines through the globe it stands on
    float dx=px.x-uVeil.y,over=px.y-uVeil.z+sqrt(max(uVeil.w*uVeil.w-dx*dx,0.0));
    // and its edge, where every ray lands, is white hot
    float hot=max(sharp.r,max(sharp.g,sharp.b))*(1.5*exp(-abs(over)/2.4)+0.42*exp(-abs(over)/11.0))*uStand;
    sharp*=mix(1.0,smoothstep(1.0,-1.0,over),uStand);aura*=mix(1.0,exp(-max(over,0.0)/9.0),uStand);
    sharp+=hot;
  }
  float dust=0.80+0.40*noise(px/90.0+vec2(-uTime*0.10,uTime*0.05))*noise(px/31.0+vec2(uTime*0.06,uTime*0.11))*1.7;
  vec3 c=sharp*dust*uShow.x+aura*0.55*uShow.x;
  if(uShow.y>0.001){
    float r=7.0,d=tri(px)-r,in_=smoothstep(0.7,-0.7,d);
    // the glass itself: dark and clear, its edges catching whatever light is near them
    float rim=exp(-abs(d)/1.3),near=exp(min(d,0.0)/26.0)*in_;
    float sky=0.5+0.5*dot(normalize(px-(uA+uB+uC)/3.0+1e-3),vec2(-0.45,-0.9));
    vec3 g=vec3(0.80,0.90,1.10);
    c+=uShow.y*(g*(rim*(0.10+0.34*sky*sky)+near*(0.018+0.06*sky*sky)+in_*0.010)+aura*(rim*2.6+near*1.5+in_*0.30));
  }
  if(uShow.z>0.001){
    // a lens: two round faces, seen from the side
    vec2 q=px-uLens.xy;float ca=cos(uLens.z),sa=sin(uLens.z);q=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y);
    float R=uLens.w*2.1,h=sqrt(R*R-uLens.w*uLens.w),d=max(length(q-vec2(h,0.0)),length(q+vec2(h,0.0)))-R,in_=smoothstep(0.7,-0.7,d);
    float rim=exp(-abs(d)/1.3),near=exp(min(d,0.0)/12.0)*in_;
    c+=uShow.z*(vec3(0.80,0.90,1.10)*(rim*0.30+near*0.045+in_*0.012)+aura*(rim*2.2+near*1.2+in_*0.25));
  }
  if(uSpot.w>0.001){
    // the sheet of paper the light is caught on, and the white where all of it meets
    vec2 q=px-uSpot.xy;float ca=cos(uLens.z),sa=sin(uLens.z);q=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y);
    float r=length(q),side=length(vec2(q.x,max(abs(q.y)-uSpot.z,0.0)));
    c+=uSpot.w*(vec3(1.0,0.99,0.97)*(exp(-side*side/2.6)*(0.16+2.6*exp(-r/16.0))+1.5*exp(-r*r/60.0)+0.34*exp(-r/26.0)+0.10*exp(-r/110.0)));
  }
  // bright light goes to white, but a color stays the color it is on the way there
  float top=max(max(c.r,c.g),max(c.b,1e-5)),to=1.0-exp(-top*1.25);
  c=mix(c*to/top,1.0-exp(-c*1.25),0.45);
  c=mix(c,vec3(to),smoothstep(1.8,8.0,top)*0.40);
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(0.0031308,c));
  c+=(hash(gl_FragCoord.xy+fract(uTime))-0.5)/255.0;
  // as solid as it is bright: light with no body at all runs over white and comes round again as black in Safari
  c=clamp(c,0.0,1.0);o=vec4(c,max(c.r,max(c.g,c.b)));
}`

// for programs() in ../gl.js
export const PRISM = { strips: [STRIP, LIGHT], screen: SCREEN }
